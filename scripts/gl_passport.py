"""通过本地测试账号拍摄双峡、下载明信片、读码并模拟核销。"""
import os
import sys
from pathlib import Path

import cv2
import numpy as np
from playwright.sync_api import sync_playwright

folder = Path(sys.argv[1])
folder.mkdir(parents=True, exist_ok=True)
port = int(os.getenv("GL_PORT", "5299"))
base = f"http://127.0.0.1:{port}"
errors = []


def observe(page):
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda m: errors.append((m.text,m.location)) if m.type == "error" else None)
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)


def capture(page, position):
    page.evaluate("pos=>e.teleportOnFoot(pos,0.6)", position)
    page.wait_for_timeout(750)
    page.keyboard.press("p")
    page.wait_for_function("h().photoMode")
    page.wait_for_timeout(500)
    with page.expect_download():
        page.keyboard.press("Enter")
    page.wait_for_timeout(350)
    page.keyboard.press("p")
    page.wait_for_function("!h().photoMode")


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", headless=True, args=[
        "--ignore-gpu-blocklist", "--enable-webgl", "--use-gl=angle"
    ])
    page = browser.new_page(viewport=dict(width=1280, height=800), accept_downloads=True)
    observe(page)
    page.goto(base + "/?world=world-gulongshan&skipOnboarding=1&stop=launch", wait_until="domcontentloaded")
    page.wait_for_function("window.__guanglvM5?.getStoreSnapshot().isReady")
    page.evaluate("window.e=__guanglvEngine;window.h=__guanglvM5.getStoreSnapshot")
    capture(page, [20, -5.4, 12])
    page.keyboard.press("f")
    page.wait_for_function("h().rafting.active")
    # 仅本脚本跳至终点验证入账，连续全程使用 gl_check.py 的 record 模式。
    page.evaluate("e.sendWorldCommand('rafting-jump-progress',{t:0.99999})")
    page.wait_for_function("h().economy.stamps.some(s=>s.stampId==='stamp_gulong_passage')")
    page.evaluate("e.sendWorldCommand('rafting-exit',{landing:'finish'})")
    capture(page, [-184, -11.2, -108])
    page.wait_for_function("h().economy.stamps.some(s=>s.stampId==='stamp_tongling_view')")
    print(page.evaluate("h().economy.stamps"))
    granted = page.evaluate("""async()=> (await __guanglvBridge.claimReward({
        worldId:'world-gulongshan',reason:'重复',deltaCoins:120,
        actionKey:'retry',stampId:'stamp_tongling_view'
    })).granted""")
    assert granted is False
    print("重复领取已拦截")
    page.evaluate("e.setModalOpen(true);h().setWalletOpen(true)")
    save = page.get_by_text("保存双峡纪念明信片").first
    save.wait_for()
    page.wait_for_timeout(500)
    page.screenshot(path=folder / "双峡相册.jpg")
    with page.expect_download() as download:
        save.click()
    download.value.save_as(folder / "双峡实拍.jpg")
    page.get_by_text("一键游广西 · 模拟体验券").first.click()
    page.get_by_text("立即兑换模拟电子券").nth(1).click()
    qr = page.locator('svg[aria-label^="核销二维码"]').first
    qr.wait_for()
    page.wait_for_timeout(500)
    page.screenshot(path=folder / "双峡券.jpg")
    pixels = cv2.imdecode(np.frombuffer(qr.screenshot(), np.uint8), 1)
    link = cv2.QRCodeDetector().detectAndDecode(pixels)[0]
    assert link.startswith(base + "/redeem/")
    h5 = browser.new_page(viewport=dict(width=390, height=844))
    observe(h5)
    h5.goto(link)
    h5.locator("#btn").click()
    h5.get_by_text("核销成功", exact=False).first.wait_for()
    h5.screenshot(path=folder / "核销页.png")
    h5.reload()
    h5.get_by_text("已核销", exact=False).first.wait_for()
    h5.goto(base + "/admin")
    h5.get_by_text("完成模拟核销", exact=False).first.wait_for()
    h5.screenshot(path=folder / "看板.png", full_page=True)
    print(h5.locator("body").inner_text())
    assert not errors, errors
    browser.close()
