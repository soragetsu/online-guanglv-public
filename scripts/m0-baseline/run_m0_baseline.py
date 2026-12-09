#!/usr/bin/env python3
"""
《网上广旅》v0.6 M0 可复用自动化基线取证脚本
====================================================================
功能（单命令一键复跑，供 M0/M1/M3/M4/M6 做 Before/After 客观对比）：
1. 6 大固化标准机位（含 3 英雄机位）1080p 原图 + Rec.709 去色灰度明度图 + 对比拼图；
2. 实时 WebGL / Three.js 渲染与 ShadowMap 精度诊断（材质占比、cm/px、FPS、1% Low、SpatialAudit、Error/404）；
3. 5 款车型（电驴/跑车/SUV/出租车/接驳车）确定性 60Hz 物理回放测试，输出逐帧 CSV + 汇总表 + 对比图；
4. 5 款车型实时 Web Audio 引擎声采集（WAV）+ FFT 频谱图 + K-Weighted LUFS 响度分析。

用法示例：
  python scripts/m0-baseline/run_m0_baseline.py \
      --url "http://127.0.0.1:5199/?skipOnboarding=1" \
      --out "docs/baseline-v0.6"
"""

from __future__ import annotations

import argparse
import base64
import csv
import json
import math
import os
import struct
import time
import wave
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
from scipy import signal

# ---------------------------------------------------------------------------
# 6 大固化标准机位（严禁随意改动，确保 M0 -> M1 -> M2 -> M6 同机位可比）
# ---------------------------------------------------------------------------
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
        "label": "Diag 4: West Bank Void Overview (Day)",
        "zh": "全景机位④ 邕江西岸空白草地俯瞰",
        "isHero": False,
        "timeOfDay": "day",
        "pos": [-205.0, 42.0, 128.0],
        "lookAt": [-275.0, 0.0, 10.0],
        "fov": 58.0,
    },
    {
        "id": "cam05-overview-hq-west-green",
        "label": "Diag 5: HQ West Greenfield Overview (Day)",
        "zh": "全景机位⑤ 总部西侧空绿地俯瞰",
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

VEHICLE_KINDS = ["escooter", "convertible", "suv", "taxi", "bus"]


def save_grayscale_value_map(raw_png: Path, gray_png: Path) -> dict[str, float]:
    """Convert RGB image to Rec.709 luminance grayscale Value Map & compute contrast metrics."""
    img = Image.open(raw_png).convert("RGB")
    arr = np.asarray(img, dtype=np.float32)
    lum = 0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2]
    lum_u8 = np.clip(lum, 0, 255).astype(np.uint8)
    Image.fromarray(lum_u8, mode="L").save(gray_png)

    p05, p50, p95 = np.percentile(lum, [5, 50, 95])
    dark_ratio = float(np.mean(lum < 45.0))
    mid_ratio = float(np.mean((lum >= 45.0) & (lum <= 210.0)))
    bright_ratio = float(np.mean(lum > 210.0))
    return {
        "meanLuma": round(float(np.mean(lum)), 2),
        "stdLuma": round(float(np.std(lum)), 2),
        "p05Luma": round(float(p05), 2),
        "p50Luma": round(float(p50), 2),
        "p95Luma": round(float(p95), 2),
        "dynamicRangeP95MinusP05": round(float(p95 - p05), 2),
        "darkPixelRatio": round(dark_ratio, 4),
        "midPixelRatio": round(mid_ratio, 4),
        "brightPixelRatio": round(bright_ratio, 4),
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
        (18, 24, 30),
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


def compute_lufs_itu1770(samples: np.ndarray, sample_rate: int) -> dict[str, float]:
    """Compute approximate ITU-R BS.1770-4 K-weighted integrated LUFS + RMS/Peak dBFS."""
    if len(samples) == 0:
        return {"integratedLufs": -99.0, "rmsDbfs": -99.0, "peakDbfs": -99.0}

    # Stage 1: High-shelf K-weighting pre-filter (~+4 dB above 1.5 kHz)
    # Stage 2: High-pass RLB weighting (~38 Hz)
    # Using standard bilinear approximation for 48kHz / 44.1kHz
    f0 = 1681.974450955533
    G = 3.999843853973347
    Q = 0.7071752369554196
    K = math.tan(math.pi * f0 / sample_rate)
    Vh = 10.0 ** (G / 20.0)
    Vb = Vh ** 0.4996667741545416
    a0 = 1.0 + K / Q + K * K
    b_hs = np.array([(Vh + Vb * K / Q + K * K) / a0, 2.0 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0])
    a_hs = np.array([1.0, 2.0 * (K * K - 1.0) / a0, (1.0 - K / Q + K * K) / a0])

    f0_hp = 38.13547087602444
    Q_hp = 0.5003270373238773
    K_hp = math.tan(math.pi * f0_hp / sample_rate)
    a0_hp = 1.0 + K_hp / Q_hp + K_hp * K_hp
    b_hp = np.array([1.0 / a0_hp, -2.0 / a0_hp, 1.0 / a0_hp])
    a_hp = np.array([1.0, 2.0 * (K_hp * K_hp - 1.0) / a0_hp, (1.0 - K_hp / Q_hp + K_hp * K_hp) / a0_hp])

    y = signal.lfilter(b_hs, a_hs, samples)
    y = signal.lfilter(b_hp, a_hp, y)

    mean_sq = float(np.mean(y * y))
    lufs = -0.691 + 10.0 * math.log10(max(mean_sq, 1e-12))
    rms = float(np.sqrt(np.mean(samples * samples)))
    peak = float(np.max(np.abs(samples)))
    return {
        "integratedLufs": round(lufs, 2),
        "rmsDbfs": round(20.0 * math.log10(max(rms, 1e-9)), 2),
        "peakDbfs": round(20.0 * math.log10(max(peak, 1e-9)), 2),
    }


def write_wav_mono(path: Path, samples: np.ndarray, sample_rate: int) -> None:
    clipped = np.clip(samples, -1.0, 1.0)
    pcm16 = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm16.tobytes())


