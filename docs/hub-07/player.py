from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist'])
 t=b.new_page(viewport={'width':1600,'height':900})
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.goto((out/'index.html').as_uri())
 for h in t.locator('#hours button').all():
  h.click()
  for button in t.locator('#places button').all():
   button.click()
   t.evaluate('()=>Promise.all(Array.from(document.images,i=>i.decode()))')
 t.wait_for_function('()=>Array.from(document.querySelectorAll("video")).every(v=>v.duration>1)')
 print('对比图与视频通过',t.evaluate('()=>Array.from(document.querySelectorAll("video"),v=>v.duration)'))
 t.goto('http://127.0.0.1:5307/?skipOnboarding=1',wait_until='domcontentloaded')
 t.locator('.walk-toggle').wait_for(timeout=90000)
 t.wait_for_timeout(2400)
 print(t.evaluate("()=>[document.querySelector('script[type=module]').src,!!window.__guanglvEngine]"))
 t.screenshot(path=out/'player.jpg',quality=90)
 assert not errors,errors
 b.close()
