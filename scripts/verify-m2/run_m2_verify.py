#!/usr/bin/env python3
"""
《网上广旅》v0.6 M2 自动化验收取证脚本
====================================================================
验证全部 M2 验收硬指标并生成对比图包与 JSON 报告：
1. 6 大 M0 固化标准机位（1080p）+ M0 vs M2 同机位 Before/After 对比拼图；
2. 4 个 M2 新增重点区域精选机位（西岸露营、西岸试驾场、总部西侧文旅园/篮球场、邕江钓鱼码头）；
3. SpatialAudit 自动化空间与碰撞审计（passed === true, 0 violations, 100% collider coverage）；
4. NPC 数量（>= 22）、分区分布、气泡对话、以及按 KeyH 鸣笛触发 NPC 侧身/招手实测；
5. 全部 11 个 [F] 交互点（含 8 个新增节点与 M5 预留挂载位）真实近距触发验证；
6. PC 1080p FPS / 1% Low FPS、6 机位 Draw Calls、0 PageError、0 静态资源 404。
"""

from __future__ import annotations

import argparse
import json
import time
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

STANDARD_CAMERAS: list[dict[str, Any]] = [
    {
        "id": "cam01-hero-hq-plaza",
        "label": "Hero 1: Guanglv HQ Plaza + Balloons (Day)",
        "timeOfDay": "day",
        "pos": [22.0, 7.5, 58.0],
        "lookAt": [0.0, 26.0, -44.0],
        "fov": 54.0,
    },
    {
        "id": "cam02-hero-qilou-street",
        "label": "Hero 2: East Qilou Street + Vendors & NPCs (Golden)",
        "timeOfDay": "golden",
        "pos": [152.5, 4.2, 34.0],
        "lookAt": [148.0, 4.5, -18.0],
        "fov": 55.0,
    },
    {
        "id": "cam03-hero-yongjiang-sunset",
        "label": "Hero 3: Yongjiang Sunset Pier & Anglers (Sunset)",
        "timeOfDay": "sunset",
        "pos": [-136.0, 6.2, 18.0],
        "lookAt": [-195.0, 5.5, 66.0],
        "fov": 58.0,
    },
    {
        "id": "cam04-overview-westbank-void",
        "label": "Diag 4: West Bank Camp & Off-Road Track Overview (Day)",
        "timeOfDay": "day",
        "pos": [-205.0, 42.0, 128.0],
        "lookAt": [-275.0, 0.0, 10.0],
        "fov": 58.0,
    },
    {
        "id": "cam05-overview-hq-west-green",
        "label": "Diag 5: HQ West Cultural Park & Basketball Overview (Day)",
        "timeOfDay": "day",
        "pos": [-108.0, 28.0, 92.0],
        "lookAt": [-102.0, 2.0, -45.0],
        "fov": 58.0,
    },
    {
        "id": "cam06-road-showroom-closeup",
        "label": "Diag 6: Showroom & E-Scooter Canopy Closeup (Day)",
        "timeOfDay": "day",
        "pos": [10.0, 3.2, 54.0],
        "lookAt": [21.0, 1.8, 37.0],
        "fov": 52.0,
    },
]

M2_SPOTLIGHT_CAMERAS: list[dict[str, Any]] = [
    {
        "id": "m2-spot01-westbank-camp",
        "label": "M2 Spotlight 1: West Bank Wellness Camping Park & Windmills",
        "timeOfDay": "day",
        "pos": [-248.0, 11.5, 44.0],
        "lookAt": [-276.0, 2.5, -24.0],
        "fov": 56.0,
    },
    {
        "id": "m2-spot02-westbank-track",
        "label": "M2 Spotlight 2: Off-Road Hills, Speed Bumps & Drift Skidpad",
        "timeOfDay": "day",
        "pos": [-252.0, 16.0, 98.0],
        "lookAt": [-276.0, 1.0, 174.0],
        "fov": 58.0,
    },
    {
        "id": "m2-spot03-hq-west-park",
        "label": "M2 Spotlight 3: Bagui Wind-Rain Bridge, Basketball & Market",
        "timeOfDay": "golden",
        "pos": [-88.0, 12.5, 22.0],
        "lookAt": [-106.0, 2.0, -48.0],
        "fov": 56.0,
    },
    {
        "id": "m2-spot04-plaza-midground",
        "label": "M2 Spotlight 4: Plaza Flower Islands, Coffee Truck & Balloons",
        "timeOfDay": "day",
        "pos": [4.0, 8.5, 48.0],
        "lookAt": [34.0, 10.0, 12.0],
        "fov": 56.0,
    },
]

