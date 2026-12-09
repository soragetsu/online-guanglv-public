#!/usr/bin/env python3
"""
《网上广旅》v0.6 M1 视觉去廉价化自动化验证与 M0/M1 Before-After 对比脚本
============================================================================
1. 严格复用 M0 的 6 大固化标准机位（含 3 英雄机位），通过完整后处理管线
   （CSM + N8AO + Selective Bloom + SMAA + AgX + Height Fog + CC0 PBR/HDRI）抓拍 1080p 原图 + 灰度明度图；
2. 采集材质面数占比、CSM 近景阴影精度 (cm/px)、180 帧实时 FPS / 1% Low FPS、
   每机位主场景 Draw Calls、SpatialAudit 与 0 Console/WebGL/404 诊断；
3. 自动拼出 M0 vs M1 三英雄机位并排对比图与 6 机位全览对比图，存入 `docs/verify-m1/`。
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import time
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

STANDARD_CAMERAS: list[dict[str, Any]] = [
    {
        "id": "cam01-hero-hq-plaza",
        "label": "Hero 1: Guanglv HQ Plaza (Day)",
        "zh": "英雄机位① 总部广场正望广旅大楼",
        "isHero": True,
        "timeOfDay": "day",
        "pos": [22.0, 7.5, 58.0],
        "lookAt": [0.0, 26.0, -44.0],
        "fov": 54.0,
    },
    {
        "id": "cam02-hero-qilou-street",
        "label": "Hero 2: East Qilou Street Corner (Golden)",
        "zh": "英雄机位② 三街两巷骑楼老友粉街角",
        "isHero": True,
        "timeOfDay": "golden",
        "pos": [152.5, 4.2, 34.0],
        "lookAt": [148.0, 4.5, -18.0],
        "fov": 55.0,
    },
    {
        "id": "cam03-hero-yongjiang-sunset",
        "label": "Hero 3: Yongjiang Sunset Pier & Bridge (Sunset)",
        "zh": "英雄机位③ 邕江日落木码头与观景桥",
        "isHero": True,
        "timeOfDay": "sunset",
        "pos": [-136.0, 6.2, 18.0],
        "lookAt": [-195.0, 5.5, 66.0],
        "fov": 58.0,
    },
    {
        "id": "cam04-overview-westbank-void",
        "label": "Diag 4: West Bank Overview (Day)",
        "zh": "全景机位④ 邕江西岸草地与喀斯特峰林俯瞰",
        "isHero": False,
        "timeOfDay": "day",
        "pos": [-205.0, 42.0, 128.0],
        "lookAt": [-275.0, 0.0, 10.0],
        "fov": 58.0,
    },
    {
        "id": "cam05-overview-hq-west-green",
        "label": "Diag 5: HQ West Greenfield Overview (Day)",
        "zh": "全景机位⑤ 总部西侧绿地俯瞰",
        "isHero": False,
        "timeOfDay": "day",
        "pos": [-108.0, 28.0, 92.0],
        "lookAt": [-102.0, 2.0, -45.0],
        "fov": 58.0,
    },
    {
        "id": "cam06-road-showroom-closeup",
        "label": "Diag 6: Showroom Vehicles & Shadow Closeup (Day)",
        "zh": "近景机位⑥ 试驾广场车漆/阴影/招牌近景",
        "isHero": False,
        "timeOfDay": "day",
        "pos": [10.0, 3.2, 54.0],
        "lookAt": [21.0, 1.8, 37.0],
        "fov": 52.0,
    },
]


def save_grayscale_value_map(raw_png: Path, gray_png: Path) -> dict[str, float]:
    img = Image.open(raw_png).convert("RGB")
    arr = np.asarray(img, dtype=np.float32)
    lum = 0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]
    lum_u8 = np.clip(lum, 0, 255).astype(np.uint8)
    Image.fromarray(lum_u8, mode="L").save(gray_png)

    p05, p50, p95 = np.percentile(lum, [5, 50, 95])
    return {
        "meanLuma": round(float(np.mean(lum)), 2),
        "stdLuma": round(float(np.std(lum)), 2),
        "p05Luma": round(float(p05), 2),
        "p50Luma": round(float(p50), 2),
        "p95Luma": round(float(p95), 2),
        "dynamicRangeP95MinusP05": round(float(p95 - p05), 2),
        "darkPixelRatio": round(float(np.mean(lum < 45.0)), 4),
        "midPixelRatio": round(float(np.mean((lum >= 45.0) & (lum <= 210.0))), 4),
        "brightPixelRatio": round(float(np.mean(lum > 210.0)), 4),
    }


def make_contact_sheet(
    items: list[tuple[Path, str]], out_path: Path, cols: int = 3, tile_w: int = 640, tile_h: int = 360
) -> None:
    rows = math.ceil(len(items) / cols)
    pad = 12
    header_h = 28
    sheet = Image.new(
        "RGB",
        (cols * tile_w + (cols + 1) * pad, rows * (tile_h + header_h) + (rows + 1) * pad),
        (16, 22, 28),
    )
    draw = ImageDraw.Draw(sheet)
    for idx, (img_path, title) in enumerate(items):
        r = idx // cols
        c = idx % cols
        x = pad + c * (tile_w + pad)
        y = pad + r * (tile_h + header_h + pad)
        im = Image.open(img_path).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        sheet.paste(im, (x, y + header_h))
        draw.text((x + 6, y + 6), title, fill=(235, 244, 246))
    sheet.save(out_path)


def make_before_after_sheet(
    pairs: list[tuple[Path, Path, str]], out_path: Path, tile_w: int = 720, tile_h: int = 405
) -> None:
    rows = len(pairs)
    pad = 12
    header_h = 28
    sheet = Image.new(
        "RGB",
        (2 * tile_w + 3 * pad, rows * (tile_h + header_h) + (rows + 1) * pad),
        (14, 19, 25),
    )
    draw = ImageDraw.Draw(sheet)
    for r, (before_p, after_p, label) in enumerate(pairs):
        y = pad + r * (tile_h + header_h + pad)
        if before_p.exists():
            im_b = Image.open(before_p).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
            sheet.paste(im_b, (pad, y + header_h))
            draw.text((pad + 8, y + 6), f"[M0 BEFORE] {label}", fill=(255, 190, 140))
        im_a = Image.open(after_p).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        sheet.paste(im_a, (2 * pad + tile_w, y + header_h))
        draw.text((2 * pad + tile_w + 8, y + 6), f"[M1 AFTER]  {label}", fill=(125, 245, 200))
    sheet.save(out_path)


def run_verify(url: str, out_dir: Path, baseline_dir: Path) -> None:
    screenshots_dir = out_dir / "screenshots"
    screenshots_dir.mkdir(parents=True, exist_ok=True)

    console_errors: list[str] = []
    console_warnings: list[str] = []
    page_errors: list[str] = []
    failed_requests: list[dict[str, Any]] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--use-gl=angle",
                "--enable-webgl",
                "--ignore-gpu-blocklist",
                "--autoplay-policy=no-user-gesture-required",
                "--window-size=1920,1080",
            ],
        )
        context = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page = context.new_page()

        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else (console_warnings.append(msg.text) if msg.type == "warning" else None))
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.on(
            "response",
            lambda resp: failed_requests.append({"url": resp.url, "status": resp.status})
            if resp.status >= 400
            else None,
        )

        print(f"[M1] Navigating to {url} ...")
        page.goto(url, wait_until="domcontentloaded", timeout=60000)

        page.wait_for_function(
            """() => {
                const eng = window.__guanglvEngine;
                return Boolean(eng && eng.worldScene && eng.worldPhysics && eng.getWorldVehicles && eng.getWorldVehicles().length >= 5);
            }""",
            timeout=60000,
        )
        # Wait for CC0 Poly Haven 1K HDRI + 1K PBR textures to decode & upload to GPU
        page.wait_for_timeout(3200)

        # Hide HUD overlay for pure 3D beauty captures
        page.evaluate(
            """() => {
                const style = document.createElement('style');
                style.id = '__m1-hide-hud';
                style.textContent = 'body > #root > div > div:not(:first-child) { opacity: 0 !important; pointer-events: none !important; }';
                document.head.appendChild(style);
            }"""
        )

        camera_reports: list[dict[str, Any]] = []
        raw_sheet_items: list[tuple[Path, str]] = []
        gray_sheet_items: list[tuple[Path, str]] = []
        hero_pairs: list[tuple[Path, Path, str]] = []
        all_pairs: list[tuple[Path, Path, str]] = []

        for cam in STANDARD_CAMERAS:
            print(f"[M1] Capturing {cam['id']} ({cam['timeOfDay']}) ...")
            cam_diag = page.evaluate(
                """(cam) => {
                    const eng = window.__guanglvEngine;
                    eng.setTimeOfDay(cam.timeOfDay);
                    eng.camera.fov = cam.fov;
                    eng.camera.aspect = 1920 / 1080;
                    eng.camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
                    eng.camera.lookAt(cam.lookAt[0], cam.lookAt[1], cam.lookAt[2]);
                    eng.camera.updateProjectionMatrix();
                    eng.camera.updateMatrixWorld(true);

                    // Measure pure scene Draw Calls cleanly on a single shadow-disabled probe OR composer pass
                    const prevAutoReset = eng.renderer.info.autoReset;
                    eng.renderer.info.autoReset = true;
                    // Render 2 frames so N8AO / CSM stabilize for this camera pose
                    eng.renderActiveWorld(0.016);
                    eng.renderActiveWorld(0.016);
                    const totalComposerInfo = {
                        calls: eng.renderer.info.render.calls,
                        triangles: eng.renderer.info.render.triangles,
                        geometries: eng.renderer.info.memory.geometries,
                        textures: eng.renderer.info.memory.textures,
                    };
                    const dataUrl = eng.renderer.domElement.toDataURL('image/png');

                    // Also measure direct single-pass scene Draw Calls (excluding shadow cascades & postprocessing passes) for apples-to-apples comparison with M0!
                    const prevShadow = eng.renderer.shadowMap.enabled;
                    eng.renderer.shadowMap.enabled = false;
                    eng.renderer.info.reset();
                    eng.renderer.render(eng.worldScene, eng.camera);
                    const sceneDrawCalls = eng.renderer.info.render.calls;
                    const sceneTriangles = eng.renderer.info.render.triangles;
                    eng.renderer.shadowMap.enabled = prevShadow;
                    eng.renderer.info.autoReset = prevAutoReset;
                    // Restore final post-processed frame on canvas
                    eng.renderActiveWorld(0.0);

                    const csm = eng.styleUnifier.getActiveCsm();
                    const nearCmPerPx = csm ? csm.getNearCascadeCmPerTexel() : null;

                    return {
                        sceneDrawCalls,
                        sceneTriangles,
                        composerLastPassCalls: totalComposerInfo.calls,
                        geometries: totalComposerInfo.geometries,
                        textures: totalComposerInfo.textures,
                        nearCmPerPx,
                        dataUrl,
                    };
                }""",
                cam,
            )
            raw_b64 = cam_diag["dataUrl"].split(",", 1)[1]
            raw_path = screenshots_dir / f"{cam['id']}.png"
            gray_path = screenshots_dir / f"{cam['id']}_gray.png"
            raw_path.write_bytes(base64.b64decode(raw_b64))

            luma_stats = save_grayscale_value_map(raw_path, gray_path)
            raw_sheet_items.append(
                (raw_path, f"{cam['id']} (SceneDC={cam_diag['sceneDrawCalls']} CSM={cam_diag['nearCmPerPx']}cm/px)")
            )
            gray_sheet_items.append(
                (gray_path, f"{cam['id']} Luma={luma_stats['meanLuma']} DR={luma_stats['dynamicRangeP95MinusP05']}")
            )
            base_raw = baseline_dir / "screenshots" / f"{cam['id']}.png"
            all_pairs.append((base_raw, raw_path, cam["label"]))
            if cam["isHero"]:
                hero_pairs.append((base_raw, raw_path, cam["label"]))

            camera_reports.append(
                {
                    "id": cam["id"],
                    "label": cam["label"],
                    "zh": cam["zh"],
                    "isHero": cam["isHero"],
                    "timeOfDay": cam["timeOfDay"],
                    "drawCalls": cam_diag["sceneDrawCalls"],
                    "triangles": cam_diag["sceneTriangles"],
                    "geometries": cam_diag["geometries"],
                    "textures": cam_diag["textures"],
                    "nearCascadeCmPerTexel": cam_diag["nearCmPerPx"],
                    "luma": luma_stats,
                }
            )

        make_contact_sheet(raw_sheet_items, screenshots_dir / "contact_sheet_raw.png")
        make_contact_sheet(gray_sheet_items, screenshots_dir / "contact_sheet_grayscale.png")
        make_before_after_sheet(hero_pairs, screenshots_dir / "hero_before_after.png")
        make_before_after_sheet(all_pairs, screenshots_dir / "all6_before_after.png", tile_w=640, tile_h=360)

        print("[M1] Running WebGL material, CSM ShadowMap & 180-frame live FPS diagnostics ...")
        scene_diag = page.evaluate(
            """async () => {
                const eng = window.__guanglvEngine;
                eng.setTimeOfDay('day');
                eng.camera.fov = 58;
                eng.camera.updateProjectionMatrix();
                eng.styleUnifier.syncCameraProjection();

                const matMeshCounts = {};
                const matTriCounts = {};
                let totalMeshes = 0;
                let totalInstanced = 0;
                let totalTris = 0;
                let shadowCasters = 0;
                let shadowReceivers = 0;
                let shadowLights = [];

                eng.worldScene.traverse((obj) => {
                    if (obj.isDirectionalLight) {
                        const sc = obj.shadow?.camera;
                        const spanX = sc ? (sc.right - sc.left) : 0;
                        const spanY = sc ? (sc.top - sc.bottom) : 0;
                        const mapW = obj.shadow?.mapSize?.x || 0;
                        const mapH = obj.shadow?.mapSize?.y || 0;
                        shadowLights.push({
                            name: obj.name || 'DirectionalLight',
                            castShadow: Boolean(obj.castShadow),
                            mapSize: [mapW, mapH],
                            frustumSpanMeters: [Number(spanX.toFixed(2)), Number(spanY.toFixed(2))],
                            cmPerShadowTexel: mapW > 0 ? Number(((spanX * 100) / mapW).toFixed(2)) : null,
                            bias: obj.shadow?.bias,
                            normalBias: obj.shadow?.normalBias,
                        });
                    }
                    if (obj.isMesh && obj.visible) {
                        totalMeshes++;
                        const count = obj.isInstancedMesh ? obj.count : 1;
                        if (obj.isInstancedMesh) totalInstanced++;
                        if (obj.castShadow) shadowCasters++;
                        if (obj.receiveShadow) shadowReceivers++;

                        const geo = obj.geometry;
                        let tris = 0;
                        if (geo) {
                            tris = geo.index ? geo.index.count / 3 : (geo.attributes.position ? geo.attributes.position.count / 3 : 0);
                        }
                        const effTris = Math.round(tris * count);
                        totalTris += effTris;

                        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                        const mType = mats[0]?.type || 'Unknown';
                        matMeshCounts[mType] = (matMeshCounts[mType] || 0) + 1;
                        matTriCounts[mType] = (matTriCounts[mType] || 0) + effTris;
                    }
                });

                // Measure 180 live frames under full postprocessing + CSM loop
                const frameDts = [];
                await new Promise((resolve) => {
                    let prev = performance.now();
                    let n = 0;
                    function tick(now) {
                        frameDts.push(now - prev);
                        prev = now;
                        n++;
                        if (n >= 180) resolve();
                        else requestAnimationFrame(tick);
                    }
                    requestAnimationFrame((t) => { prev = t; requestAnimationFrame(tick); });
                });

                const sorted = [...frameDts].sort((a, b) => a - b);
                const meanMs = frameDts.reduce((a, b) => a + b, 0) / frameDts.length;
                const p50Ms = sorted[Math.floor(sorted.length * 0.50)];
                const p95Ms = sorted[Math.floor(sorted.length * 0.95)];
                const p99Ms = sorted[Math.floor(sorted.length * 0.99)];
                const top1Pct = sorted.slice(Math.max(0, Math.floor(sorted.length * 0.99)));
                const low1PctMeanMs = top1Pct.reduce((a, b) => a + b, 0) / Math.max(1, top1Pct.length);

                const gl = eng.renderer.getContext();
                const dbgInfo = gl.getExtension('WEBGL_debug_renderer_info');
                const gpuRenderer = dbgInfo ? gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);

                const ppDiag = eng.renderPipeline.getDiagnostics();

                return {
                    gpuRenderer,
                    viewport: [eng.renderer.domElement.width, eng.renderer.domElement.height],
                    pixelRatio: eng.renderer.getPixelRatio(),
                    hasPostProcessing: ppDiag.enabled,
                    postProcessing: ppDiag,
                    hasSceneEnvironmentIBL: Boolean(eng.worldScene.environment),
                    fogType: 'CustomHeightFog+AerialPerspective',
                    totalMeshes,
                    totalInstancedMeshes: totalInstanced,
                    totalSceneTriangles: totalTris,
                    shadowCasters,
                    shadowReceivers,
                    materialMeshCounts: matMeshCounts,
                    materialTriangleCounts: matTriCounts,
                    shadowLights,
                    fpsBenchmark: {
                        frames: frameDts.length,
                        avgFps: Number((1000 / Math.max(0.1, meanMs)).toFixed(1)),
                        low1PctFps: Number((1000 / Math.max(0.1, low1PctMeanMs)).toFixed(1)),
                        p50Ms: Number(p50Ms.toFixed(2)),
                        p95Ms: Number(p95Ms.toFixed(2)),
                        p99Ms: Number(p99Ms.toFixed(2)),
                    },
                    spatialAudit: window.__guanglvSpatialAudit || null,
                };
            }"""
        )

        browser.close()

    # Filter out expected offline /api/auth/bootstrap 500 when running frontend-only preview
    asset_404s = [r for r in failed_requests if "/api/" not in r["url"]]

    report = {
        "capturedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "targetUrl": url,
        "sceneDiagnostics": scene_diag,
        "cameras": camera_reports,
        "consoleErrors": console_errors,
        "consoleWarningsCount": len(console_warnings),
        "pageErrors": page_errors,
        "failedRequests": failed_requests,
        "asset404Count": len(asset_404s),
    }

    out_json = out_dir / "render_diagnostics.json"
    out_json.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    # Print crisp terminal summary
    tris = scene_diag["materialTriangleCounts"]
    total_t = max(1, scene_diag["totalSceneTriangles"])
    pbr_t = tris.get("MeshStandardMaterial", 0) + tris.get("MeshPhysicalMaterial", 0)
    toon_t = tris.get("MeshToonMaterial", 0)
    csm0 = scene_diag["shadowLights"][0]["cmPerShadowTexel"] if scene_diag["shadowLights"] else None
    print("\n================ M1 VISUAL VERIFY SUMMARY ================")
    print(f"PostProcessing : {scene_diag['postProcessing']}")
    print(f"PBR Triangles  : {pbr_t}/{total_t} ({pbr_t * 100 / total_t:.1f}%) | Toon: {toon_t} ({toon_t * 100 / total_t:.1f}%)")
    print(f"CSM Cascade 0  : {csm0} cm/px (Target <= 3.0 cm/px)")
    print(f"Live FPS       : avg {scene_diag['fpsBenchmark']['avgFps']} FPS | 1% Low {scene_diag['fpsBenchmark']['low1PctFps']} FPS")
    print(f"SpatialAudit   : passed={scene_diag['spatialAudit']['passed'] if scene_diag['spatialAudit'] else 'N/A'}")
    print(f"PageErrors     : {len(page_errors)} | Asset 404s: {len(asset_404s)}")
    for c in camera_reports:
        print(
            f"  - {c['id']:28s} | DC={c['drawCalls']:3d} | CSM0={c['nearCascadeCmPerTexel']}cm/px | "
            f"Luma={c['luma']['meanLuma']:5.1f} | DR={c['luma']['dynamicRangeP95MinusP05']:5.1f} | "
            f"Bright={c['luma']['brightPixelRatio']*100:5.2f}%"
        )
    print(f"Saved report   : {out_json}")
    print("==========================================================\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:5201/?skipOnboarding=1")
    parser.add_argument("--out", default="docs/verify-m1")
    parser.add_argument("--baseline", default="docs/baseline-v0.6")
    args = parser.parse_args()
    run_verify(args.url, Path(args.out), Path(args.baseline))
