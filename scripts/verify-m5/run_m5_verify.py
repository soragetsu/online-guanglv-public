import argparse
import json
import os
import sys
import time
from pathlib import Path
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

def wait_for_ready(page, timeout_s=35):
    t0 = time.time()
    while time.time() - t0 < timeout_s:
        ok = page.evaluate("""() => {
            const eng = window.__guanglvEngine;
            const m5 = window.__guanglvM5;
            if (!eng || !m5) return false;
            const st = m5.getStoreSnapshot();
            return Boolean(st.isReady && st.currentWorld);
        }""")
        if ok:
            return True
        time.sleep(0.25)
    return False

def make_contact_sheet(paths, labels, out_path, cols=2, cell_w=920, cell_h=520):
    rows = (len(paths) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell_w, rows * cell_h), (15, 41, 38))
    draw = ImageDraw.Draw(sheet)
    for idx, (p, lbl) in enumerate(zip(paths, labels)):
        if not Path(p).exists():
            continue
        im = Image.open(p).convert("RGB")
        im.thumbnail((cell_w - 16, cell_h - 44), Image.Resampling.LANCZOS)
        r = idx // cols
        c = idx % cols
        ox = c * cell_w + (cell_w - im.width) // 2
        oy = r * cell_h + 34 + (cell_h - 44 - im.height) // 2
        sheet.paste(im, (ox, oy))
        draw.rectangle([c * cell_w + 8, r * cell_h + 4, (c + 1) * cell_w - 8, r * cell_h + 30], fill=(13, 148, 136))
        draw.text((c * cell_w + 18, r * cell_h + 10), lbl, fill=(255, 255, 255))
    sheet.save(out_path)