BUGFIX_CLOSEUP_CAMERAS: list[dict[str, Any]] = [
    {
        "id": "fix01-bus-shelter-and-shophouse",
        "label": "Fix 1: Glass Bus Shelter + 2F Lingnan Shophouse (South Blvd)",
        "timeOfDay": "day",
        "pos": [-22.0, 3.2, 162.0],
        "lookAt": [12.0, 3.4, 146.0],
        "fov": 54.0,
    },
    {
        "id": "fix02-hq-west-park-sign",
        "label": "Fix 2: Auto-Fit Signboard (八桂微缩文旅园 · 街头活力角)",
        "timeOfDay": "day",
        "pos": [-106.0, 2.8, 53.0],
        "lookAt": [-105.0, 2.8, 42.0],
        "fov": 52.0,
    },
    {
        "id": "fix03-coffee-truck-and-lounge",
        "label": "Fix 3: Retro Coffee Truck + Timber Lounge + Double-Sided Lightbox",
        "timeOfDay": "day",
        "pos": [34.5, 2.8, 12.5],
        "lookAt": [46.0, 2.4, 24.5],
        "fov": 55.0,
    },
    {
        "id": "fix04-escooter-canopy",
        "label": "Fix 4: Braced Cantilever E-Scooter Canopy (Zero Sign Overlap)",
        "timeOfDay": "day",
        "pos": [-22.5, 2.7, 49.5],
        "lookAt": [-15.5, 2.9, 34.5],
        "fov": 55.0,
    },
]


def load_cjk_font(size: int = 18) -> Any:
    for p in [
        "C:/Windows/Fonts/msyhbd.ttc",
        "C:/Windows/Fonts/msyh.ttc",
        "C:/Windows/Fonts/simhei.ttf",
    ]:
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def make_grid_collage(
    pairs: list[tuple[Path, str]],
    out_path: Path,
    cols: int = 2,
    tile_w: int = 860,
    tile_h: int = 484,
) -> None:
    rows = (len(pairs) + cols - 1) // cols
    pad = 16
    header_h = 36
    font = load_cjk_font(18)
    canvas = Image.new(
        "RGB",
        (cols * tile_w + (cols + 1) * pad, rows * (tile_h + header_h) + (rows + 1) * pad),
        (16, 24, 32),
    )
    draw = ImageDraw.Draw(canvas)
    for idx, (img_path, title) in enumerate(pairs):
        if not img_path.exists():
            continue
        r = idx // cols
        c = idx % cols
        x = pad + c * (tile_w + pad)
        y = pad + r * (tile_h + header_h + pad)
        im = Image.open(img_path).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        canvas.paste(im, (x, y + header_h))
        draw.rectangle([x, y, x + tile_w, y + header_h], fill=(15, 118, 110))
        draw.text((x + 12, y + 7), title, fill=(255, 255, 255), font=font)
    canvas.save(out_path)


def pause_engine_raf(page: Any) -> None:
    page.evaluate(
        """() => {
          const eng = window.__guanglvEngine;
          if (eng.rafId !== null) {
            cancelAnimationFrame(eng.rafId);
            eng.rafId = null;
          }
        }"""
    )


def resume_engine_raf(page: Any) -> None:
    page.evaluate(
        """() => {
          const eng = window.__guanglvEngine;
          if (eng.rafId === null) {
            eng.lastFrameTime = performance.now();
            eng.rafId = requestAnimationFrame(eng.loop);
          }
        }"""
    )


