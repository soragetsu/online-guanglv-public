"""使用同一个本地游客复游双峡，检查奖励去重、取车和摄影负例。"""
import json, math, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
url = f'http://127.0.0.1:{int(sys.argv[2])}/?world=world-gulongshan&skipOnboarding=1&stop='
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', args=['--ignore-gpu-blocklist','--enable-webgl','--use-gl=angle'])
    page = browser.new_page(viewport={'width':1920,'height':1080})
    errors, grants = [], []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    def reward(response):
        if response.url.endswith('/api/economy/reward'):
            data = response.json()
            grants.append([response.request.post_data_json['stampId'], data['granted'], data['deltaCoins']])
    page.on('response',reward)
    ev, wait = page.evaluate, page.wait_for_timeout
    def go(stop):
        page.goto(url+stop,wait_until='domcontentloaded')
        page.wait_for_function('window.__guanglvM5?.getStoreSnapshot().isReady && window.__guanglvEngine?.currentWorld?.tongling')
        ev('()=>{window.e=__guanglvEngine;window.state=()=>__guanglvM5.getStoreSnapshot()}')
        wait(950)
    def interact():
        wait(650)
        page.keyboard.press('f')
        wait(900)
    for i in range(2):
        go('launch')
        interact()
        assert ev('state().rafting.active')
        # 仅验证终点交互，全程操控由 gl_north.py 单独测量。
        ev("e.sendWorldCommand('rafting-jump-progress',{t:1})")
        page.wait_for_function('state().rafting.finished')
        interact()
        assert not ev('state().rafting.active')
        ev('e.teleportOnFoot([104,-13.7,-159],1.57)')
        interact()
        assert math.dist(ev('e.player.getPosition()'),[-116,0,-34])<1
        ev("window.ferns=0;addEventListener('tongling-fern-found',()=>ferns++);dispatchEvent(new Event('tongling-photo'))")
        assert ev('ferns')==0
        ev('e.teleportOnFoot([-129,.2,-34],1.57)')
        interact(); wait(1400)
        print(grants,flush=True)
        assert len(grants)==2*(i+1)
        assert len([s for s in ev('state().economy.stamps') if s['stampId'] in ('stamp_gulong_passage','stamp_tongling_view')])==2
    assert grants==[[stamp, first, 120 if first else 0] for first in (True,False) for stamp in ('stamp_gulong_passage','stamp_tongling_view')]
    ev('e.teleportOnFoot([-113,.2,-27],0)'); interact()
    assert ev("e.controlMode==='driving' && e.vehicle.kind==='escooter'")
    interact(); parked=ev('e.parkingSpot.position')
    ev('e.teleportOnFoot([109,-13.7,-159],1.57)'); interact()
    returned=ev('e.player.getPosition()')
    assert math.dist(parked,returned)<1,(parked,returned)
    interact(); assert ev("e.controlMode==='driving' && e.vehicle.kind==='escooter'")
    assert not errors,errors
    (out/'loop.json').write_text(json.dumps(dict(grants=grants,parked=parked,returned=returned,errors=errors),indent=2))
