"""每轮新开浏览器，再在相同上下文中刷新，以实际移动为结束条件。"""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
url = f'http://127.0.0.1:{int(sys.argv[2])}/?world=world-gulongshan&skipOnboarding=1'
if 'arrival' not in sys.argv[3:]:
    url += '&stop=tongling'
results = []
with sync_playwright() as pw:
    for i in range(3):
        browser = pw.chromium.launch(channel='chrome',args=['--ignore-gpu-blocklist','--enable-webgl','--use-gl=angle'])
        p = browser.new_page(viewport={'width':1920,'height':1080})
        p.add_init_script('''window.tasks=[];new PerformanceObserver(l=>l.getEntries().forEach(t=>tasks.push([t.startTime,t.duration]))).observe({type:'longtask',buffered:true})''')
        for warm in (False,True):
            p.goto(url,wait_until='domcontentloaded')
            p.wait_for_function('window.__guanglvM5?.getStoreSnapshot().isReady && window.__guanglvEngine?.currentWorld?.tongling')
            ready=p.evaluate('()=>{window.e=__guanglvEngine;window.startPos=[...e.player.getPosition()];return performance.now()}')
            p.keyboard.down('w')
            p.wait_for_function('Math.hypot(e.player.getPosition()[0]-startPos[0], e.player.getPosition()[2]-startPos[2])>.05',timeout=5000)
            elapsed=p.evaluate('performance.now()')
            p.keyboard.up('w')
            row=dict(round=i+1,warm=warm,readyMs=ready,moveMs=elapsed,tasks=p.evaluate('tasks'))
            results.append(row)
            print(row,flush=True)
            (out/'startup.json').write_text(json.dumps(results,indent=2))
        browser.close()
