#!/usr/bin/env python3
"""
《网上广旅》移动端全屏 + 极简 HUD + 大厂手游操作手感自动化实测脚本
覆盖：
1. PWA manifest.webmanifest (200) & viewport/safe-area/100dvh 检查
2. iPhone 竖屏 (390x844) 步行 HUD 零溢出 + 侧滑抽屉 + 模拟摇杆三档速度实测 (30% 慢走 < 70% 跑 < 98% 自动疾跑)
3. iPhone 横屏 (844x390) 步行 + 驾驶踏板模式 (左分体方向键 + 右油门/刹倒/漂移/氮气 + 顶部极简竞速条) + 多指驾驶实测 + 拍照飞行模式
4. Android 横屏 (915x412) FPS 实测与 0 溢出
5. PC 1080p (1920x1080) 零回退验证
"""

from __future__ import annotations

import json
import time
import urllib.request
from pathlib import Path
from typing import Any

from playwright.sync_api import Page, sync_playwright

WORKTREE_ROOT = Path(r"D:\dh\网上广旅\.worktrees\wt-mobile-ux")
OUT_DIR = WORKTREE_ROOT / "docs" / "verify-mobile"
SHOT_DIR = OUT_DIR / "screenshots"
BASE_URL = "http://127.0.0.1:5208/?skipOnboarding=1"


def wait_engine_ready(page: Page, timeout_s: float = 25.0) -> None:
    page.wait_for_function(
        "() => Boolean(window.__guanglvEngine && window.__guanglvM5 && window.__guanglvM5.getStoreSnapshot().isReady)",
        timeout=int(timeout_s * 1000),
    )
    page.wait_for_timeout(900)


def check_layout_health(page: Page) -> dict[str, Any]:
    return page.evaluate(
        """() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const horizontalOverflow = document.documentElement.scrollWidth > vw + 1;
        const buttons = Array.from(document.querySelectorAll('button')).filter(b => {
            const st = getComputedStyle(b);
            if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
            const r = b.getBoundingClientRect();
            return r.width > 4 && r.height > 4;
        });
        const clippedButtons = [];
        for (const b of buttons) {
            const r = b.getBoundingClientRect();
            // Allow elements inside horizontally scrollable strip
            let inScroll = false;
            let cur = b.parentElement;
            while (cur) {
                const ovx = getComputedStyle(cur).overflowX;
                if (ovx === 'auto' || ovx === 'scroll') { inScroll = true; break; }
                cur = cur.parentElement;
            }
            if (!inScroll && (r.right > vw + 2 || r.left < -2 || r.bottom > vh + 2 || r.top < -2)) {
                clippedButtons.push({
                    text: (b.innerText || b.getAttribute('aria-label') || '').trim().slice(0, 24),
                    rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }
                });
            }
        }
        return {
            vw,
            vh,
            horizontalOverflow,
            visibleButtonCount: buttons.length,
            clippedButtons,
        };
    }"""
    )


def sample_fps(page: Page, frames: int = 90) -> dict[str, Any]:
    return page.evaluate(
        f"""() => new Promise((resolve) => {{
            const times = [];
            let last = performance.now();
            function tick(now) {{
                const dt = now - last;
                last = now;
                if (dt > 0 && dt < 500) times.push(dt);
                if (times.length >= {frames}) {{
                    const avgDt = times.reduce((a, b) => a + b, 0) / times.length;
                    const sorted = [...times].sort((a, b) => b - a);
                    const low1Dt = sorted[Math.max(0, Math.floor(times.length * 0.01))];
                    resolve({{
                        avgFps: Number((1000 / avgDt).toFixed(1)),
                        low1Fps: Number((1000 / low1Dt).toFixed(1)),
                    }});
                }} else {{
                    requestAnimationFrame(tick);
                }}
            }}
            requestAnimationFrame(tick);
        }})"""
    )


