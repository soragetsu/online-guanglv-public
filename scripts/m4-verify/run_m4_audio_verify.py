#!/usr/bin/env python3
"""
Online Guanglv v0.6 M4 Audio Soundscape Verification & Blind-Test Capture Suite.
Captures:
  1. Standardized 6s engine synthesis WAVs (same excitation profile as M0 baseline for direct Before/After FFT & LUFS comparison).
  2. Rich 10s blind-listening showcase WAVs for all 5 vehicles (ignition -> multi-gear accel -> boost/surface/bump -> drift/brake -> air-brake/horn).
  3. Subsystem checks: AudioWorklet active, tunnel reverb wet delta, spatial ambience zones (Qilou & Yongjiang), BGM frequency ducking, 0 clipping, 0 console/404 errors, 180-frame FPS.
  4. High-res comparison charts: m0_vs_m4_fft_comparison.png & m4_5vehicles_spectral_profile.png.
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import time
import wave
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy import signal
from playwright.sync_api import sync_playwright

VEHICLE_KINDS = ["escooter", "convertible", "suv", "taxi", "bus"]
VEHICLE_LABELS = {
    "escooter": "E-Scooter (PWM)",
    "convertible": "Sports Convertible (V6+Turbo)",
    "suv": "Off-Road SUV (Deep 60-180Hz)",
    "taxi": "City Taxi (Smooth I4)",
    "bus": "Shuttle Bus (Diesel+AirBrake)",
}


def write_wav_mono(path: Path, samples: np.ndarray, sample_rate: int) -> None:
    clipped = np.clip(samples, -1.0, 1.0)
    pcm16 = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm16.tobytes())


def read_wav_mono(path: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        n = wf.getnframes()
        raw = wf.readframes(n)
        arr = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32767.0
        return arr, sr


def compute_lufs_itu1770(samples: np.ndarray, sr: int) -> dict[str, Any]:
    """ITU-R BS.1770-4 K-weighted integrated loudness + RMS + peak + clipping count."""
    if len(samples) < 1024:
        return {
            "integratedLufs": -70.0,
            "rmsDbfs": -70.0,
            "peakDbfs": -70.0,
            "clippedSamples": 0,
        }

    # Stage 1: high-shelf pre-filter (+4 dB above ~1.68 kHz)
    f0 = 1681.974450955533
    g_db = 3.999843853973347
    q = 0.7071752369554196
    k = math.tan(math.pi * f0 / sr)
    vh = 10.0 ** (g_db / 20.0)
    vb = vh ** 0.4996667741545416
    a0 = 1.0 + k / q + k * k
    b_hs = np.array([(vh + vb * k / q + k * k) / a0, 2.0 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0])
    a_hs = np.array([1.0, 2.0 * (k * k - 1.0) / a0, (1.0 - k / q + k * k) / a0])

    # Stage 2: RLB high-pass (~38 Hz)
    f1 = 38.13547087602444
    q1 = 0.5003270373238773
    k1 = math.tan(math.pi * f1 / sr)
    a0_hp = 1.0 + k1 / q1 + k1 * k1
    b_hp = np.array([1.0 / a0_hp, -2.0 / a0_hp, 1.0 / a0_hp])
    a_hp = np.array([1.0, 2.0 * (k1 * k1 - 1.0) / a0_hp, (1.0 - k1 / q1 + k1 * k1) / a0_hp])

    y = signal.lfilter(b_hs, a_hs, samples.astype(np.float64))
    y = signal.lfilter(b_hp, a_hp, y)

    # 400ms gating blocks with 75% overlap (100ms step)
    block_len = int(0.4 * sr)
    hop = int(0.1 * sr)
    powers: list[float] = []
    for start in range(0, max(1, len(y) - block_len + 1), hop):
        blk = y[start : start + block_len]
        if len(blk) < block_len // 2:
            continue
        ms = float(np.mean(blk * blk))
        if ms > 1e-12:
            l_blk = -0.691 + 10.0 * math.log10(ms)
            if l_blk > -70.0:
                powers.append(ms)

    if powers:
        abs_mean = float(np.mean(powers))
        rel_thresh = -0.691 + 10.0 * math.log10(abs_mean) - 10.0
        gated = [p for p in powers if (-0.691 + 10.0 * math.log10(p)) >= rel_thresh]
        final_ms = float(np.mean(gated)) if gated else abs_mean
        lufs = -0.691 + 10.0 * math.log10(max(final_ms, 1e-12))
    else:
        lufs = -70.0

    rms = float(np.sqrt(np.mean(samples.astype(np.float64) ** 2)))
    peak = float(np.max(np.abs(samples)))
    clipped = int(np.sum(np.abs(samples) >= 0.995))

    return {
        "integratedLufs": round(lufs, 2),
        "rmsDbfs": round(20.0 * math.log10(max(rms, 1e-9)), 2),
        "peakDbfs": round(20.0 * math.log10(max(peak, 1e-9)), 2),
        "clippedSamples": clipped,
    }


def analyze_spectrum(samples: np.ndarray, sr: int, t0: float, t1: float) -> dict[str, Any]:
    i0 = int(t0 * sr)
    i1 = min(len(samples), int(t1 * sr))
    seg = samples[i0:i1] if i1 > i0 + 1024 else samples
    f_psd, psd = signal.welch(seg, fs=sr, nperseg=2048)
    psd_safe = np.maximum(psd, 1e-18)

    centroid = float(np.sum(f_psd * psd_safe) / np.sum(psd_safe))
    geo_mean = float(np.exp(np.mean(np.log(psd_safe))))
    arith_mean = float(np.mean(psd_safe))
    flatness = geo_mean / max(arith_mean, 1e-18)
    peak_freq = float(f_psd[int(np.argmax(psd_safe))])

    total_e = float(np.sum(psd_safe[(f_psd >= 20) & (f_psd <= 8000)]))
    low_e = float(np.sum(psd_safe[(f_psd >= 20) & (f_psd < 180)])) / max(total_e, 1e-18) * 100.0
    mid_e = float(np.sum(psd_safe[(f_psd >= 180) & (f_psd < 1000)])) / max(total_e, 1e-18) * 100.0
    high_e = float(np.sum(psd_safe[(f_psd >= 1000) & (f_psd <= 8000)])) / max(total_e, 1e-18) * 100.0

    return {
        "dominantFreqHz": round(peak_freq, 1),
        "spectralCentroidHz": round(centroid, 1),
        "spectralFlatness": round(flatness, 5),
        "bandEnergyPct": {
            "low_20_180Hz": round(low_e, 1),
            "mid_180_1000Hz": round(mid_e, 1),
            "high_1k_8kHz": round(high_e, 1),
        },
        "f_psd": f_psd,
        "psd": psd_safe,
    }


def plot_m0_vs_m4_comparison(
    m0_dir: Path,
    m4_records: list[dict[str, Any]],
    out_path: Path,
) -> None:
    fig, axes = plt.subplots(len(m4_records), 3, figsize=(18, 16), dpi=135)
    fig.suptitle(
        "Online Guanglv v0.6 — M0 Baseline vs M4 Six-Layer Physical Hybrid Soundscape (FFT & Power Spectrum)",
        fontsize=14,
        fontweight="bold",
        y=0.992,
    )

    for row, rec in enumerate(m4_records):
        kind = rec["kind"]
        sr_m4 = rec["sampleRate"]
        s_m4 = rec["samples"]

        # Load M0 baseline wav if present
        m0_wav = m0_dir / f"baseline_{kind}_engine.wav"
        has_m0 = m0_wav.exists()
        if has_m0:
            s_m0, sr_m0 = read_wav_mono(m0_wav)
        else:
            s_m0, sr_m0 = np.zeros_like(s_m4), sr_m4

        ax_m0 = axes[row, 0]
        ax_m4 = axes[row, 1]
        ax_psd = axes[row, 2]

        # M0 spectrogram
        f0, t0, sxx0 = signal.spectrogram(s_m0, fs=sr_m0, nperseg=1024, noverlap=768)
        m0_mask = f0 <= 3200
        ax_m0.pcolormesh(t0, f0[m0_mask], 10.0 * np.log10(np.maximum(sxx0[m0_mask], 1e-12)), shading="gouraud", cmap="magma", vmin=-95, vmax=-15)
        ax_m0.set_ylabel(f"{kind}\nHz", fontsize=9, fontweight="bold")
        ax_m0.set_title(f"M0 Baseline | {kind} (Flat bare oscillators)", fontsize=9)

        # M4 spectrogram
        f4, t4, sxx4 = signal.spectrogram(s_m4, fs=sr_m4, nperseg=1024, noverlap=768)
        m4_mask = f4 <= 3200
        ax_m4.pcolormesh(t4, f4[m4_mask], 10.0 * np.log10(np.maximum(sxx4[m4_mask], 1e-12)), shading="gouraud", cmap="magma", vmin=-95, vmax=-15)
        ax_m4.set_title(
            f"M4 New | LUFS={rec['lufs']['integratedLufs']} | Peak={rec['lufs']['peakDbfs']} dBFS | Centroid={rec['spectralCentroidHz']} Hz",
            fontsize=9,
            fontweight="bold",
            color="#0f766e",
        )

        # PSD overlay M0 vs M4
        if has_m0:
            spec_m0 = analyze_spectrum(s_m0, sr_m0, 1.5, 4.8)
            f_p0 = spec_m0["f_psd"]
            p0 = spec_m0["psd"]
            m_p0 = f_p0 <= 3200
            ax_psd.plot(f_p0[m_p0], 10.0 * np.log10(p0[m_p0]), color="#94a3b8", linewidth=1.1, linestyle="--", label="M0 Baseline")

        f_p4 = rec["spec"]["f_psd"]
        p4 = rec["spec"]["psd"]
        m_p4 = f_p4 <= 3200
        ax_psd.plot(f_p4[m_p4], 10.0 * np.log10(p4[m_p4]), color="#0d9488", linewidth=1.5, label="M4 Hybrid")
        ax_psd.set_ylim(-105, -10)
        ax_psd.grid(True, linestyle="--", alpha=0.35)
        ax_psd.set_ylabel("PSD (dB)")
        ax_psd.set_title(f"{VEHICLE_LABELS[kind]} — Avg PSD", fontsize=9)
        if row == 0:
            ax_psd.legend(loc="upper right", fontsize=8)
        if row == len(m4_records) - 1:
            ax_m0.set_xlabel("Time (s)")
            ax_m4.set_xlabel("Time (s)")
            ax_psd.set_xlabel("Frequency (Hz)")

    plt.tight_layout(rect=[0, 0, 1, 0.975])
    plt.savefig(out_path)
    plt.close(fig)


def plot_spectral_profile(records: list[dict[str, Any]], out_path: Path) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(16, 4.8), dpi=135)
    fig.suptitle("M4 Five-Vehicle Timbral Separation & Comfort Headphone Mix (-22 ~ -26 LUFS)", fontsize=13, fontweight="bold")

    kinds = [r["kind"] for r in records]
    x = np.arange(len(kinds))

    # 1. Integrated LUFS vs Comfort Headphone Driving Band (bars grow upward from -36 dB floor)
    lufs_vals = [r["lufs"]["integratedLufs"] for r in records]
    floor = -36.0
    axes[0].axhspan(-26.0, -21.5, color="#14b8a6", alpha=0.25, label="Comfort Mix (-26..-21.5 LUFS)")
    bars = axes[0].bar(x, [v - floor for v in lufs_vals], bottom=floor, color="#0f766e", width=0.55)
    axes[0].set_ylim(floor, -12)
    axes[0].set_xticks(x)
    axes[0].set_xticklabels(kinds, rotation=15)
    axes[0].set_ylabel("Integrated LUFS")
    axes[0].set_title("Loudness Calibration (6s Standard)")
    axes[0].legend(loc="lower right", fontsize=8)
    axes[0].grid(True, axis="y", linestyle="--", alpha=0.35)
    for b, v in zip(bars, lufs_vals):
        axes[0].text(b.get_x() + b.get_width() / 2, v + 0.5, f"{v:.1f}", ha="center", va="bottom", fontsize=8.5, fontweight="bold")

    # 2. Spectral Centroid & Dominant Freq Separation
    centroids = [r["spectralCentroidHz"] for r in records]
    doms = [r["dominantFreqHz"] for r in records]
    axes[1].bar(x - 0.18, centroids, width=0.34, color="#2563eb", label="Spectral Centroid (Hz)")
    axes[1].bar(x + 0.18, doms, width=0.34, color="#f59e0b", label="Dominant Peak (Hz)")
    axes[1].set_xticks(x)
    axes[1].set_xticklabels(kinds, rotation=15)
    axes[1].set_ylabel("Frequency (Hz)")
    axes[1].set_title("Spectral Signature Separation")
    axes[1].legend(fontsize=8)
    axes[1].grid(True, axis="y", linestyle="--", alpha=0.35)

    # 3. 3-Band Energy Distribution (%)
    lows = [r["bandEnergyPct"]["low_20_180Hz"] for r in records]
    mids = [r["bandEnergyPct"]["mid_180_1000Hz"] for r in records]
    highs = [r["bandEnergyPct"]["high_1k_8kHz"] for r in records]
    axes[2].bar(x, lows, width=0.55, color="#1e3a8a", label="Low 20–180 Hz")
    axes[2].bar(x, mids, width=0.55, bottom=lows, color="#0d9488", label="Mid 180–1000 Hz")
    axes[2].bar(x, highs, width=0.55, bottom=np.array(lows) + np.array(mids), color="#f97316", label="High 1–8 kHz")
    axes[2].set_xticks(x)
    axes[2].set_xticklabels(kinds, rotation=15)
    axes[2].set_ylabel("Energy Share (%)")
    axes[2].set_ylim(0, 105)
    axes[2].set_title("3-Band Timbral Energy Share")
    axes[2].legend(fontsize=8)
    axes[2].grid(True, axis="y", linestyle="--", alpha=0.35)

    plt.tight_layout(rect=[0, 0, 1, 0.92])
    plt.savefig(out_path)
    plt.close(fig)


def decode_pcm16_b64(b64: str) -> np.ndarray:
    raw = base64.b64decode(b64)
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32767.0


def run_verification(url: str, out_dir: Path, m0_audio_dir: Path) -> None:
    audio_dir = out_dir / "audio"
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
            if resp.status >= 400 and "/api/auth/bootstrap" not in resp.url
            else None,
        )

        print(f"[M4] Navigating to {url} ...")
        page.goto(url, wait_until="domcontentloaded", timeout=60000)
        page.wait_for_function(
            """() => {
                const eng = window.__guanglvEngine;
                return Boolean(eng && eng.worldScene && eng.worldPhysics && eng.getWorldVehicles && eng.getWorldVehicles().length >= 5);
            }""",
            timeout=60000,
        )
        page.wait_for_timeout(1200)

        # Unlock audio & wait for AudioWorklet registration
        diag_init = page.evaluate(
            """async () => {
                const eng = window.__guanglvEngine;
                eng.audio.unlock();
                if (eng.audio.ctx && eng.audio.ctx.state === 'suspended') {
                    await eng.audio.ctx.resume();
                }
                for (let i = 0; i < 40; i++) {
                    const d = eng.audio.getDiagnostics();
                    if (d.vehicle && d.vehicle.workletState !== 'pending') return d;
                    await new Promise((r) => setTimeout(r, 50));
                }
                return eng.audio.getDiagnostics();
            }"""
        )
        print(f"[M4] Audio initialized: worklet={diag_init.get('vehicle', {}).get('workletState')}, sr={diag_init.get('sampleRate')}")

        # --- Measure 180-frame live FPS with active driving audio ---
        fps_report = page.evaluate(
            """async () => {
                const eng = window.__guanglvEngine;
                const dts = [];
                let last = performance.now();
                for (let i = 0; i < 180; i++) {
                    await new Promise((r) => requestAnimationFrame(r));
                    const now = performance.now();
                    dts.push(now - last);
                    last = now;
                }
                dts.sort((a, b) => a - b);
                const avgDt = dts.reduce((a, b) => a + b, 0) / dts.length;
                const p99Dt = dts[Math.min(dts.length - 1, Math.floor(dts.length * 0.99))];
                return {
                    avgFps: Number((1000 / Math.max(avgDt, 0.1)).toFixed(1)),
                    onePctLowFps: Number((1000 / Math.max(p99Dt, 0.1)).toFixed(1)),
                    p50Ms: Number(dts[Math.floor(dts.length * 0.5)].toFixed(2)),
                    p99Ms: Number(p99Dt.toFixed(2)),
                };
            }"""
        )
        print(f"[M4] 180-frame FPS: avg={fps_report['avgFps']} FPS, 1% Low={fps_report['onePctLowFps']} FPS")

        # --- Capture 6s standard comparison + 10s blind-test clips + subsystem checks ---
        capture_bundle = page.evaluate(
            """async (kinds) => {
                const eng = window.__guanglvEngine;
                const ctx = eng.audio.ctx;
                const sampleRate = ctx.sampleRate;
                const masterTap = eng.audio.masterGain;

                if (eng.rafId !== null) {
                    cancelAnimationFrame(eng.rafId);
                    eng.rafId = null;
                }

                // Mute BGM for clean vehicle acoustic measurement
                eng.audio.setBgmMuted(true);

                function encodePcm16(chunks) {
                    const totalLen = chunks.reduce((a, c) => a + c.length, 0);
                    const merged = new Float32Array(totalLen);
                    let off = 0;
                    for (const c of chunks) {
                        merged.set(c, off);
                        off += c.length;
                    }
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
                    return { sampleCount: merged.length, pcm16Base64: btoa(bin) };
                }

                async function recordSession(durationMs, stepFn) {
                    const chunks = [];
                    const proc = ctx.createScriptProcessor(2048, 1, 1);
                    const silentSink = ctx.createGain();
                    silentSink.gain.value = 0;
                    proc.onaudioprocess = (ev) => {
                        chunks.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
                    };
                    masterTap.connect(proc);
                    proc.connect(silentSink);
                    silentSink.connect(ctx.destination);

                    const stepMs = 20;
                    const steps = Math.floor(durationMs / stepMs);
                    for (let i = 0; i < steps; i++) {
                        stepFn((i * stepMs) / 1000, stepMs / 1000, i);
                        await new Promise((r) => setTimeout(r, stepMs));
                    }

                    // Silence between recordings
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
                    await new Promise((r) => setTimeout(r, 120));

                    masterTap.disconnect(proc);
                    proc.disconnect();
                    silentSink.disconnect();
                    return encodePcm16(chunks);
                }

                const specs = {
                    escooter: { maxSpd: 15.5, boostSpd: 21.5, horn: [659.25, 880.0] },
                    convertible: { maxSpd: 34.0, boostSpd: 46.0, horn: [415.3, 523.25] },
                    suv: { maxSpd: 29.0, boostSpd: 41.0, horn: [349.23, 440.0] },
                    taxi: { maxSpd: 28.0, boostSpd: 38.0, horn: [392.0, 493.88] },
                    bus: { maxSpd: 24.0, boostSpd: 33.0, horn: [207.65, 261.63] },
                };

                // 1) Standardized 6s clips (identical excitation timeline to M0 baseline!)
                const std6s = [];
                for (const kind of kinds) {
                    const sp = specs[kind];
                    const rec = await recordSession(6000, (t, dt) => {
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
                        eng.audio.update(dt, {
                            position: [0, 0, 66],
                            inTunnel: false,
                            isDriving: true,
                            vehicleKind: kind,
                            vehicleSpeedMs: spd,
                            vehicleBoost: boost,
                            vehicleThrottle: throttle,
                            surfaceKind: 'asphalt',
                            onFootSpeedMs: 0,
                            onFootGrounded: false,
                            onFootSprinting: false,
                        });
                    });
                    std6s.push({ kind, sampleRate, ...rec });
                }

                // 2) Rich 10s Blind-Test clips (ignition -> multi-gear accel -> boost/surface -> drift/brake -> stop/airbrake + horn)
                const blind10s = [];
                for (const kind of kinds) {
                    const sp = specs[kind];
                    let ignited = false;
                    let honked = false;
                    let bumped = false;
                    const rec = await recordSession(10000, (t, dt) => {
                        if (!ignited && t >= 0.08) {
                            ignited = true;
                            eng.audio.playVehicleDoor(kind, true);
                        }
                        let spd = 0;
                        let throttle = 0;
                        let boost = false;
                        let braking = false;
                        let drifting = false;
                        let surface = 'asphalt';
                        let susp = 0;

                        if (t < 1.1) {
                            spd = 0;
                            throttle = 0;
                        } else if (t < 4.8) {
                            const u = (t - 1.1) / 3.7;
                            spd = sp.maxSpd * u;
                            throttle = 1.0;
                        } else if (t < 6.6) {
                            const u = (t - 4.8) / 1.8;
                            spd = sp.maxSpd + (sp.boostSpd - sp.maxSpd) * u;
                            throttle = 1.0;
                            boost = true;
                            if (kind === 'suv' && t > 5.3) surface = 'gravel';
                            if (t > 5.8 && !bumped) {
                                bumped = true;
                                surface = 'speedbump';
                                susp = 0.72;
                            }
                        } else if (t < 8.1) {
                            const u = (t - 6.6) / 1.5;
                            spd = sp.boostSpd * (1.0 - u * 0.75);
                            throttle = 0;
                            braking = u > 0.25;
                            drifting = kind === 'convertible' && u < 0.7;
                        } else {
                            const u = (t - 8.1) / 1.9;
                            spd = Math.max(0, sp.boostSpd * 0.25 * (1.0 - u * 1.4));
                            throttle = 0;
                            braking = spd > 0.3;
                            if (!honked && t >= 9.15) {
                                honked = true;
                                eng.audio.playHorn(kind, sp.horn);
                            }
                        }

                        eng.audio.update(dt, {
                            position: [0, 0, 66],
                            inTunnel: false,
                            isDriving: true,
                            vehicleKind: kind,
                            vehicleSpeedMs: spd,
                            vehicleBoost: boost,
                            vehicleThrottle: throttle,
                            isBraking: braking,
                            isDrifting: drifting,
                            driftAngleDeg: drifting ? 24 : 0,
                            surfaceKind: surface,
                            suspensionCompression: susp,
                            onFootSpeedMs: 0,
                            onFootGrounded: false,
                            onFootSprinting: false,
                        });
                    });
                    blind10s.push({ kind, sampleRate, ...rec });
                }

                // 3) Subsystem Verifications: Tunnel Reverb, Spatial Zones (Qilou & River), BGM Frequency Ducking
                eng.audio.update(0.05, {
                    position: [112, 0, -34],
                    inTunnel: false,
                    isDriving: false,
                    vehicleKind: null,
                    vehicleSpeedMs: 0,
                    vehicleBoost: false,
                    vehicleThrottle: 0,
                    onFootSpeedMs: 0,
                    onFootGrounded: true,
                    onFootSprinting: false,
                });
                const qilouDiag = eng.audio.getDiagnostics();

                eng.audio.update(0.05, {
                    position: [-195, 0, 10],
                    inTunnel: false,
                    isDriving: false,
                    vehicleKind: null,
                    vehicleSpeedMs: 0,
                    vehicleBoost: false,
                    vehicleThrottle: 0,
                    onFootSpeedMs: 0,
                    onFootGrounded: true,
                    onFootSprinting: false,
                });
                const riverDiag = eng.audio.getDiagnostics();

                // High-load revving BGM ducking & Tunnel mode check
                for (let i = 0; i < 25; i++) {
                    eng.audio.update(0.02, {
                        position: [0, 0, 0],
                        inTunnel: true,
                        isDriving: true,
                        vehicleKind: 'convertible',
                        vehicleSpeedMs: 32,
                        vehicleBoost: true,
                        vehicleThrottle: 1.0,
                        onFootSpeedMs: 0,
                        onFootGrounded: false,
                        onFootSprinting: false,
                    });
                    await new Promise((r) => setTimeout(r, 15));
                }
                const tunnelRevDiag = eng.audio.getDiagnostics();

                // Cleanly restore silence and RAF
                eng.audio.update(0.05, {
                    position: [0, 0, 0],
                    inTunnel: false,
                    isDriving: false,
                    vehicleKind: null,
                    vehicleSpeedMs: 0,
                    vehicleBoost: false,
                    vehicleThrottle: 0,
                    onFootSpeedMs: 0,
                    onFootGrounded: true,
                    onFootSprinting: false,
                });
                eng.audio.setBgmMuted(false);
                eng.lastFrameTime = performance.now();
                eng.rafId = requestAnimationFrame(eng.loop);

                return {
                    std6s,
                    blind10s,
                    subsystems: {
                        qilouDiag,
                        riverDiag,
                        tunnelRevDiag,
                    },
                };
            }""",
            VEHICLE_KINDS,
        )

        # Save & analyze 6s standardized WAVs
        std_summary: list[dict[str, Any]] = []
        std_plot_records: list[dict[str, Any]] = []
        for cap in capture_bundle["std6s"]:
            kind = cap["kind"]
            sr = int(cap["sampleRate"])
            samples = decode_pcm16_b64(cap["pcm16Base64"])
            wav_path = audio_dir / f"m4_{kind}_engine_6s.wav"
            write_wav_mono(wav_path, samples, sr)

            lufs = compute_lufs_itu1770(samples, sr)
            spec = analyze_spectrum(samples, sr, 1.5, 4.8)
            rec = {
                "kind": kind,
                "sampleRate": sr,
                "durationSec": round(len(samples) / sr, 2),
                "wavFile": f"audio/{wav_path.name}",
                "lufs": lufs,
                "dominantFreqHz": spec["dominantFreqHz"],
                "spectralCentroidHz": spec["spectralCentroidHz"],
                "spectralFlatness": spec["spectralFlatness"],
                "bandEnergyPct": spec["bandEnergyPct"],
            }
            std_summary.append(rec)
            std_plot_records.append({**rec, "samples": samples, "spec": spec})

        # Save & analyze 10s blind-listening WAVs
        blind_summary: list[dict[str, Any]] = []
        for cap in capture_bundle["blind10s"]:
            kind = cap["kind"]
            sr = int(cap["sampleRate"])
            samples = decode_pcm16_b64(cap["pcm16Base64"])
            wav_path = audio_dir / f"blind_{kind}_10s.wav"
            write_wav_mono(wav_path, samples, sr)

            lufs = compute_lufs_itu1770(samples, sr)
            spec = analyze_spectrum(samples, sr, 1.2, 8.0)
            blind_summary.append(
                {
                    "kind": kind,
                    "sampleRate": sr,
                    "durationSec": round(len(samples) / sr, 2),
                    "wavFile": f"audio/{wav_path.name}",
                    "fileSizeKb": round(wav_path.stat().st_size / 1024.0, 1),
                    "lufs": lufs,
                    "dominantFreqHz": spec["dominantFreqHz"],
                    "spectralCentroidHz": spec["spectralCentroidHz"],
                    "spectralFlatness": spec["spectralFlatness"],
                    "bandEnergyPct": spec["bandEnergyPct"],
                }
            )

        plot_m0_vs_m4_comparison(m0_audio_dir, std_plot_records, audio_dir / "m0_vs_m4_fft_comparison.png")
        plot_spectral_profile(std_plot_records, audio_dir / "m4_5vehicles_spectral_profile.png")

        report = {
            "capturedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
            "targetUrl": url,
            "audioInit": diag_init,
            "fps": fps_report,
            "standard6sComparison": std_summary,
            "blindTest10s": blind_summary,
            "subsystems": capture_bundle["subsystems"],
            "consoleErrors": console_errors,
            "pageErrors": page_errors,
            "failedRequests": failed_requests,
        }
        (out_dir / "audio_verify_report.json").write_text(
            json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8"
        )

        browser.close()

    # Print crisp terminal summary
    print("\n=== M4 6s Standardized Vehicle Audio Summary (Comfort Driving Mix: -22 ~ -26 LUFS, 0 clipping) ===")
    for r in std_summary:
        b = r["bandEnergyPct"]
        print(
            f"  {r['kind']:12s} | LUFS={r['lufs']['integratedLufs']:6.2f} | Peak={r['lufs']['peakDbfs']:6.2f} dBFS | "
            f"Clip={r['lufs']['clippedSamples']:2d} | Dom={r['dominantFreqHz']:6.1f} Hz | "
            f"Centroid={r['spectralCentroidHz']:6.1f} Hz | Flat={r['spectralFlatness']:.5f} | "
            f"L/M/H={b['low_20_180Hz']:4.1f}%/{b['mid_180_1000Hz']:4.1f}%/{b['high_1k_8kHz']:4.1f}%"
        )
    print("\n=== M4 10s Blind-Listening Showcase Summary ===")
    for r in blind_summary:
        print(
            f"  {r['kind']:12s} | {r['durationSec']}s ({r['fileSizeKb']} KB) | LUFS={r['lufs']['integratedLufs']:6.2f} | "
            f"Peak={r['lufs']['peakDbfs']:6.2f} dBFS | Clip={r['lufs']['clippedSamples']}"
        )
    print(f"\nErrors: console={len(console_errors)}, page={len(page_errors)}, asset404={len(failed_requests)}")


def main() -> None:
    parser = argparse.ArgumentParser(description="M4 Audio Soundscape Verification Runner")
    parser.add_argument("--url", default="http://127.0.0.1:5204/?skipOnboarding=1")
    parser.add_argument("--out", default="docs/verify-m4")
    parser.add_argument("--m0-audio", default="../../docs/baseline-v0.6/audio")
    args = parser.parse_args()
    run_verification(args.url, Path(args.out), Path(args.m0_audio))


if __name__ == "__main__":
    main()
