import json
from pathlib import Path
from playwright.sync_api import sync_playwright
url='http://127.0.0.1:5722/?world=world-baishawan&skipOnboarding=1&quality=balanced'
with sync_playwright() as runtime:
    browser=runtime.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--no-sandbox'])
    page=browser.new_page(viewport={'width':1920,'height':1080},device_scale_factor=1)
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.route('**/api/auth/bootstrap',lambda route: route.abort())
    page.goto(url,wait_until='domcontentloaded',timeout=60000)
    page.wait_for_function("window.__guanglvEngine?.worldScene && window.__guanglvEngine?.getCurrentWorldMeta()?.id === 'world-baishawan'",timeout=90000)
    page.wait_for_timeout(3000)
    page.screenshot(path='docs/bsw-re-17/02/overview.png')
    state=page.evaluate("""() => { const e=window.__guanglvEngine; return {world:e.getCurrentWorldMeta()?.name, current:e.player.getPosition(), camera:e.camera.position.toArray(), children:e.worldScene.children.map(x=>x.name).filter(x=>x.includes('东滩潮纹')||x.includes('东岬拾音')||x.includes('林脊俯湾')||x.includes('西岬落日')), renderer:e.renderer.info.render, gl:e.renderer.getContext().getParameter(e.renderer.getContext().RENDERER), api:Object.keys(e).filter(x=>/environment|time|weather|quality/i.test(x))}; }""")
    print(json.dumps({'state':state,'errors':errors},ensure_ascii=False,default=str))
    browser.close()