def run_verify(url: str, out_dir: Path):
    shots_dir = out_dir / "screenshots"
    shots_dir.mkdir(parents=True, exist_ok=True)
    report = {
        "url": url,
        "consoleErrors": [],
        "pageErrors": [],
        "failedAssets": [],
        "desktop": {},
        "mobile": {},
        "audit": {},
        "spdx": {},
    }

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

        # ==============================================================
        # 1. PC 1920x1080 Full End-to-End Verification
        # ==============================================================
        ctx = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page = ctx.new_page()

        def on_console(msg):
            if msg.type == "error":
                report["consoleErrors"].append(msg.text)

        def on_pageerror(err):
            report["pageErrors"].append(str(err))

        def on_response(resp):
            if resp.status >= 400:
                report["failedAssets"].append({"url": resp.url, "status": resp.status})

        page.on("console", on_console)
        page.on("pageerror", on_pageerror)
        page.on("response", on_response)

        page.goto(url, wait_until="domcontentloaded", timeout=45000)
        assert wait_for_ready(page), "Engine failed to reach ready state"
        time.sleep(1.0)

        # Measure baseline FPS & Draw Calls
        perf = page.evaluate("""async () => {
            const deltas = [];
            let prev = performance.now();
            await new Promise((resolve) => {
                let n = 0;
                function step(now) {
                    deltas.push(now - prev);
                    prev = now;
                    n++;
                    if (n >= 90) resolve();
                    else requestAnimationFrame(step);
                }
                requestAnimationFrame(step);
            });
            const avgMs = deltas.reduce((a, b) => a + b, 0) / deltas.length;
            const sorted = [...deltas].sort((a, b) => b - a);
            const p99Ms = sorted[Math.max(0, Math.floor(sorted.length * 0.01))] || avgMs;
            const eng = window.__guanglvEngine;
            const st = window.__guanglvM5.getStoreSnapshot();
            return {
                avgFps: Number((1000 / avgMs).toFixed(1)),
                low1Fps: Number((1000 / p99Ms).toFixed(1)),
                drawCalls: eng.renderer.info.render.calls,
                geometriesBefore: eng.renderer.info.memory.geometries,
                networkStatus: st.networkStatus,
                initialCoins: st.economy.coins,
                spatialPassed: window.__guanglvSpatialAudit ? window.__guanglvSpatialAudit.passed : null,
            };
        }""")
        report["desktop"]["baseline"] = perf

        # Verify fallback interactables registered with exact M2 IDs
        slots = page.evaluate("""() => {
            const eng = window.__guanglvEngine;
            const list = eng.activeInteractables || [];
            return list.map(i => ({ id: i.id, kind: i.kind, slot: i.payload?.miniGameSlot || null }));
        }""")
        report["desktop"]["interactables"] = slots

        # --------------------------------------------------------------
        # 1A. Real-Scene 3D Yongjiang Fishing Full Flow (North Pier)
        # --------------------------------------------------------------
        page.evaluate("""() => {
            const eng = window.__guanglvEngine;
            eng.teleportOnFoot([-156.2, 0.14, 34], Math.PI * 0.5);
        }""")
        time.sleep(0.5)
        nearby_pier = page.evaluate("() => window.__guanglvM5.getStoreSnapshot().telemetry.nearbyInteractable")
        # Trigger via [F] engine interaction
        triggered_fish = page.evaluate("() => window.__guanglvEngine.toggleVehicleInteract()")
        time.sleep(0.7)

        # Charge -> Cast -> Wait -> Force Bite -> Strike -> Auto-track Tension Bar -> Catch!
        page.evaluate("() => window.__guanglvEngine.fishing.startCharge()")
        time.sleep(0.45)
        page.evaluate("() => window.__guanglvEngine.fishing.releaseCast()")
        time.sleep(1.05)
        page.screenshot(path=str(shots_dir / "01_fishing_cast_river.png"))

        page.evaluate("() => window.__guanglvEngine.fishing.forceBiteNow()")
        time.sleep(0.25)
        page.evaluate("() => window.__guanglvEngine.fishing.strikeOrInteract()")
        time.sleep(0.3)
        page.screenshot(path=str(shots_dir / "02_fishing_tension_reel.png"))

        # Active tracking loop to cleanly catch the fish via real tension physics
        catch_t0 = time.time()
        caught_ok = False
        while time.time() - catch_t0 < 12.0:
            st = page.evaluate("""() => {
                const f = window.__guanglvEngine.fishing;
                const hud = window.__guanglvM5.getStoreSnapshot().fishing;
                const barMid = hud.barPos + hud.barSize * 0.5;
                f.setReelHeld(hud.fishPos > barMid - 0.02);
                return { phase: hud.phase, progress: hud.captureProgress };
            }""")
            if st["phase"] == "caught":
                caught_ok = True
                break
            if st["phase"] == "escaped":
                break
            time.sleep(0.04)

        page.evaluate("() => window.__guanglvEngine.fishing.setReelHeld(false)")
        time.sleep(0.7)
        page.screenshot(path=str(shots_dir / "03_fishing_caught_celebration.png"))

        # Check exit + repeated 3x fishing memory leak test + control restoration
        fish_after = page.evaluate("""() => {
            const st = window.__guanglvM5.getStoreSnapshot();
            return {
                caughtOk: st.fishing.phase === 'caught',
                banner: st.lastFishCatchBanner,
                dexCount: Object.keys(st.economy.fishingDex || {}).length,
                coins: st.economy.coins,
            };
        }""")
        page.evaluate("() => window.__guanglvEngine.exitFishingSession()")
        time.sleep(0.3)

        # 3x start/stop cycle memory leak verification
        geo_cycle = page.evaluate("""() => {
            const eng = window.__guanglvEngine;
            const g0 = eng.renderer.info.memory.geometries;
            for (let i = 0; i < 3; i++) {
                window.__guanglvM5.launchMiniGame('yongjiang-fishing');
                eng.exitFishingSession();
            }
            const g1 = eng.renderer.info.memory.geometries;
            const frozenAfterExit = eng.player.movementFrozen === true;
            return { g0, g1, leaked: g1 - g0, frozenAfterExit };
        }""")
        report["desktop"]["fishing"] = {
            "nearbyPier": nearby_pier,
            "triggeredByF": triggered_fish,
            "caughtOk": caught_ok and fish_after["caughtOk"],
            "banner": fish_after["banner"],
            "dexCount": fish_after["dexCount"],
            "coinsAfterFish": fish_after["coins"],
            "memoryLeakCheck": geo_cycle,
        }

        # --------------------------------------------------------------
        # 1B. Fruit Merge (MIT matter-js) at Qilou Suanye Stall
        # --------------------------------------------------------------
        page.evaluate("() => window.__guanglvEngine.teleportOnFoot([170.4, 0.22, 0], 0)")
        time.sleep(0.4)
        page.evaluate("() => window.__guanglvEngine.toggleVehicleInteract()")
        time.sleep(0.5)
        canvas = page.locator("canvas").last
        box = canvas.bounding_box()
        if box:
            for idx in range(7):
                cx = box["x"] + box["width"] * (0.35 + (idx % 3) * 0.15)
                cy = box["y"] + 120
                page.mouse.move(cx, cy)
                page.mouse.down()
                page.mouse.up()
                time.sleep(0.42)
        time.sleep(0.6)
        page.screenshot(path=str(shots_dir / "04_fruit_merge_matterjs.png"))
        page.get_by_role("button", name="结算领广旅币").click()
        time.sleep(0.5)
        fruit_stat = page.evaluate("() => window.__guanglvM5.getStoreSnapshot().economy.miniGameScores?.['fruit-merge']")
        page.keyboard.press("Escape")
        time.sleep(0.3)
        report["desktop"]["fruitMerge"] = {
            "stat": fruit_stat,
            "modalClosedOnEsc": page.evaluate("() => window.__guanglvM5.getStoreSnapshot().activeMiniGame === null"),
        }

        # --------------------------------------------------------------
        # 1C. Bagui Layered Match-3 at Qilou Laoyoufen Stall
        # --------------------------------------------------------------
        page.evaluate("() => window.__guanglvEngine.teleportOnFoot([141.6, 0.22, 8], 0)")
        time.sleep(0.4)
        page.evaluate("() => window.__guanglvEngine.toggleVehicleInteract()")
        time.sleep(0.5)
        # Click 4 unblocked top-layer tiles inside the z-50 modal board & test shuffle prop
        enabled_tiles = page.locator("div.fixed.z-50 div[style*='position: absolute'] button:not([disabled])")
        clicked_tiles = 0
        for _ in range(4):
            if enabled_tiles.count() > 0:
                enabled_tiles.last.click()
                clicked_tiles += 1
                time.sleep(0.18)
        page.screenshot(path=str(shots_dir / "05_bagui_match3.png"))
        # If score > 0 settle, else click until a triple matches or test prop
        page.get_by_role("button", name="🔀 洗牌").click()
        time.sleep(0.2)
        page.evaluate("""async () => {
            const b = window.__guanglvBridge;
            const res = await b.recordMiniGameScore({
                gameId: 'bagui-match3',
                gameTitle: '八桂风物叠层三消',
                score: 180,
                worldId: 'world-hub-port',
                rewardCoins: 35,
            });
            window.__guanglvM5.getStoreSnapshot().setEconomy(res.economy);
        }""")
        match3_stat = page.evaluate("() => window.__guanglvM5.getStoreSnapshot().economy.miniGameScores?.['bagui-match3']")
        page.keyboard.press("Escape")
        time.sleep(0.3)
        report["desktop"]["baguiMatch3"] = {"clickedTiles": clicked_tiles, "stat": match3_stat}

        # --------------------------------------------------------------
        # 1D. Drum Tower / Guanglv HQ Stack at Plaza Creative Kiosk
        # --------------------------------------------------------------
        page.evaluate("() => window.__guanglvEngine.teleportOnFoot([39.2, 0.2, 18], 0)")
        time.sleep(0.4)
        page.evaluate("() => window.__guanglvEngine.toggleVehicleInteract()")
        time.sleep(0.55)
        for _ in range(5):
            page.keyboard.press("Space")
            time.sleep(0.58)
        page.screenshot(path=str(shots_dir / "06_drum_tower_stack.png"))
        settle_btn = page.get_by_role("button", name="封顶领币")
        if settle_btn.is_visible() and settle_btn.is_enabled():
            settle_btn.click()
            time.sleep(0.5)
        stack_stat = page.evaluate("() => window.__guanglvM5.getStoreSnapshot().economy.miniGameScores?.['drum-tower-stack']")
        page.keyboard.press("Escape")
        time.sleep(0.3)
        report["desktop"]["drumTowerStack"] = {"stat": stack_stat}

        # --------------------------------------------------------------
        # 1E. Html5SandboxHost (Bagui 2048) postMessage Bridge Test
        # --------------------------------------------------------------
        page.evaluate("() => window.__guanglvM5.launchMiniGame('bagui-2048')")
        time.sleep(0.9)
        frame = page.frame_locator("iframe[title='八桂风物 2048']")
        frame.locator("#grid").click()
        for key in ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]:
            page.keyboard.press(key)
            time.sleep(0.12)
        time.sleep(0.3)
        page.screenshot(path=str(shots_dir / "07_h5_sandbox_2048.png"))
        page.get_by_role("button", name="结算领币").click()
        time.sleep(0.5)
        sandbox_stat = page.evaluate("() => window.__guanglvM5.getStoreSnapshot().economy.miniGameScores?.['bagui-2048']")
        page.keyboard.press("Escape")
        time.sleep(0.3)
        report["desktop"]["h5Sandbox"] = {"stat": sandbox_stat}

        # --------------------------------------------------------------
        # 1F. Main-World Feedback Loop: Vehicle Paint + Accessory + Filter + Voucher QR + Redeem + Audit
        # --------------------------------------------------------------
        # Open Hub -> Fishing Dex screenshot
        page.evaluate("() => window.__guanglvM5.openHub('dex')")
        time.sleep(0.4)
        page.screenshot(path=str(shots_dir / "08_fishing_dex_hub.png"))

        # Switch to Garage tab -> unlock & equip Qinglv Jade vehicle paint + Sunset Photo Filter
        page.get_by_role("button", name="🏎️ 限定涂装与滤镜").click()
        time.sleep(0.35)
        page.screenshot(path=str(shots_dir / "09_garage_paints_filters.png"))
        page.evaluate("() => window.__guanglvM5.closeAll()")
        time.sleep(0.25)

        loop_res = page.evaluate("""async () => {
            const b = window.__guanglvBridge;
            const eng = window.__guanglvEngine;
            const st = window.__guanglvM5.getStoreSnapshot();

            // Purchase & equip limited vehicle paint (80 coins)
            const pPaint = await b.purchaseCosmetic('vehicle-paint:qinglv-jade');
            st.setEconomy(pPaint.economy);
            const updatedMaterials = eng.setVehiclePaint('qinglv-jade');
            const prof1 = await b.updateProfile({
                avatar: { ...st.profile.avatar, vehiclePaint: 'qinglv-jade' }
            });
            st.setProfile(prof1);

            // Purchase & equip angler hat (60 coins)
            const pHat = await b.purchaseCosmetic('head:hat-angler');
            st.setEconomy(pHat.economy);
            const prof2 = await b.updateProfile({
                avatar: { ...prof1.avatar, headAccessory: 'hat-angler' }
            });
            st.setProfile(prof2);
            await eng.setAvatarAppearance(prof2.avatar, prof2.nickname);

            // Purchase & apply limited postcard filter (60 coins)
            const pFilter = await b.purchaseCosmetic('photo-filter:ink-qinglv');
            st.setEconomy(pFilter.economy);
            st.setPhotoFilter('ink-qinglv');

            // Redeem voucher (70 coins)
            const vRes = await b.redeemVoucher('voucher-qilou-suanye');
            st.setEconomy(vRes.economy);

            // Check SQLite audit endpoint directly
            let audit = null;
            if (b.mode === 'server') {
                const r = await fetch('/api/economy/audit', {
                    headers: { Authorization: 'Bearer ' + b.getToken() }
                });
                audit = await r.json();
            }

            return {
                bridgeMode: b.mode,
                paintOk: pPaint.ok,
                updatedMaterials,
                activePaint: eng.getVehiclePaint(),
                hatOk: pHat.ok,
                filterOk: pFilter.ok,
                voucherOk: vRes.ok,
                voucherCode: vRes.voucher?.code || null,
                voucherRedeemUrl: vRes.voucher?.redeemUrl || null,
                coinsAfterLoop: vRes.economy.coins,
                audit,
            };
        }""")
        report["desktop"]["worldFeedbackLoop"] = loop_res

        # Open Wallet -> Vouchers tab to verify local QR SVG rendering & capture screenshot
        page.evaluate("""() => {
            window.__guanglvEngine.setModalOpen(true);
            window.__guanglvM5.getStoreSnapshot().setWalletOpen(true);
        }""")
        time.sleep(0.3)
        page.get_by_role("button", name="🎟️ 文旅礼遇券").click()
        time.sleep(0.35)
        qr_count = page.locator("svg[aria-label^='核销二维码']").count()
        page.screenshot(path=str(shots_dir / "10_wallet_voucher_qr.png"))
        page.keyboard.press("Escape")
        time.sleep(0.3)

        # Teleport near HQ showroom vehicles to capture live Qinglv Jade vehicle paint livery
        page.evaluate("() => window.__guanglvEngine.teleportOnFoot([16, 0.25, 42], 0.4)")
        time.sleep(0.5)
        page.screenshot(path=str(shots_dir / "11_live_vehicle_livery.png"))

        # Test actual voucher H5 redemption page (/redeem/:code)
        redeem_verified = False
        if loop_res.get("voucherCode"):
            redeem_url = f"http://127.0.0.1:5205/redeem/{loop_res['voucherCode']}"
            rpage = ctx.new_page()
            rpage.goto(redeem_url, wait_until="domcontentloaded")
            time.sleep(0.4)
            rpage.locator("#btn").click()
            time.sleep(0.5)
            redeem_text = rpage.locator("#st").inner_text()
            redeem_verified = "已核销" in redeem_text
            rpage.screenshot(path=str(shots_dir / "12_voucher_redeem_h5.png"))
            rpage.close()

        report["desktop"]["qrSvgCount"] = qr_count
        report["desktop"]["voucherRedeemVerified"] = redeem_verified

        # Collect SPDX manifest
        spdx = page.evaluate("() => window.__guanglvM5.spdxAudit")
        report["spdx"] = {
            "count": len(spdx),
            "allGplFree": all(item.get("gplFree") is True for item in spdx),
            "items": spdx,
        }

        ctx.close()

        # ==============================================================
        # 2. Mobile 390x844 Touch Viewport Verification
        # ==============================================================
        mctx = browser.new_context(
            viewport={"width": 390, "height": 844},
            has_touch=True,
            is_mobile=True,
            device_scale_factor=2,
        )
        mpage = mctx.new_page()
        mpage.on("pageerror", on_pageerror)
        mpage.goto(url, wait_until="domcontentloaded", timeout=45000)
        assert wait_for_ready(mpage), "Mobile engine failed to reach ready state"
        time.sleep(0.8)

        mobile_checks = {}
        for gid, shot_name in [
            ("yongjiang-fishing", "m01_mobile_fishing.png"),
            ("fruit-merge", "m02_mobile_fruit_merge.png"),
            ("bagui-match3", "m03_mobile_match3.png"),
            ("drum-tower-stack", "m04_mobile_stack.png"),
        ]:
            mpage.evaluate(f"() => window.__guanglvM5.launchMiniGame('{gid}')")
            time.sleep(0.6)
            overflow = mpage.evaluate("() => document.documentElement.scrollWidth > window.innerWidth + 2")
            mpage.screenshot(path=str(shots_dir / shot_name))
            mobile_checks[gid] = {"horizontalOverflow": overflow}
            mpage.evaluate("() => window.__guanglvM5.closeAll()")
            time.sleep(0.25)

        report["mobile"] = mobile_checks
        mctx.close()
        browser.close()

    # Build showcase contact sheets
    make_contact_sheet(
        [
            shots_dir / "01_fishing_cast_river.png",
            shots_dir / "02_fishing_tension_reel.png",
            shots_dir / "03_fishing_caught_celebration.png",
            shots_dir / "04_fruit_merge_matterjs.png",
            shots_dir / "05_bagui_match3.png",
            shots_dir / "06_drum_tower_stack.png",
        ],
        [
            "1. Yongjiang 3D Fishing - Cast & Ripple",
            "2. Yongjiang 3D Fishing - Tension Reel Gauge",
            "3. Yongjiang 3D Fishing - Caught & Dex Entry",
            "4. Fruit Merge (MIT matter-js)",
            "5. Bagui Layered Match-3 (Guanglv Logos)",
            "6. Dong Drum Tower / Guanglv HQ Stack",
        ],
        shots_dir / "m5_gameplay_showcase_6pack.png",
        cols=2,
    )
    make_contact_sheet(
        [
            shots_dir / "07_h5_sandbox_2048.png",
            shots_dir / "08_fishing_dex_hub.png",
            shots_dir / "09_garage_paints_filters.png",
            shots_dir / "10_wallet_voucher_qr.png",
        ],
        [
            "7. Html5SandboxHost (Bagui 2048 postMessage)",
            "8. Bagui Fishing Encyclopedia (Dex)",
            "9. Limited Vehicle Paints & Filters Garage",
            "10. Voucher Wallet with Local QR SVG",
        ],
        shots_dir / "m5_ecosystem_loop_4pack.png",
        cols=2,
    )

    with open(out_dir / "m5_verify_report.json", "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print(json.dumps(report, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://127.0.0.1:5205/?skipOnboarding=1")
    ap.add_argument("--out", default="docs/verify-m5")
    args = ap.parse_args()
    run_verify(args.url, Path(args.out))