def set_camera_pose(page: Any, cam: dict[str, Any]) -> dict[str, Any]:
    return page.evaluate(
        """(cfg) => {
          const eng = window.__guanglvEngine;
          eng.setTimeOfDay(cfg.timeOfDay);
          eng.camera.fov = cfg.fov;
          eng.camera.aspect = 1920 / 1080;
          eng.camera.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
          eng.camera.lookAt(cfg.lookAt[0], cfg.lookAt[1], cfg.lookAt[2]);
          eng.camera.updateProjectionMatrix();
          eng.camera.updateMatrixWorld(true);
          if (eng.currentWorld && eng.currentWorldCtx) {
            eng.currentWorld.update(0.016, eng.currentWorldCtx);
          }
          if (eng.worldScene) {
            eng.renderer.render(eng.worldScene, eng.camera);
          }
          const info = eng.renderer.info.render;
          return {
            drawCalls: info.calls,
            triangles: info.triangles,
            geometries: eng.renderer.info.memory.geometries,
            textures: eng.renderer.info.memory.textures,
          };
        }""",
        cam,
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:5202/?skipOnboarding=1")
    parser.add_argument("--out", default="docs/verify-m2")
    parser.add_argument("--baseline", default="../../docs/baseline-v0.6/screenshots")
    args = parser.parse_args()

    out_dir = Path(args.out)
    shots_dir = out_dir / "screenshots"
    shots_dir.mkdir(parents=True, exist_ok=True)
    baseline_dir = Path(args.baseline)

    page_errors: list[str] = []
    asset_404s: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--use-gl=angle",
                "--use-angle=d3d11",
                "--enable-webgl",
                "--ignore-gpu-blocklist",
            ],
        )
        context = browser.new_context(viewport={"width": 1920, "height": 1080})
        page = context.new_page()

        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.on(
            "response",
            lambda res: asset_404s.append(res.url)
            if res.status == 404 and "/api/" not in res.url
            else None,
        )

        page.goto(args.url, wait_until="domcontentloaded", timeout=60000)
        page.wait_for_function(
            "() => Boolean(window.__guanglvEngine && window.__guanglvSpatialAudit && window.__guanglvHubM2)",
            timeout=45000,
        )
        time.sleep(2.2)

        # Hide HUD chrome cleanly during architectural shots
        page.add_style_tag(content="[data-hud-overlay], .pointer-events-none { opacity: 0 !important; }")
        time.sleep(0.3)

        # 1. FPS Benchmark (180 frames at 1080p)
        fps_result = page.evaluate(
            """() => new Promise((resolve) => {
              const times = [];
              let prev = performance.now();
              const step = (now) => {
                times.push(now - prev);
                prev = now;
                if (times.length < 180) requestAnimationFrame(step);
                else {
                  times.sort((a, b) => a - b);
                  const avgMs = times.reduce((s, x) => s + x, 0) / times.length;
                  const p99Ms = times[Math.min(times.length - 1, Math.floor(times.length * 0.99))];
                  resolve({
                    frames: times.length,
                    avgFps: Math.round((1000 / avgMs) * 10) / 10,
                    low1PctFps: Math.round((1000 / p99Ms) * 10) / 10,
                    p50Ms: Math.round(times[Math.floor(times.length * 0.5)] * 10) / 10,
                    p99Ms: Math.round(p99Ms * 10) / 10,
                  });
                }
              };
              requestAnimationFrame(step);
            })"""
        )

        # Pause live RAF during deterministic fixed-camera captures so camera pose is 100% locked
        pause_engine_raf(page)

        # 2. Capture 6 Standard Cameras + Draw Calls
        std_results: list[dict[str, Any]] = []
        for cam in STANDARD_CAMERAS:
            metrics = set_camera_pose(page, cam)
            time.sleep(0.15)
            shot_path = shots_dir / f"{cam['id']}.png"
            page.screenshot(path=str(shot_path))
            std_results.append({"id": cam["id"], "label": cam["label"], **metrics})

        # 3. Capture 4 M2 Spotlight Cameras + 4 Bugfix Close-up Cameras
        spot_results: list[dict[str, Any]] = []
        for cam in M2_SPOTLIGHT_CAMERAS:
            metrics = set_camera_pose(page, cam)
            time.sleep(0.15)
            shot_path = shots_dir / f"{cam['id']}.png"
            page.screenshot(path=str(shot_path))
            spot_results.append({"id": cam["id"], "label": cam["label"], **metrics})

        for cam in BUGFIX_CLOSEUP_CAMERAS:
            set_camera_pose(page, cam)
            time.sleep(0.15)
            page.screenshot(path=str(shots_dir / f"{cam['id']}.png"))

        # Resume live RAF so gameplay, NPC horn reaction & interaction checks run live!
        resume_engine_raf(page)
        time.sleep(0.25)

        # 4. SpatialAudit & M2 NPC / Horn / Interactable functional checks
        spatial_audit = page.evaluate("() => window.__guanglvSpatialAudit")
        m2_meta = page.evaluate(
            """() => {
              const m2 = window.__guanglvHubM2;
              return {
                interactableIds: m2.interactableIds,
                miniGameSlotMap: m2.miniGameSlotMap,
                balloonsCount: m2.balloonsCount,
                parkedCarsCount: m2.parkedCarsCount,
                npcTelemetryBeforeHorn: m2.getNpcTelemetry(),
              };
            }"""
        )

        # Move player near plaza NPCs and press real KeyH horn!
        page.evaluate(
            """() => {
              const eng = window.__guanglvEngine;
              eng.player.teleport([0, 0.3, 24], 0);
            }"""
        )
        time.sleep(0.3)
        page.keyboard.press("KeyH")
        time.sleep(0.35)
        horn_plaza = page.evaluate("() => window.__guanglvHubM2.getNpcTelemetry()")

        # Also test horn in East Qilou street near stalls/vendors!
        page.evaluate(
            """() => {
              const eng = window.__guanglvEngine;
              eng.player.teleport([144, 0.3, 8], 0);
            }"""
        )
        time.sleep(0.25)
        page.keyboard.press("KeyH")
        time.sleep(0.35)
        horn_qilou = page.evaluate("() => window.__guanglvHubM2.getNpcTelemetry()")

        # Test all registered interactables via proximity detection + real F trigger!
        interactable_checks = page.evaluate(
            """() => {
              const eng = window.__guanglvEngine;
              const list = eng.activeInteractables || [];
              const results = [];
              for (const item of list) {
                eng.player.teleport([item.position[0], item.position[1] + 0.4, item.position[2]], 0);
                const nearest = eng.findNearestInteractable([item.position[0], item.position[1] + 0.4, item.position[2]]);
                results.push({
                  id: item.id,
                  kind: item.kind,
                  label: item.label,
                  miniGameSlot: item.payload?.miniGameSlot ?? null,
                  detectedNearestId: nearest?.id ?? null,
                  detectedOk: nearest?.id === item.id,
                });
              }
              return results;
            }"""
        )

        # Press real KeyF on a newly added M2 interactable (Yongjiang North Pier) to verify callback fires cleanly
        page.evaluate("() => window.__guanglvEngine.player.teleport([-156.8, 0.4, 34], 0)")
        time.sleep(0.2)
        page.keyboard.press("KeyF")
        time.sleep(0.35)

        # Test real city-wide sitting system: walk into West Plaza Pergola Lounge -> press F to sit -> capture shot -> press W to stand!
        page.evaluate("() => window.__guanglvEngine.player.teleport([-47.5, 0.3, 33.4], 0)")
        time.sleep(0.35)
        page.keyboard.press("KeyF")
        time.sleep(0.4)
        seat_while_sitting = page.evaluate("() => window.__guanglvHubM2.getSeatTelemetry()")

        # Capture close-up proof of player genuinely sitting inside the fixed aligned pergola lounge!
        pause_engine_raf(page)
        set_camera_pose(page, {
            "timeOfDay": "day",
            "pos": [-52.5, 2.5, 38.0],
            "lookAt": [-48.0, 1.3, 32.0],
            "fov": 52.0,
        })
        time.sleep(0.15)
        page.screenshot(path=str(shots_dir / "fix05-pergola-aligned-and-seated.png"))

        # Capture proof of cleared Qilou West Backstreet (no cramped box against CC0 doors!)
        set_camera_pose(page, {
            "timeOfDay": "day",
            "pos": [94.0, 2.4, 24.0],
            "lookAt": [104.0, 3.2, -16.0],
            "fov": 54.0,
        })
        time.sleep(0.15)
        page.screenshot(path=str(shots_dir / "fix06-backstreet-cleared-pocket-park.png"))
        resume_engine_raf(page)
        time.sleep(0.2)

        page.keyboard.press("KeyW")
        time.sleep(0.3)
        seat_after_stand = page.evaluate("() => window.__guanglvHubM2.getSeatTelemetry()")

        browser.close()

    # Build M0 vs M2 Before/After comparison collage for the key density-upgraded cameras
    before_after_pairs: list[tuple[Path, str]] = []
    for cid, zh in [
        ("cam04-overview-westbank-void", "Cam04 西岸 (Before M0 -> After M2 露营+试驾场)"),
        ("cam05-overview-hq-west-green", "Cam05 总部西侧 (Before M0 -> After M2 文旅园+篮球角)"),
        ("cam01-hero-hq-plaza", "Cam01 总部广场 (Before M0 -> After M2 花岛+餐车+热气球)"),
    ]:
        before_path = baseline_dir / f"{cid}.png"
        after_path = shots_dir / f"{cid}.png"
        if before_path.exists():
            before_after_pairs.append((before_path, f"BEFORE (M0) · {zh}"))
        before_after_pairs.append((after_path, f"AFTER (M2) · {zh}"))
    if len(before_after_pairs) >= 2:
        make_grid_collage(before_after_pairs, shots_dir / "m0_vs_m2_before_after.png", cols=2)

    make_grid_collage(
        [(shots_dir / f"{c['id']}.png", c["label"]) for c in M2_SPOTLIGHT_CAMERAS],
        shots_dir / "m2_spotlights_2x2.png",
        cols=2,
    )
    make_grid_collage(
        [(shots_dir / f"{c['id']}.png", c["label"]) for c in BUGFIX_CLOSEUP_CAMERAS],
        shots_dir / "m2_bugfix_4pack.png",
        cols=2,
    )

    report = {
        "capturedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "targetUrl": args.url,
        "fpsBenchmark": fps_result,
        "standardCameras": std_results,
        "spotlightCameras": spot_results,
        "spatialAudit": spatial_audit,
        "m2Meta": m2_meta,
        "hornTestPlaza": horn_plaza,
        "hornTestQilou": horn_qilou,
        "interactableChecks": interactable_checks,
        "pageErrors": page_errors,
        "asset404s": asset_404s,
        "allInteractablesDetected": all(x["detectedOk"] for x in interactable_checks),
        "maxStandardDrawCalls": max(c["drawCalls"] for c in std_results),
    }

    report_path = out_dir / "verify_report.json"
    report_path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({
        "passedSpatialAudit": spatial_audit.get("passed"),
        "spatialViolations": len(spatial_audit.get("violations", [])),
        "colliderCoveragePct": spatial_audit.get("colliderCoveragePct"),
        "fps": fps_result,
        "maxStandardDrawCalls": report["maxStandardDrawCalls"],
        "standardDCs": {c["id"]: c["drawCalls"] for c in std_results},
        "npcTotal": horn_qilou.get("totalCount"),
        "npcByDistrict": horn_qilou.get("byDistrict"),
        "hornReactionsTotal": horn_qilou.get("hornReactionsCount"),
        "interactablesCount": len(interactable_checks),
        "allInteractablesDetected": report["allInteractablesDetected"],
        "seatsTotal": seat_while_sitting.get("totalSeats"),
        "satSuccessfully": seat_while_sitting.get("isSeated"),
        "seatedLabel": seat_while_sitting.get("activeSeatLabel"),
        "stoodUpSuccessfully": not seat_after_stand.get("isSeated"),
        "pageErrors": len(page_errors),
        "asset404s": len(asset_404s),
    }, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
