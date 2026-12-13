from pathlib import Path
from playwright.sync_api import sync_playwright
import math,subprocess
out=Path(__file__).resolve().parent
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist'])
    t=b.new_page(viewport={'width':1920,'height':1080})
    errors=[]
    t.on('pageerror',lambda error:errors.append(str(error)))
    t.goto('http://127.0.0.1:5337/?skipOnboarding=1',wait_until='domcontentloaded')
    t.wait_for_selector('.bg-compass',timeout=60000)
    t.evaluate("()=>{window.e=window.__guanglvEngine}")
    t.wait_for_function('e.remotePlayers.entries.size===1')
    t.wait_for_timeout(2500)
    def remote():
        return t.evaluate("Array.from(e.remotePlayers.entries.values(),v=>[v.root.position.x,v.root.position.z,v.state.mode,v.root.visible])")
    api=p.request.new_context()
    def health():
        return api.get('http://127.0.0.1:3036/api/health').json()
    print('同城',health()['rooms'],remote())
    start=remote()[0]
    t.screenshot(path=out/'together.jpg',quality=85)
    t.evaluate("()=>{window.steps=[];let last=0;function frame(ts){if(last)steps.push(ts-last);last=ts;requestAnimationFrame(frame)}requestAnimationFrame(frame)}")
    subprocess.run(['node',str(out/'phone.mjs'),'map','0,-42,820','walk','sample'],check=True)
    times=sorted(t.evaluate('steps'),reverse=True)
    slow=times[:max(1,len(times)//100)]
    print('双端电脑秒、均帧、低帧、最长帧',sum(times)/1000,1000*len(times)/sum(times),1000*len(slow)/sum(slow),times[0])
    end=remote()[0]
    print('移动后',end,'位移',math.dist(start[:2],end[:2]))
    assert math.dist(start[:2],end[:2])>2
    t.screenshot(path=out/'moved.jpg',quality=85)
    for world,n in [('world-gulongshan',0),('world-hub-port',1)]:
        t.evaluate("world=>e.travelTo(world)",world)
        t.wait_for_function("world=>e.getCurrentWorldMeta()?.id===world&&!e.transitions.isBusy()",arg=world,timeout=90000)
        t.wait_for_function('n=>e.remotePlayers.entries.size===n',arg=n)
        t.wait_for_timeout(2000)
        print(world,health()['rooms'],remote())
    assert not errors,errors
    b.close()
    import time
    for _ in range(20):
        if health()['onlineTotal']==1: break
        time.sleep(.25)
    print('电脑退出后',health()['rooms'])
    assert health()['onlineTotal']==1
    api.dispose()
