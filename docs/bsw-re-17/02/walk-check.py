"""步行按实际镜头朝向和前进键，不改位置或移动速度。专项各段仅起点定位。"""
from measure import folder, open_game, sync_playwright
from pathlib import Path
import json
import sys

src = folder.parents[2]/'worlds/world-baishawan/src'
layout = json.loads((src/'layout.json').read_text(encoding='utf8'))
pier = json.loads((src/'pier.json').read_text(encoding='utf8'))
from geometry import old
centre = old.interpolate(23)
x, y, h = layout['crossing'][0]
opposite = [2*centre.x-x, 2*centre.y-y, h]
routes = {'两岬':layout['walk'],'S23过街':[opposite,*layout['crossing']],
          **{str(info[0]):link for info,link in zip(layout['stops'],layout['links'])},
          '弧桥':[[x,y,h] for (x,y),h in zip(pier['bridge'],pier['bridgeZ'])][::4]+[[-67.24,0,.18]]}
fast = 'fast' in sys.argv
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', args=['--enable-gpu','--ignore-gpu-blocklist'])
    page, _ = open_game(browser)
    results={}
    for name,path in routes.items():
        page.evaluate("""([path,fast])=>{
            const [x,y,h]=path[0];
            engine.teleportOnFoot([x,h+1,-y],0);
            window.walkTrace=[];
            window.waypoint=1;
            window.jumps=0;
            window.done=false;
            if(!window.originalTeleport) {
              window.originalTeleport=engine.player.teleport.bind(engine.player);
              engine.player.teleport=(...args)=>{jumps++;return originalTeleport(...args)};
            }
            let changed=performance.now();
            let previous=0;
            const steer=()=>{
              if(fast) engine.lastFrameTime=performance.now()-33;
              const [px,py,pz]=engine.player.getPosition();
              const [tx,ty]=path[waypoint];
              engine.input.alignCameraTo(Math.atan2(px-tx,pz+ty));
              const time=performance.now();
              if(time-previous>85) {
                walkTrace.push([waypoint,px,py,pz].map(x=>Math.round(x*100)/100));
                previous=time;
              }
              if(Math.hypot(px-tx,pz+ty)<.6){
                waypoint++;
                changed=time;
              }
              if(waypoint===path.length || time-changed> (fast?5900:18500) || jumps) {
                done=true;
                return;
              }
              requestAnimationFrame(steer);
            };
            requestAnimationFrame(steer);
        }""",[path,fast])
        page.wait_for_timeout(320)
        page.keyboard.down('w')
        page.wait_for_function("done",timeout=245000)
        page.keyboard.up('w')
        page.wait_for_timeout(260)
        result=page.evaluate('({waypoint,jumps,walkTrace})')
        result['target']=len(path)
        print(name,result['waypoint'],len(path),result['jumps'],result['walkTrace'][-3:])
        results[name]=result
        (folder/'walk.json').write_text(json.dumps(results, ensure_ascii=False),encoding='utf8')
    browser.close()
    assert all(row['target']==row['waypoint'] and not row['jumps'] for row in results.values())