def plot_physics_comparison(summary: list[dict[str, Any]], out_path: Path) -> None:
    kinds = [s["kind"] for s in summary]
    x = np.arange(len(kinds))
    fig, axes = plt.subplots(2, 3, figsize=(15, 8.5), dpi=140)
    fig.suptitle("Online Guanglv v0.5b Baseline — 5-Vehicle Deterministic Physics Diagnostics", fontsize=14, fontweight="bold")

    metrics = [
        ("peakAsphaltKmh", "Peak Asphalt Speed (km/h)", "#0d9488"),
        ("time0To60Sec", "0-60 km/h Time (s, None=Unreached)", "#f59e0b"),
        ("brakeDistFromPeakM", "Emergency Brake Distance (m)", "#ef4444"),
        ("turnRadiusM", "Min Turning Radius (m)", "#3b82f6"),
        ("grassSpeedRetentionPct", "Grass Speed Retention (%)", "#16a34a"),
        ("maxChassisRollDeg", "Max Chassis Roll / Lean (deg)", "#8b5cf6"),
    ]
    for ax, (key, title, color) in zip(axes.flat, metrics):
        vals = [0.0 if s[key] is None else float(s[key]) for s in summary]
        bars = ax.bar(x, vals, color=color, alpha=0.86, width=0.58)
        ax.set_xticks(x)
        ax.set_xticklabels(kinds, fontsize=9)
        ax.set_title(title, fontsize=10, fontweight="bold")
        ax.grid(axis="y", linestyle="--", alpha=0.35)
        for bar, raw_val in zip(bars, [s[key] for s in summary]):
            lbl = "N/A" if raw_val is None else f"{raw_val:.2f}"
            ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + max(vals + [1]) * 0.02, lbl, ha="center", va="bottom", fontsize=8)

    plt.tight_layout(rect=[0, 0, 1, 0.94])
    plt.savefig(out_path)
    plt.close(fig)


