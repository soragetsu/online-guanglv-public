#!/usr/bin/env python3
"""
《网上广旅》v0.6 M3 专项驾驶动力学、变速箱、漂移胎烟与 HUD 自动化验收脚本
输出：
- docs/verify-m3/m3_dynamics_report.json
- docs/verify-m3/m0_vs_m3_physics.png（M0 基线 vs M3 5 车物理硬指标对比柱状图）
- docs/verify-m3/m3_gear_rpm_curves.png（5 车真实多速变速箱 RPM 攀升/红线换挡跌落曲线）
- docs/verify-m3/screenshots/m3_driving_showcase.png（跑车漂移起烟胎痕 / 电驴压弯 / SUV 草地越野 / 大巴刹车尾灯+Tweakpane 2x2 实测图）
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

VEHICLE_KINDS = ["escooter", "convertible", "suv", "taxi", "bus"]


def make_2x2_collage(items: list[tuple[Path, str]], out_path: Path, tile_w: int = 960, tile_h: int = 540) -> None:
    pad = 14
    header_h = 34
    sheet = Image.new("RGB", (2 * tile_w + 3 * pad, 2 * (tile_h + header_h) + 3 * pad), (15, 23, 30))
    draw = ImageDraw.Draw(sheet)
    for idx, (img_path, title) in enumerate(items[:4]):
        r = idx // 2
        c = idx % 2
        x = pad + c * (tile_w + pad)
        y = pad + r * (tile_h + header_h + pad)
        im = Image.open(img_path).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
        sheet.paste(im, (x, y + header_h))
        draw.text((x + 10, y + 8), title, fill=(235, 248, 246))
    sheet.save(out_path)


def plot_m0_vs_m3(m0_summary: list[dict[str, Any]], m3_summary: list[dict[str, Any]], out_path: Path) -> None:
    m0_map = {s["kind"]: s for s in m0_summary}
    m3_map = {s["kind"]: s for s in m3_summary}
    kinds = VEHICLE_KINDS
    x = np.arange(len(kinds))
    w = 0.36

    fig, axes = plt.subplots(2, 3, figsize=(16, 9), dpi=140)
    fig.suptitle("Online Guanglv v0.6 — M0 Baseline vs M3 Differentiated Driving Dynamics", fontsize=14, fontweight="bold")

    metrics = [
        ("time0To60Sec", "0-60 km/h Accel Time (s) [None=EV<60]", "#f59e0b"),
        ("brakeDistFromPeakM", "Emergency Brake Distance from Peak (m)", "#ef4444"),
        ("turnRadiusM", "Min Turning Radius (m)", "#3b82f6"),
        ("grassSpeedRetentionPct", "Grass/Offroad Speed Retention (%)", "#16a34a"),
        ("maxChassisRollDeg", "Max Chassis Roll / Lean (deg)", "#8b5cf6"),
        ("maxChassisPitchDeg", "Max Chassis Pitch Squat/Dive (deg)", "#0d9488"),
    ]

    for ax, (key, title, color) in zip(axes.flat, metrics):
        v0 = [0.0 if m0_map[k].get(key) is None else float(m0_map[k][key]) for k in kinds]
        v3 = [0.0 if m3_map[k].get(key) is None else float(m3_map[k][key]) for k in kinds]
        b0 = ax.bar(x - w / 2, v0, width=w, color="#94a3b8", alpha=0.72, label="M0 Baseline")
        b3 = ax.bar(x + w / 2, v3, width=w, color=color, alpha=0.92, label="M3 Upgraded")
        ax.set_xticks(x)
        ax.set_xticklabels(kinds, fontsize=9)
        ax.set_title(title, fontsize=10, fontweight="bold")
        ax.grid(axis="y", linestyle="--", alpha=0.35)
        ymax = max(v0 + v3 + [1.0])
        ax.set_ylim(0, ymax * 1.24)
        ax.legend(fontsize=8, loc="upper right")
        for bar, raw in zip(b0, [m0_map[k].get(key) for k in kinds]):
            lbl = "N/A" if raw is None else f"{raw:.1f}"
            ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + ymax * 0.015, lbl, ha="center", va="bottom", fontsize=7.5, color="#475569")
        for bar, raw in zip(b3, [m3_map[k].get(key) for k in kinds]):
            lbl = "N/A" if raw is None else f"{raw:.1f}"
            ax.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + ymax * 0.015, lbl, ha="center", va="bottom", fontsize=7.8, fontweight="bold", color="#0f172a")

    plt.tight_layout(rect=[0, 0, 1, 0.94])
    plt.savefig(out_path)
    plt.close(fig)


def plot_gear_rpm_curves(traces: dict[str, list[dict[str, Any]]], out_path: Path) -> None:
    fig, axes = plt.subplots(len(VEHICLE_KINDS), 2, figsize=(15, 11.5), dpi=135)
    fig.suptitle("Online Guanglv M3 — 5-Vehicle Gearbox RPM Sawtooth & Speed Curves (0–5s Full Throttle)", fontsize=13.5, fontweight="bold")

    colors = {
        "escooter": "#10b981",
        "convertible": "#ef4444",
        "suv": "#f59e0b",
        "taxi": "#3b82f6",
        "bus": "#8b5cf6",
    }

    for row, kind in enumerate(VEHICLE_KINDS):
        tr = traces[kind]
        ts = [p["t"] for p in tr]
        rpms = [p["rpm"] for p in tr]
        spds = [p["speedKmh"] for p in tr]
        gears = [p["gear"] for p in tr]

        ax_rpm = axes[row, 0]
        ax_spd = axes[row, 1]

        ax_rpm.plot(ts, rpms, color=colors[kind], linewidth=1.8)
        ax_rpm.set_ylabel("RPM")
        ax_rpm.set_title(f"{kind} — Real RPM & Upshift Drops (gears: {'→'.join(dict.fromkeys(gears))})", fontsize=9.5, fontweight="bold")
        ax_rpm.grid(True, linestyle="--", alpha=0.35)

        ax_spd.plot(ts, spds, color=colors[kind], linewidth=1.8)
        ax_spd.set_ylabel("km/h")
        ax_spd.set_title(f"{kind} — Speed Curve (Peak: {max(spds):.1f} km/h)", fontsize=9.5, fontweight="bold")
        ax_spd.grid(True, linestyle="--", alpha=0.35)

        if row == len(VEHICLE_KINDS) - 1:
            ax_rpm.set_xlabel("Time (s)")
            ax_spd.set_xlabel("Time (s)")

    plt.tight_layout(rect=[0, 0, 1, 0.96])
    plt.savefig(out_path)
    plt.close(fig)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:5203/?skipOnboarding=1")
    parser.add_argument("--m0", default="docs/baseline-v0.6/physics_summary.json")
    parser.add_argument("--out", default="docs/verify-m3")
    args = parser.parse_args()

    out_dir = Path(args.out)
    shots_dir = out_dir / "screenshots"
    shots_dir.mkdir(parents=True, exist_ok=True)

    console_errors: list[str] = []
    page_errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--use-gl=angle",
                "--enable-webgl",
                "--ignore-gpu-blocklist",
                "--window-size=1920,1080",
            ],
        )
        context = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page = context.new_page()
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: page_errors.append(str(err)))

        print(f"[M3] Loading {args.url} ...")
        page.goto(args.url, wait_until="domcontentloaded", timeout=60000)
        page.wait_for_function(
            """() => {
                const eng = window.__guanglvEngine;
                return Boolean(eng && eng.worldScene && eng.worldPhysics && eng.getWorldVehicles && eng.getWorldVehicles().length >= 5);
            }""",
            timeout=60000,
        )
        page.wait_for_timeout(1500)

        # -------------------------------------------------------------------
        # 1. Extended M3 Deterministic 5-Vehicle Physics + Gearbox + Drift + Bump Suite
        # -------------------------------------------------------------------
        print("[M3] Running extended 5-vehicle deterministic dynamics, gearbox, drift & suspension tests ...")
        m3_data = page.evaluate(
            """(kinds) => {
                const eng = window.__guanglvEngine;
                const vehicles = eng.getWorldVehicles();
                const fixedDt = 1 / 60;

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

                const summary = [];
                const traces = {};

                for (const kind of kinds) {
                    const veh = vehicles.find((v) => v.kind === kind);
                    if (!veh) continue;
                    eng.enterVehicle(veh);

                    // --- Test A: Asphalt Straight Acceleration (5s = 300 ticks) on West Ring x=-320 ---
                    veh.teleport([-320, 0.15, 240], 0, 0);
                    let time0To30 = null;
                    let time0To60 = null;
                    let peakSpeedMs = 0;
                    let maxPitchRad = 0;
                    let maxRollRad = 0;
                    let maxHeaveM = 0;
                    let shiftCount = 0;
                    let prevGear = '';
                    const trace = [];

                    for (let tick = 0; tick < 300; tick++) {
                        const inp = makeInput({ throttle: 1.0 });
                        veh.stepPhysicsControl(fixedDt, inp);
                        eng.worldPhysics.world.step();
                        veh.capturePostPhysicsStep();
                        veh.syncVisual(fixedDt, 1.0, inp);

                        const spdMs = Math.abs(veh.getForwardSpeed());
                        const spdKmh = spdMs * 3.6;
                        if (spdMs > peakSpeedMs) peakSpeedMs = spdMs;
                        if (time0To30 === null && spdKmh >= 30.0) {
                            time0To30 = Number(((tick + 1) * fixedDt).toFixed(3));
                        }
                        if (time0To60 === null && spdKmh >= 60.0) {
                            time0To60 = Number(((tick + 1) * fixedDt).toFixed(3));
                        }
                        const pitch = Math.abs(veh.chassisGroup.rotation.x);
                        const roll = Math.abs(veh.chassisGroup.rotation.z);
                        const heave = Math.abs(veh.chassisGroup.position.y);
                        if (pitch > maxPitchRad) maxPitchRad = pitch;
                        if (roll > maxRollRad) maxRollRad = roll;
                        if (heave > maxHeaveM) maxHeaveM = heave;

                        const g = veh.getCurrentGearLabel();
                        if (prevGear && g !== prevGear && g !== 'P') shiftCount++;
                        prevGear = g;

                        if (tick % 3 === 0) {
                            trace.push({
                                t: Number(((tick + 1) * fixedDt).toFixed(3)),
                                speedKmh: Number(spdKmh.toFixed(2)),
                                rpm: Math.round(veh.getCurrentRpm()),
                                gear: g,
                            });
                        }
                    }
                    traces[kind] = trace;

                    // --- Test B: Emergency Braking from Peak Speed ---
                    const brakeStartPos = veh.getPosition();
                    let brakeTicks = 0;
                    for (let tick = 0; tick < 360; tick++) {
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

                    // --- Test B2: Equal-Speed 60-0 km/h Braking (or 50-0 for escooter) ---
                    const eqEntryMs = kind === 'escooter' ? 13.89 : 16.67;
                    veh.teleport([-320, 0.15, 220], 0, eqEntryMs);
                    const eqStart = veh.getPosition();
                    for (let tick = 0; tick < 360; tick++) {
                        const inp = makeInput({ brake: true, handbrake: true });
                        veh.stepPhysicsControl(fixedDt, inp);
                        eng.worldPhysics.world.step();
                        veh.capturePostPhysicsStep();
                        veh.syncVisual(fixedDt, 1.0, inp);
                        if (Math.abs(veh.getForwardSpeed()) < 0.05) break;
                    }
                    const eqEnd = veh.getPosition();
                    const brakeDistEqualM = Math.hypot(eqEnd[0] - eqStart[0], eqEnd[2] - eqStart[2]);

                    // --- Test C: Steady-State Turning Circle on Open West Meadow (-380, 0) ---
                    veh.teleport([-380, 0.15, 0], 0, 12.0);
                    let yawAccum = 0;
                    let arcDist = 0;
                    let prevPos = veh.getPosition();
                    let prevYaw = veh.getYaw();
                    let signedRollPeak = 0;
                    for (let tick = 0; tick < 240; tick++) {
                        const inp = makeInput({ throttle: 0.65, steer: 1.0 });
                        veh.stepPhysicsControl(fixedDt, inp);
                        eng.worldPhysics.world.step();
                        veh.capturePostPhysicsStep();
                        veh.syncVisual(fixedDt, 1.0, inp);
                        const curPos = veh.getPosition();
                        const curYaw = veh.getYaw();
                        const rz = veh.chassisGroup.rotation.z;
                        if (Math.abs(rz) > maxRollRad) maxRollRad = Math.abs(rz);
                        if (Math.abs(rz) > Math.abs(signedRollPeak)) signedRollPeak = rz;
                        if (tick >= 60) {
                            arcDist += Math.hypot(curPos[0] - prevPos[0], curPos[2] - prevPos[2]);
                            yawAccum += Math.abs(curYaw - prevYaw);
                        }
                        prevPos = curPos;
                        prevYaw = curYaw;
                    }
                    const turnRadiusM = yawAccum > 0.05 ? arcDist / yawAccum : 999;

                    // --- Test D: Grass / Offroad Straight Accel (x=-385 meadow) ---
                    veh.teleport([-385, 0.15, 240], 0, 0);
                    let peakGrassMs = 0;
                    let grassMaxHeaveM = 0;
                    for (let tick = 0; tick < 300; tick++) {
                        const inp = makeInput({ throttle: 1.0 });
                        veh.stepPhysicsControl(fixedDt, inp);
                        eng.worldPhysics.world.step();
                        veh.capturePostPhysicsStep();
                        veh.syncVisual(fixedDt, 1.0, inp);
                        const spd = Math.abs(veh.getForwardSpeed());
                        if (spd > peakGrassMs) peakGrassMs = spd;
                        const hv = Math.abs(veh.chassisGroup.position.y);
                        if (hv > grassMaxHeaveM) grassMaxHeaveM = hv;
                    }
                    const grassRetentionPct = peakSpeedMs > 0.1 ? (peakGrassMs / peakSpeedMs) * 100 : 100;

                    // --- Test E: Speedbump Lane Impulse (x=-294, z=104->148) ---
                    veh.teleport([-294, 0.15, 104], Math.PI, 14.0);
                    let bumpMaxHeaveMm = 0;
                    let bumpSurfaceHits = 0;
                    for (let tick = 0; tick < 180; tick++) {
                        const inp = makeInput({ throttle: 0.7 });
                        veh.stepPhysicsControl(fixedDt, inp);
                        eng.worldPhysics.world.step();
                        veh.capturePostPhysicsStep();
                        veh.syncVisual(fixedDt, 1.0, inp);
                        if (veh.getSurfaceKind() === 'speedbump') bumpSurfaceHits++;
                        const hvMm = Math.abs(veh.chassisGroup.position.y) * 1000;
                        if (hvMm > bumpMaxHeaveMm) bumpMaxHeaveMm = hvMm;
                    }

                    summary.push({
                        kind,
                        displayName: veh.displayName,
                        handlingTag: veh.handling.handlingTag,
                        gears: veh.handling.gearCount === 0 ? 'E' : `${veh.handling.gearCount}速`,
                        shiftCount,
                        peakAsphaltKmh: Number((peakSpeedMs * 3.6).toFixed(2)),
                        time0To30Sec: time0To30,
                        time0To60Sec: time0To60,
                        brakeDistFromPeakM: Number(brakeDistM.toFixed(2)),
                        brakeDistEqual60M: Number(brakeDistEqualM.toFixed(2)),
                        brakeTimeSec: Number((brakeTicks * fixedDt).toFixed(3)),
                        turnRadiusM: Number(turnRadiusM.toFixed(2)),
                        peakGrassKmh: Number((peakGrassMs * 3.6).toFixed(2)),
                        grassSpeedRetentionPct: Number(grassRetentionPct.toFixed(1)),
                        maxChassisPitchDeg: Number(((maxPitchRad * 180) / Math.PI).toFixed(2)),
                        maxChassisRollDeg: Number(((maxRollRad * 180) / Math.PI).toFixed(2)),
                        signedTurnRollDeg: Number(((signedRollPeak * 180) / Math.PI).toFixed(2)),
                        grassHeaveMm: Number((grassMaxHeaveM * 1000).toFixed(1)),
                        speedbumpHeaveMm: Number(bumpMaxHeaveMm.toFixed(1)),
                        speedbumpHits: bumpSurfaceHits,
                    });

                    eng.exitCurrentVehicle();
                }

                // --- Test F: Convertible Controlled RWD Drift + Smoke + Skidmarks ---
                const conv = vehicles.find((v) => v.kind === 'convertible');
                eng.enterVehicle(conv);
                eng.vehicleEffects.resetMarksAndSmoke();
                conv.teleport([-320, 0.15, 220], 0, 26.0);
                let driftEntered = false;
                let maxDriftAngleDeg = 0;
                let driftTicks = 0;
                for (let tick = 0; tick < 130; tick++) {
                    const inp = makeInput({
                        throttle: 0.92,
                        steer: 1.0,
                        handbrake: tick < 85,
                    });
                    conv.stepPhysicsControl(fixedDt, inp);
                    eng.worldPhysics.world.step();
                    conv.capturePostPhysicsStep();
                    conv.syncVisual(fixedDt, 1.0, inp);
                    eng.vehicleEffects.update(fixedDt);
                    if (conv.isDrifting()) {
                        driftEntered = true;
                        driftTicks++;
                    }
                    const ang = conv.getDriftAngleDeg();
                    if (ang > maxDriftAngleDeg) maxDriftAngleDeg = ang;
                }
                const fxStats = eng.vehicleEffects.getStats();
                const driftReport = {
                    driftEntered,
                    driftTicks,
                    maxDriftAngleDeg: Number(maxDriftAngleDeg.toFixed(1)),
                    spinoutFree: maxDriftAngleDeg > 14 && maxDriftAngleDeg < 52,
                    activeSmoke: fxStats.activeSmoke,
                    activeSkids: fxStats.activeSkids,
                };
                eng.exitCurrentVehicle();

                eng.lastFrameTime = performance.now();
                eng.rafId = requestAnimationFrame(eng.loop);
                return { summary, traces, driftReport };
            }""",
            VEHICLE_KINDS,
        )

        # -------------------------------------------------------------------
        # 2. Live Visual Showcase Captures (HUD + Drift Smoke + Lean + Tweakpane)
        # -------------------------------------------------------------------
        print("[M3] Capturing 4 live M3 visual showcase shots ...")
        shots: list[tuple[Path, str]] = []

        # Shot 1: Convertible RWD Drift with Tire Smoke + Skidmarks + Live Drift HUD
        page.evaluate(
            """() => {
                const eng = window.__guanglvEngine;
                if (eng.rafId !== null) { cancelAnimationFrame(eng.rafId); eng.rafId = null; }
                const conv = eng.getWorldVehicles().find((v) => v.kind === 'convertible');
                eng.enterVehicle(conv);
                eng.vehicleEffects.resetMarksAndSmoke();
                conv.teleport([-40, 0.15, 66], -Math.PI / 2, 25.0);
                const fixedDt = 1 / 60;
                let lastInp = { throttle: 0.95, steer: 1.0, brake: false, handbrake: true, boost: false, jump: false, horn: false, interact: false, cameraReset: false, source: 'keyboard' };
                for (let t = 0; t < 75; t++) {
                    conv.stepPhysicsControl(fixedDt, lastInp);
                    eng.worldPhysics.world.step();
                    conv.capturePostPhysicsStep();
                    conv.syncVisual(fixedDt, 1.0, lastInp);
                    eng.vehicleEffects.update(fixedDt);
                }
                const p = conv.getPosition();
                const y = conv.getYaw();
                eng.camera.fov = 62;
                eng.camera.position.set(p[0] + Math.sin(y) * 9.5 + 3.2, p[1] + 3.6, p[2] + Math.cos(y) * 9.5 + 2.4);
                eng.camera.lookAt(p[0], p[1] + 0.9, p[2]);
                eng.camera.updateProjectionMatrix();
                eng.renderer.render(eng.worldScene, eng.camera);
                const tel = conv.getTelemetry(lastInp, null, false);
                eng.callbacks?.onTelemetry?.(tel);
            }"""
        )
        page.wait_for_timeout(150)
        p1 = shots_dir / "m3_shot1_convertible_drift.png"
        page.screenshot(path=str(p1))
        shots.append((p1, "1. Convertible RWD Drift: Tire Smoke + Skidmarks + Real RPM/Gear/Drift HUD"))

        # Shot 2: E-Scooter -24° Inward Cornering Lean + EV HUD
        page.evaluate(
            """() => {
                const eng = window.__guanglvEngine;
                eng.exitCurrentVehicle();
                const scoot = eng.getWorldVehicles().find((v) => v.kind === 'escooter');
                eng.enterVehicle(scoot);
                scoot.teleport([156, 0.15, 36], 0, 12.5);
                const fixedDt = 1 / 60;
                const inp = { throttle: 1.0, steer: 1.0, brake: false, handbrake: false, boost: true, jump: false, horn: false, interact: false, cameraReset: false, source: 'keyboard' };
                for (let t = 0; t < 36; t++) {
                    scoot.stepPhysicsControl(fixedDt, inp);
                    eng.worldPhysics.world.step();
                    scoot.capturePostPhysicsStep();
                    scoot.syncVisual(fixedDt, 1.0, inp);
                }
                const p = scoot.getPosition();
                const y = scoot.getYaw();
                eng.camera.fov = 56;
                eng.camera.position.set(p[0] + Math.sin(y) * 5.6 - 1.8, p[1] + 2.3, p[2] + Math.cos(y) * 5.6 + 1.2);
                eng.camera.lookAt(p[0], p[1] + 0.9, p[2]);
                eng.camera.updateProjectionMatrix();
                eng.renderer.render(eng.worldScene, eng.camera);
                eng.callbacks?.onTelemetry?.(scoot.getTelemetry(inp, null, false));
            }"""
        )
        page.wait_for_timeout(150)
        p2 = shots_dir / "m3_shot2_escooter_lean.png"
        page.screenshot(path=str(p2))
        shots.append((p2, "2. E-Scooter -24 deg Inward Lean + EV Instant Launch HUD"))

        # Shot 3: SUV Off-Road Grass Full-Speed + Soft Suspension Roll/Dust + Grass Badge HUD
        page.evaluate(
            """() => {
                const eng = window.__guanglvEngine;
                eng.exitCurrentVehicle();
                const suv = eng.getWorldVehicles().find((v) => v.kind === 'suv');
                eng.enterVehicle(suv);
                eng.vehicleEffects.resetMarksAndSmoke();
                suv.teleport([-112, 0.15, 25], 0, 22.0);
                const fixedDt = 1 / 60;
                const inp = { throttle: 1.0, steer: 0.75, brake: false, handbrake: false, boost: false, jump: false, horn: false, interact: false, cameraReset: false, source: 'keyboard' };
                for (let t = 0; t < 48; t++) {
                    suv.stepPhysicsControl(fixedDt, inp);
                    eng.worldPhysics.world.step();
                    suv.capturePostPhysicsStep();
                    suv.syncVisual(fixedDt, 1.0, inp);
                    eng.vehicleEffects.update(fixedDt);
                }
                const p = suv.getPosition();
                const y = suv.getYaw();
                eng.camera.fov = 58;
                eng.camera.position.set(p[0] + Math.sin(y) * 8.5 + 2.5, p[1] + 3.2, p[2] + Math.cos(y) * 8.5);
                eng.camera.lookAt(p[0], p[1] + 1.0, p[2]);
                eng.camera.updateProjectionMatrix();
                eng.renderer.render(eng.worldScene, eng.camera);
                eng.callbacks?.onTelemetry?.(suv.getTelemetry(inp, null, false));
            }"""
        )
        page.wait_for_timeout(150)
        p3 = shots_dir / "m3_shot3_suv_offroad.png"
        page.screenshot(path=str(p3))
        shots.append((p3, "3. SUV 100% Grass Retention + Soft Suspension Roll + Surface Badge HUD"))

        # Shot 4: Bus Heavy Braking Nose-Dive + Bright Brake Taillights + Live Tweakpane (F6)
        page.evaluate(
            """() => {
                const eng = window.__guanglvEngine;
                eng.exitCurrentVehicle();
                const bus = eng.getWorldVehicles().find((v) => v.kind === 'bus');
                eng.enterVehicle(bus);
                eng.setVehicleTweakpaneVisible(true);
                bus.teleport([0, 0.15, 115], 0, 21.0);
                const fixedDt = 1 / 60;
                const inp = { throttle: 0, steer: 0.55, brake: true, handbrake: false, boost: false, jump: false, horn: false, interact: false, cameraReset: false, source: 'keyboard' };
                for (let t = 0; t < 24; t++) {
                    bus.stepPhysicsControl(fixedDt, inp);
                    eng.worldPhysics.world.step();
                    bus.capturePostPhysicsStep();
                    bus.syncVisual(fixedDt, 1.0, inp);
                }
                const p = bus.getPosition();
                const y = bus.getYaw();
                eng.camera.fov = 56;
                eng.camera.position.set(p[0] + Math.sin(y) * 10.2 + 2.8, p[1] + 3.6, p[2] + Math.cos(y) * 10.2);
                eng.camera.lookAt(p[0], p[1] + 1.2, p[2]);
                eng.camera.updateProjectionMatrix();
                eng.renderer.render(eng.worldScene, eng.camera);
                eng.callbacks?.onTelemetry?.(bus.getTelemetry(inp, null, false));
            }"""
        )
        page.wait_for_timeout(200)
        tweakpane_visible = page.locator("#guanglv-vehicle-tweakpane").is_visible()
        p4 = shots_dir / "m3_shot4_bus_brake_tweakpane.png"
        page.screenshot(path=str(p4))
        shots.append((p4, "4. Bus Heavy Air-Suspension Braking + Brake Taillights + Tweakpane (F6)"))

        browser.close()

    make_2x2_collage(shots, shots_dir / "m3_driving_showcase.png")
    plot_gear_rpm_curves(m3_data["traces"], out_dir / "m3_gear_rpm_curves.png")

    m0_path = Path(args.m0)
    if m0_path.exists():
        m0_summary = json.loads(m0_path.read_text(encoding="utf-8"))
        plot_m0_vs_m3(m0_summary, m3_data["summary"], out_dir / "m0_vs_m3_physics.png")

    report = {
        "summary": m3_data["summary"],
        "driftReport": m3_data["driftReport"],
        "tweakpaneRendered": tweakpane_visible,
        "pageErrors": page_errors,
        "consoleErrorsCount": len(console_errors),
    }
    (out_dir / "m3_dynamics_report.json").write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