def main() -> None:
    SHOT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Verify PWA manifest
    manifest_req = urllib.request.urlopen("http://127.0.0.1:5208/manifest.webmanifest", timeout=5)
    manifest_data = json.loads(manifest_req.read().decode("utf-8"))
    manifest_ok = manifest_req.status == 200 and manifest_data.get("display") == "fullscreen"

    report: dict[str, Any] = {
        "manifestOk": manifest_ok,
        "manifestDisplay": manifest_data.get("display"),
        "manifestOrientation": manifest_data.get("orientation"),
        "cases": {},
    }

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

        # ------------------------------------------------------------------
        # CASE 1: iPhone 14 Pro Portrait (390x844, Touch)
        # ------------------------------------------------------------------
        ctx_p = browser.new_context(
            viewport={"width": 390, "height": 844},
            device_scale_factor=2,
            is_mobile=True,
            has_touch=True,
        )
        page_p = ctx_p.new_page()
        p_errors: list[str] = []
        p_console_errors: list[str] = []
        page_p.on("pageerror", lambda e: p_errors.append(str(e)))
        page_p.on("console", lambda m: p_console_errors.append(m.text) if m.type == "error" else None)

        page_p.goto(BASE_URL, wait_until="domcontentloaded")
        wait_engine_ready(page_p)

        portrait_health = check_layout_health(page_p)
        page_p.screenshot(path=str(SHOT_DIR / "01_mobile_portrait_onfoot.png"))

        # Test analog speed tiers via engine setTouchStick (30% slow walk vs 70% jog vs 98% rim auto-sprint)
        analog_speeds: dict[str, float] = {}
        for label, mag in [("walk_30", 0.30), ("jog_70", 0.70), ("auto_sprint_98", 0.98)]:
            page_p.evaluate(f"() => window.__guanglvEngine.setTouchStick(0, {mag})")
            page_p.wait_for_timeout(650)
            spd = page_p.evaluate("() => window.__guanglvM5.getStoreSnapshot().telemetry.speedKmh")
            analog_speeds[label] = float(spd)
            page_p.evaluate("() => window.__guanglvEngine.setTouchStick(0, 0)")
            page_p.wait_for_timeout(350)

        # Open Mobile Slide-Over Utility Drawer
        page_p.locator('button[aria-label="展开工具菜单"]').click()
        page_p.wait_for_timeout(300)
        drawer_health = check_layout_health(page_p)
        page_p.screenshot(path=str(SHOT_DIR / "02_mobile_drawer.png"))
        page_p.locator('button[aria-label="关闭菜单"]').click()
        page_p.wait_for_timeout(200)

        report["cases"]["iphone_portrait_390x844"] = {
            "layout": portrait_health,
            "drawerLayout": drawer_health,
            "analogSpeedKmh": analog_speeds,
            "analogMonotonic": (
                analog_speeds["walk_30"] > 2.0
                and analog_speeds["jog_70"] > analog_speeds["walk_30"] + 3.0
                and analog_speeds["auto_sprint_98"] > analog_speeds["jog_70"] + 8.0
            ),
            "pageErrors": p_errors,
            "consoleErrors": p_console_errors,
        }
        ctx_p.close()

        # ------------------------------------------------------------------
        # CASE 2: iPhone 14 Pro Landscape (844x390, Touch) - Primary AAA Mobile Experience
        # ------------------------------------------------------------------
        ctx_l = browser.new_context(
            viewport={"width": 844, "height": 390},
            device_scale_factor=2,
            is_mobile=True,
            has_touch=True,
        )
        page_l = ctx_l.new_page()
        l_errors: list[str] = []
        l_console_errors: list[str] = []
        page_l.on("pageerror", lambda e: l_errors.append(str(e)))
        page_l.on("console", lambda m: l_console_errors.append(m.text) if m.type == "error" else None)

        page_l.goto(BASE_URL, wait_until="domcontentloaded")
        wait_engine_ready(page_l)

        landscape_onfoot_health = check_layout_health(page_l)
        page_l.screenshot(path=str(SHOT_DIR / "03_mobile_landscape_onfoot.png"))

        # Board nearby vehicle (convertible sports car) & verify Driving Pedals Mode HUD
        boarded = page_l.evaluate(
            """() => {
            const eng = window.__guanglvEngine;
            const vehs = eng.getWorldVehicles ? eng.getWorldVehicles() : [];
            // Move player right next to the first convertible or any parked vehicle
            const snap = window.__guanglvM5.getStoreSnapshot();
            eng.teleportOnFoot([16, 0.2, 42], 0);
            return true;
        }"""
        )
        page_l.wait_for_timeout(450)

        # Find exact vehicle via telemetry or engine private list fallback
        entered_driving = page_l.evaluate(
            """() => {
            const eng = window.__guanglvEngine;
            if (eng.toggleVehicleInteract()) return true;
            // Fallback: scan parked worldVehicles from engine instance
            const list = eng.worldVehicles || [];
            const target = list.find(v => v.kind === 'convertible') || list[0];
            if (target) {
                const pos = target.getPosition();
                eng.teleportOnFoot([pos[0] + 2.2, pos[1], pos[2]], 0);
                return false;
            }
            return false;
        }"""
        )
        if not entered_driving:
            page_l.wait_for_timeout(350)
            page_l.evaluate("() => window.__guanglvEngine.toggleVehicleInteract()")
            page_l.wait_for_timeout(400)

        # Verify driving mode + accelerate straight down open road using dedicated mobile pedal channel
        driving_health = check_layout_health(page_l)
        page_l.evaluate(
            """() => {
            const eng = window.__guanglvEngine;
            if (eng.activeVehicle) {
                eng.activeVehicle.teleport([0, 0.2, 125], 0, 0);
            }
            eng.setTouchDrivePedals(0, 1, false);
        }"""
        )
        page_l.wait_for_timeout(1500)
        drive_speed_straight = page_l.evaluate(
            "() => window.__guanglvM5.getStoreSnapshot().telemetry.speedKmh"
        )
        # Engage right turn + handbrake drift while on gas!
        page_l.evaluate(
            """() => {
            window.__guanglvEngine.setTouchDrivePedals(0.95, 1, false);
            window.__guanglvEngine.setTouchAction('handbrake', true);
        }"""
        )
        page_l.wait_for_timeout(650)
        drift_snap = page_l.evaluate("() => window.__guanglvM5.getStoreSnapshot().telemetry")
        page_l.screenshot(path=str(SHOT_DIR / "04_mobile_landscape_driving_pedals.png"))

        # Release driving controls cleanly
        page_l.evaluate(
            """() => {
            window.__guanglvEngine.setTouchDrivePedals(0, 0, false);
            window.__guanglvEngine.setTouchAction('handbrake', false);
        }"""
        )
        page_l.wait_for_timeout(300)

        # Open Photo Mode on mobile landscape & test touch fly controls
        page_l.locator('button[aria-label="展开工具菜单"]').click()
        page_l.wait_for_timeout(200)
        page_l.get_by_text("拍明信片").click()
        page_l.wait_for_timeout(450)
        photo_pos_before = page_l.evaluate("() => window.__guanglvEngine.getPhotoCameraStatus().position")
        page_l.evaluate("() => window.__guanglvEngine.setTouchPhotoInput(0.6, 0.8, 0.5)")
        page_l.wait_for_timeout(450)
        page_l.evaluate("() => window.__guanglvEngine.setTouchPhotoInput(0, 0, 0)")
        photo_pos_after = page_l.evaluate("() => window.__guanglvEngine.getPhotoCameraStatus().position")
        photo_health = check_layout_health(page_l)
        page_l.screenshot(path=str(SHOT_DIR / "05_mobile_landscape_photo.png"))

        photo_moved = (
            abs(photo_pos_after[0] - photo_pos_before[0])
            + abs(photo_pos_after[1] - photo_pos_before[1])
            + abs(photo_pos_after[2] - photo_pos_before[2])
        ) > 0.5

        report["cases"]["iphone_landscape_844x390"] = {
            "onFootLayout": landscape_onfoot_health,
            "drivingLayout": driving_health,
            "driveSpeedStraightKmh": drive_speed_straight,
            "drivingModeActive": drift_snap.get("mode") == "driving",
            "driftObservedAngleDeg": drift_snap.get("driftAngleDeg", 0),
            "photoLayout": photo_health,
            "photoTouchFlyMoved": photo_moved,
            "pageErrors": l_errors,
            "consoleErrors": l_console_errors,
        }
        ctx_l.close()

        # ------------------------------------------------------------------
        # CASE 3: Android Landscape (915x412, Touch) + FPS check
        # ------------------------------------------------------------------
        ctx_a = browser.new_context(
            viewport={"width": 915, "height": 412},
            device_scale_factor=2,
            is_mobile=True,
            has_touch=True,
        )
        page_a = ctx_a.new_page()
        a_errors: list[str] = []
        page_a.on("pageerror", lambda e: a_errors.append(str(e)))
        page_a.goto(BASE_URL, wait_until="domcontentloaded")
        wait_engine_ready(page_a)
        android_health = check_layout_health(page_a)
        android_fps = sample_fps(page_a, 45)
        report["cases"]["android_landscape_915x412"] = {
            "layout": android_health,
            "fps": android_fps,
            "pageErrors": a_errors,
        }
        ctx_a.close()

        # ------------------------------------------------------------------
        # CASE 4: Desktop 1080p Regression Check (1920x1080, Non-Touch)
        # ------------------------------------------------------------------
        ctx_d = browser.new_context(
            viewport={"width": 1920, "height": 1080},
            is_mobile=False,
            has_touch=False,
        )
        page_d = ctx_d.new_page()
        d_errors: list[str] = []
        page_d.on("pageerror", lambda e: d_errors.append(str(e)))
        page_d.goto(BASE_URL, wait_until="domcontentloaded")
        wait_engine_ready(page_d)
        desktop_health = check_layout_health(page_d)
        desktop_store = page_d.evaluate(
            """() => {
            const st = window.__guanglvM5.getStoreSnapshot();
            return {
                isCompactViewport: st.mobileUi.isCompactViewport,
                touchControlsVisible: st.touchControlsVisible,
                hasCarNavBar: document.body.innerText.includes('八桂直达'),
            };
        }"""
        )
        page_d.screenshot(path=str(SHOT_DIR / "06_desktop_1080p_regression.png"))
        report["cases"]["desktop_1920x1080"] = {
            "layout": desktop_health,
            "state": desktop_store,
            "pageErrors": d_errors,
        }
        ctx_d.close()

        browser.close()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    report_path = OUT_DIR / "mobile_verify_report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