def plot_audio_spectrograms(audio_records: list[dict[str, Any]], out_path: Path) -> None:
    fig, axes = plt.subplots(len(audio_records), 2, figsize=(15, 2.7 * len(audio_records)), dpi=140)
    fig.suptitle("Online Guanglv v0.5b Baseline — Live WebAudio Engine FFT Spectrograms & Spectral Profile", fontsize=13, fontweight="bold")

    for row, rec in enumerate(audio_records):
        sr = rec["sampleRate"]
        samples = rec["samples"]
        kind = rec["kind"]
        ax_spec = axes[row, 0]
        ax_fft = axes[row, 1]

        freqs, times, Sxx = signal.spectrogram(samples, fs=sr, nperseg=1024, noverlap=768, window="hann")
        mask = freqs <= 2500
        Sxx_db = 10.0 * np.log10(np.maximum(Sxx[mask, :], 1e-12))
        ax_spec.pcolormesh(times, freqs[mask], Sxx_db, shading="gouraud", cmap="magma", vmin=-95, vmax=-20)
        ax_spec.set_ylabel("Hz")
        ax_spec.set_title(
            f"{kind} | LUFS={rec['lufs']['integratedLufs']} dB | Centroid={rec['spectralCentroidHz']} Hz | Flatness={rec['spectralFlatness']}",
            fontsize=9.5,
            fontweight="bold",
        )
        if row == len(audio_records) - 1:
            ax_spec.set_xlabel("Time (s): [0-1s idle | 1-3.5s accel | 3.5-5s boost | 5-6s coast]")

        # Average PSD in accel+boost window (1.5s..4.8s)
        i0 = int(1.5 * sr)
        i1 = min(len(samples), int(4.8 * sr))
        seg = samples[i0:i1] if i1 > i0 + 1024 else samples
        f_psd, psd = signal.welch(seg, fs=sr, nperseg=2048)
        m2 = f_psd <= 2500
        psd_db = 10.0 * np.log10(np.maximum(psd[m2], 1e-14))
        ax_fft.plot(f_psd[m2], psd_db, color="#0d9488", linewidth=1.2)
        ax_fft.set_ylim(-110, -15)
        ax_fft.set_ylabel("PSD (dB)")
        ax_fft.grid(True, linestyle="--", alpha=0.35)
        ax_fft.set_title(f"{kind} Avg Power Spectrum (1.5s–4.8s)", fontsize=9)
        if row == len(audio_records) - 1:
            ax_fft.set_xlabel("Frequency (Hz)")

    plt.tight_layout(rect=[0, 0, 1, 0.96])
    plt.savefig(out_path)
    plt.close(fig)


def run_baseline(url: str, out_dir: Path) -> None:
    screenshots_dir = out_dir / "screenshots"
    audio_dir = out_dir / "audio"
    screenshots_dir.mkdir(parents=True, exist_ok=True)
    audio_dir.mkdir(parents=True, exist_ok=True)

    console_errors: list[str] = []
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

        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.on(
            "response",
            lambda resp: failed_requests.append({"url": resp.url, "status": resp.status})
            if resp.status >= 400
            else None,
        )

        print(f"[M0] Navigating to {url} ...")
        page.goto(url, wait_until="domcontentloaded", timeout=60000)

        # Wait until GuanglvEngine & HubPortWorld are completely mounted
        page.wait_for_function(
            """() => {
                const eng = window.__guanglvEngine;
                return Boolean(eng && eng.worldScene && eng.worldPhysics && eng.getWorldVehicles && eng.getWorldVehicles().length >= 5);
            }""",
            timeout=60000,
        )
        # Let textures/models settle
        page.wait_for_timeout(1800)

        # Hide HUD overlay for pure clean 3D beauty captures while keeping engine running
        page.evaluate(
            """() => {
                const style = document.createElement('style');
                style.id = '__m0-hide-hud';
                style.textContent = 'body > #root > div > div:not(:first-child) { opacity: 0 !important; pointer-events: none !important; }';
                document.head.appendChild(style);
            }"""
        )

        # -------------------------------------------------------------------
        # PART A + B: 6 Fixed-Camera 1080p Shots + Value Maps + Render Telemetry
        # -------------------------------------------------------------------
        camera_reports: list[dict[str, Any]] = []
        raw_sheet_items: list[tuple[Path, str]] = []
        gray_sheet_items: list[tuple[Path, str]] = []

        for cam in STANDARD_CAMERAS:
            print(f"[M0] Capturing {cam['id']} ({cam['timeOfDay']}) ...")
            cam_diag = page.evaluate(
                """(cam) => {
                    const eng = window.__guanglvEngine;
                    eng.setTimeOfDay(cam.timeOfDay);
                    // Freeze normal loop camera override by entering photo mode (or manual render)
                    eng.camera.fov = cam.fov;
                    eng.camera.aspect = 1920 / 1080;
                    eng.camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
                    eng.camera.lookAt(cam.lookAt[0], cam.lookAt[1], cam.lookAt[2]);
                    eng.camera.updateProjectionMatrix();
                    eng.camera.updateMatrixWorld(true);
                    eng.renderer.render(eng.worldScene, eng.camera);

                    const info = eng.renderer.info;
                    const dataUrl = eng.renderer.domElement.toDataURL('image/png');
                    return {
                        drawCalls: info.render.calls,
                        triangles: info.render.triangles,
                        geometries: info.memory.geometries,
                        textures: info.memory.textures,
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
            raw_sheet_items.append((raw_path, f"{cam['id']} (DC={cam_diag['drawCalls']})"))
            gray_sheet_items.append(
                (gray_path, f"{cam['id']} Luma={luma_stats['meanLuma']} DR={luma_stats['dynamicRangeP95MinusP05']}")
            )
            camera_reports.append(
                {
                    "id": cam["id"],
                    "label": cam["label"],
                    "zh": cam["zh"],
                    "isHero": cam["isHero"],
                    "timeOfDay": cam["timeOfDay"],
                    "drawCalls": cam_diag["drawCalls"],
                    "triangles": cam_diag["triangles"],
                    "geometries": cam_diag["geometries"],
                    "textures": cam_diag["textures"],
                    "luma": luma_stats,
                }
            )

        make_contact_sheet(raw_sheet_items, screenshots_dir / "contact_sheet_raw.png")
        make_contact_sheet(gray_sheet_items, screenshots_dir / "contact_sheet_grayscale.png")

        # Deep Scene Material / ShadowMap / FPS Diagnostics (restore 'day')
        print("[M0] Running WebGL material, ShadowMap & 180-frame FPS diagnostics ...")
        scene_diag = page.evaluate(
            """async () => {
                const eng = window.__guanglvEngine;
                eng.setTimeOfDay('day');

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
                            frustumSpanMeters: [spanX, spanY],
                            cmPerShadowTexel: mapW > 0 ? Number(((spanX * 100) / mapW).toFixed(2)) : null,
                            bias: obj.shadow?.bias,
                            normalBias: obj.shadow?.normalBias,
                        });
                    }
                    if (obj.isMesh) {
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

                // Measure 180 live frames at normal loop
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

                return {
                    gpuRenderer,
                    viewport: [eng.renderer.domElement.width, eng.renderer.domElement.height],
                    pixelRatio: eng.renderer.getPixelRatio(),
                    toneMapping: eng.renderer.toneMapping,
                    toneMappingExposure: eng.renderer.toneMappingExposure,
                    hasPostProcessing: false,
                    hasSceneEnvironmentIBL: Boolean(eng.worldScene.environment),
                    fogType: eng.worldScene.fog ? eng.worldScene.fog.constructor.name : 'None',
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

        # -------------------------------------------------------------------
        # PART C: Deterministic 5-Vehicle Physics Replay (Fixed 60Hz Stepped)
        # -------------------------------------------------------------------
        print("[M0] Running deterministic 5-vehicle 60Hz physics replay ...")
        physics_result = page.evaluate(
            """(kinds) => {
                const eng = window.__guanglvEngine;
                const vehicles = eng.getWorldVehicles();
                const fixedDt = 1 / 60;

                // Stop live RAF briefly so our deterministic fixed-step replay has ZERO interference
                if (eng.rafId !== null) {
                    cancelAnimationFrame(eng.rafId);
                    eng.rafId = null;
                }

                const makeInput = (overrides = {}) => ({
                    throttle: 0,
                    steer: 0,
                    brake: false,
                    handbrake: false,
                    boost: false,
                    jump: false,
                    horn: false,
                    interact: false,
                    cameraReset: false,
                    source: 'keyboard',
                    ...overrides,
                });

                const rows = [];
                const summary = [];

                for (const kind of kinds) {
                    const veh = vehicles.find((v) => v.kind === kind);
                    if (!veh) continue;

                    eng.enterVehicle(veh);

                    // --- Test 1: Asphalt Straight Acceleration (5s = 300 ticks) on unobstructed West Ring Road x=-320 ---
                    veh.teleport([-320, 0.15, 240], 0, 0);
                    let time0To60 = null;
                    let peakSpeedMs = 0;
                    let maxPitchRad = 0;
                    let maxRollRad = 0;

                    for (let tick = 0; tick < 300; tick++) {
                        const inp = makeInput({ throttle: 1.0 });
                        veh.stepPhysicsControl(fixedDt, inp);
                        eng.worldPhysics.world.step();
                        veh.capturePostPhysicsStep();
                        veh.syncVisual(fixedDt, 1.0, inp);

                        const spdMs = Math.abs(veh.getForwardSpeed());
                        const spdKmh = spdMs * 3.6;
                        if (spdMs > peakSpeedMs) peakSpeedMs = spdMs;
                        if (time0To60 === null && spdKmh >= 60.0) {
                            time0To60 = Number(((tick + 1) * fixedDt).toFixed(3));
                        }
                        const pitch = Math.abs(veh.chassisGroup.rotation.x);
                        const roll = Math.abs(veh.chassisGroup.rotation.z);
                        if (pitch > maxPitchRad) maxPitchRad = pitch;
                        if (roll > maxRollRad) maxRollRad = roll;

                        if (tick % 6 === 0) {
                            const p = veh.getPosition();
                            rows.push({
                                kind,
                                phase: 'asphalt_accel',
                                tSec: Number(((tick + 1) * fixedDt).toFixed(3)),
                                x: Number(p[0].toFixed(3)),
                                z: Number(p[2].toFixed(3)),
                                speedKmh: Number(spdKmh.toFixed(2)),
                                yawDeg: Number(((veh.getYaw() * 180) / Math.PI).toFixed(2)),
                                pitchDeg: Number(((veh.chassisGroup.rotation.x * 180) / Math.PI).toFixed(2)),
                                rollDeg: Number(((veh.chassisGroup.rotation.z * 180) / Math.PI).toFixed(2)),
                            });
                        }
                    }

                    // --- Test 2: Emergency Braking from Peak Speed ---
                    const brakeStartPos = veh.getPosition();
                    let brakeTicks = 0;
                    for (let tick = 0; tick < 300; tick++) {
                        const inp = makeInput({ brake: true, handbrake: true });
                        veh.stepPhysicsControl(fixedDt, inp);
                        eng.worldPhysics.world.step();
                        veh.capturePostPhysicsStep();
                        veh.syncVisual(fixedDt, 1.0, inp);
                        const pitch = Math.abs(veh.chassisGroup.rotation.x);
                        if (pitch > maxPitchRad) maxPitchRad = pitch;
                        brakeTicks = tick + 1;
                        if (Math.abs(veh.getForwardSpeed()) < 0.05) break;
                    }
                    const brakeEndPos = veh.getPosition();
                    const brakeDistM = Math.hypot(
                        brakeEndPos[0] - brakeStartPos[0],
                        brakeEndPos[2] - brakeStartPos[2]
                    );

                    // --- Test 3: Steady-State Turning Circle on Open West Meadow (-380, 0) ---
                    veh.teleport([-380, 0.15, 0], 0, 12.0);
                    let yawAccum = 0;
                    let arcDist = 0;
                    let prevPos = veh.getPosition();
                    let prevYaw = veh.getYaw();
                    for (let tick = 0; tick < 240; tick++) {
                        const inp = makeInput({ throttle: 0.65, steer: 1.0 });
                        veh.stepPhysicsControl(fixedDt, inp);
                        eng.worldPhysics.world.step();
                        veh.capturePostPhysicsStep();
                        veh.syncVisual(fixedDt, 1.0, inp);
                        const curPos = veh.getPosition();
                        const curYaw = veh.getYaw();
                        const roll = Math.abs(veh.chassisGroup.rotation.z);
                        if (roll > maxRollRad) maxRollRad = roll;
                        if (tick >= 60) {
                            arcDist += Math.hypot(curPos[0] - prevPos[0], curPos[2] - prevPos[2]);
                            yawAccum += Math.abs(curYaw - prevYaw);
                        }
                        prevPos = curPos;
                        prevYaw = curYaw;
                    }
                    const turnRadiusM = yawAccum > 0.05 ? arcDist / yawAccum : 999;

                    // --- Test 4: Grass / Offroad Straight Accel (x=-385 meadow) ---
                    veh.teleport([-385, 0.15, 240], 0, 0);
                    let peakGrassMs = 0;
                    for (let tick = 0; tick < 300; tick++) {
                        const inp = makeInput({ throttle: 1.0 });
                        veh.stepPhysicsControl(fixedDt, inp);
                        eng.worldPhysics.world.step();
                        veh.capturePostPhysicsStep();
                        veh.syncVisual(fixedDt, 1.0, inp);
                        const spd = Math.abs(veh.getForwardSpeed());
                        if (spd > peakGrassMs) peakGrassMs = spd;
                    }
                    const grassRetentionPct = peakSpeedMs > 0.1 ? (peakGrassMs / peakSpeedMs) * 100 : 100;

                    summary.push({
                        kind,
                        displayName: veh.displayName,
                        peakAsphaltKmh: Number((peakSpeedMs * 3.6).toFixed(2)),
                        time0To60Sec: time0To60,
                        brakeDistFromPeakM: Number(brakeDistM.toFixed(2)),
                        brakeTimeSec: Number((brakeTicks * fixedDt).toFixed(3)),
                        turnRadiusM: Number(turnRadiusM.toFixed(2)),
                        peakGrassKmh: Number((peakGrassMs * 3.6).toFixed(2)),
                        grassSpeedRetentionPct: Number(grassRetentionPct.toFixed(1)),
                        maxChassisPitchDeg: Number(((maxPitchRad * 180) / Math.PI).toFixed(2)),
                        maxChassisRollDeg: Number(((maxRollRad * 180) / Math.PI).toFixed(2)),
                    });

                    eng.exitCurrentVehicle();
                }

                // Restore RAF
                eng.lastFrameTime = performance.now();
                eng.rafId = requestAnimationFrame(eng.loop);
                return { rows, summary };
            }""",
            VEHICLE_KINDS,
        )

        # Save physics CSV, JSON & chart
        csv_path = out_dir / "physics_replay.csv"
        if physics_result["rows"]:
            with csv_path.open("w", newline="", encoding="utf-8") as f:
                writer = csv.DictWriter(f, fieldnames=list(physics_result["rows"][0].keys()))
                writer.writeheader()
                writer.writerows(physics_result["rows"])
        (out_dir / "physics_summary.json").write_text(
            json.dumps(physics_result["summary"], indent=2, ensure_ascii=False), encoding="utf-8"
        )
        plot_physics_comparison(physics_result["summary"], out_dir / "physics_comparison.png")

        # -------------------------------------------------------------------
        # PART D: Live WebAudio Engine Sound Capture (5 Vehicles -> WAV + FFT + LUFS)
        # -------------------------------------------------------------------
        print("[M0] Recording live WebAudio motor synthesis for 5 vehicles (6s each) ...")
        audio_captures = page.evaluate(
            """async (kinds) => {
                const eng = window.__guanglvEngine;
                eng.audio.unlock();
                if (eng.audio.ctx && eng.audio.ctx.state === 'suspended') {
                    await eng.audio.ctx.resume();
                }
                // Mute BGM during pure engine sound measurement
                eng.audio.setBgmMuted(true);

                const ctx = eng.audio.ctx;
                const sampleRate = ctx.sampleRate;
                const motorGain = eng.audio.motorGain;
                const specs = {
                    escooter: { maxSpd: 15.5, boostSpd: 21.5 },
                    convertible: { maxSpd: 34.0, boostSpd: 46.0 },
                    suv: { maxSpd: 29.0, boostSpd: 41.0 },
                    taxi: { maxSpd: 28.0, boostSpd: 38.0 },
                    bus: { maxSpd: 24.0, boostSpd: 33.0 },
                };

                // Pause engine RAF so eng.audio.update() is driven strictly by our standardized 6s profile
                if (eng.rafId !== null) {
                    cancelAnimationFrame(eng.rafId);
                    eng.rafId = null;
                }

                const results = [];
                for (const kind of kinds) {
                    const chunks = [];
                    const proc = ctx.createScriptProcessor(2048, 1, 1);
                    const silentSink = ctx.createGain();
                    silentSink.gain.value = 0;

                    proc.onaudioprocess = (ev) => {
                        const input = ev.inputBuffer.getChannelData(0);
                        chunks.push(new Float32Array(input));
                    };
                    motorGain.connect(proc);
                    proc.connect(silentSink);
                    silentSink.connect(ctx.destination);

                    const sp = specs[kind];
                    const totalMs = 6000;
                    const stepMs = 20;
                    const steps = totalMs / stepMs;
                    for (let i = 0; i < steps; i++) {
                        const t = (i * stepMs) / 1000;
                        let spd = 0;
                        let throttle = 0;
                        let boost = false;
                        if (t < 1.0) {
                            spd = 0;
                            throttle = 0;
                        } else if (t < 3.5) {
                            const u = (t - 1.0) / 2.5;
                            spd = sp.maxSpd * u;
                            throttle = 1.0;
                        } else if (t < 5.0) {
                            const u = (t - 3.5) / 1.5;
                            spd = sp.maxSpd + (sp.boostSpd - sp.maxSpd) * u;
                            throttle = 1.0;
                            boost = true;
                        } else {
                            const u = (t - 5.0) / 1.0;
                            spd = sp.boostSpd * (1.0 - u * 0.65);
                            throttle = 0;
                        }
                        eng.audio.update(stepMs / 1000, {
                            position: [0, 0, 0],
                            inTunnel: false,
                            isDriving: true,
                            vehicleKind: kind,
                            vehicleSpeedMs: spd,
                            vehicleBoost: boost,
                            vehicleThrottle: throttle,
                            onFootSpeedMs: 0,
                            onFootGrounded: false,
                            onFootSprinting: false,
                        });
                        await new Promise((r) => setTimeout(r, stepMs));
                    }

                    // Silence motor between vehicles
                    eng.audio.update(0.05, {
                        position: [0, 0, 0],
                        inTunnel: false,
                        isDriving: false,
                        vehicleKind: null,
                        vehicleSpeedMs: 0,
                        vehicleBoost: false,
                        vehicleThrottle: 0,
                        onFootSpeedMs: 0,
                        onFootGrounded: false,
                        onFootSprinting: false,
                    });

                    motorGain.disconnect(proc);
                    proc.disconnect();
                    silentSink.disconnect();

                    const totalLen = chunks.reduce((a, c) => a + c.length, 0);
                    const merged = new Float32Array(totalLen);
                    let off = 0;
                    for (const c of chunks) {
                        merged.set(c, off);
                        off += c.length;
                    }
                    // Downsample 2x if >24kHz just for compact JSON transfer? No, encode Float32 -> Int16 Base64 cleanly!
                    const i16 = new Int16Array(merged.length);
                    for (let i = 0; i < merged.length; i++) {
                        const v = Math.max(-1, Math.min(1, merged[i]));
                        i16[i] = Math.round(v * 32767);
                    }
                    const bytes = new Uint8Array(i16.buffer);
                    let bin = '';
                    const chunkSz = 16384;
                    for (let i = 0; i < bytes.length; i += chunkSz) {
                        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSz));
                    }
                    results.push({
                        kind,
                        sampleRate,
                        sampleCount: merged.length,
                        pcm16Base64: btoa(bin),
                    });
                    await new Promise((r) => setTimeout(r, 150));
                }

                eng.lastFrameTime = performance.now();
                eng.rafId = requestAnimationFrame(eng.loop);
                return results;
            }""",
            VEHICLE_KINDS,
        )

        audio_summary: list[dict[str, Any]] = []
        audio_plot_records: list[dict[str, Any]] = []
        for cap in audio_captures:
            kind = cap["kind"]
            sr = int(cap["sampleRate"])
            raw_bytes = base64.b64decode(cap["pcm16Base64"])
            samples = np.frombuffer(raw_bytes, dtype=np.int16).astype(np.float32) / 32767.0
            wav_path = audio_dir / f"baseline_{kind}_engine.wav"
            write_wav_mono(wav_path, samples, sr)

            lufs = compute_lufs_itu1770(samples, sr)
            # Spectral features over active accel+boost segment
            i0 = int(1.5 * sr)
            i1 = min(len(samples), int(4.8 * sr))
            seg = samples[i0:i1] if i1 > i0 + 1024 else samples
            f_psd, psd = signal.welch(seg, fs=sr, nperseg=2048)
            psd_safe = np.maximum(psd, 1e-18)
            centroid = float(np.sum(f_psd * psd_safe) / np.sum(psd_safe))
            geo_mean = float(np.exp(np.mean(np.log(psd_safe))))
            arith_mean = float(np.mean(psd_safe))
            flatness = geo_mean / max(arith_mean, 1e-18)
            peak_freq = float(f_psd[int(np.argmax(psd_safe))])

            rec = {
                "kind": kind,
                "sampleRate": sr,
                "durationSec": round(len(samples) / sr, 2),
                "wavFile": f"audio/{wav_path.name}",
                "lufs": lufs,
                "dominantFreqHz": round(peak_freq, 1),
                "spectralCentroidHz": round(centroid, 1),
                "spectralFlatness": round(flatness, 5),
            }
            audio_summary.append(rec)
            audio_plot_records.append({**rec, "samples": samples})

        plot_audio_spectrograms(audio_plot_records, audio_dir / "fft_spectrograms.png")
        (audio_dir / "audio_diagnostics.json").write_text(
            json.dumps(audio_summary, indent=2, ensure_ascii=False), encoding="utf-8"
        )

        # Save unified render diagnostics report
        render_report = {
            "capturedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
            "targetUrl": url,
            "sceneDiagnostics": scene_diag,
            "cameras": camera_reports,
            "consoleErrors": console_errors,
            "pageErrors": page_errors,
            "failedRequests": failed_requests,
        }
        (out_dir / "render_diagnostics.json").write_text(
            json.dumps(render_report, indent=2, ensure_ascii=False), encoding="utf-8"
        )

        browser.close()
    print(f"[M0] Complete! All artifacts written to {out_dir}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Online Guanglv v0.6 M0 Baseline Capture Runner")
    parser.add_argument("--url", default="http://127.0.0.1:5199/?skipOnboarding=1", help="Target client URL")
    parser.add_argument("--out", default="docs/baseline-v0.6", help="Output directory")
    args = parser.parse_args()
    run_baseline(args.url, Path(args.out))


if __name__ == "__main__":
    main()
