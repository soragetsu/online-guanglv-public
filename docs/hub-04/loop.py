from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 t=b.new_page(viewport={'width':1920,'height':1080})
 t.on('pageerror',lambda e:print(e))
 t.goto('http://127.0.0.1:5310/?skipOnboarding=1',wait_until='domcontentloaded')
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
 t.evaluate("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:11,weatherMode:'manual',weather:'clear'})}")
 t.wait_for_timeout(2500)
 # 北环复测在同一会话内连续运行三次，区分首次与后续通过。
 east="--east" in sys.argv
 single='--single' in sys.argv
 data={'build':t.evaluate("()=>document.querySelector('script[type=module]').src")}
 def record(k,v):
  print(k,v)
  data[k]=v
  (out/('east.json' if east else 'single.json' if single else 'loop.json')).write_text(json.dumps(data,indent=2,ensure_ascii=False),encoding='utf8')
 def shot(k):t.screenshot(path=out/(k+'.jpg'),quality=90)
 record('space',t.evaluate('()=>window.__guanglvSpatialAudit.violations'))
 t.evaluate("()=>e.enterVehicle(e.getWorldVehicles().find(v=>v.kind==='convertible'))")
 for n in range(1 if single else 3):
  m=t.evaluate('''async duration=>{
   const v=e.activeVehicle,points=[[76,-148],[76,66],[-76,66],[-76,-148]],original=e.input.sample.bind(e.input);
   v.teleport([-45,.1,-148],-Math.PI/2,10);
   let goal=0,dist=0,prev=v.getPosition(),dt=[],track=[],stalls=[],start=0,last=0;
   e.input.sample=()=>{
    let [x,,z]=v.getPosition(),[gx,gz]=points[goal%4];
    if(Math.hypot(gx-x,gz-z)<8){goal++;[gx,gz]=points[goal%4]}
    const target=Math.atan2(x-gx,z-gz),d=target-v.getYaw(),delta=Math.atan2(Math.sin(d),Math.cos(d));
    const speed=v.getForwardSpeed();
    return {...original(),steer:Math.max(-1,Math.min(1,-delta*1.3)),throttle:Math.min(1,Math.max(0,(12-speed)*.45)),brake:speed>13.5};
   };
   while(!start||last-start<duration){
    let now=await new Promise(requestAnimationFrame);
    if(!start)start=now;else {
     dt.push(now-last);
     if(now-last>40)stalls.push({elapsed:now-start,ms:now-last,at:v.getPosition()});
    }
    last=now;
    let pos=v.getPosition();dist+=Math.hypot(pos[0]-prev[0],pos[2]-prev[2]);prev=pos;
    if(dt.length%300===0)track.push(pos.map(Math.round));
   }
   e.input.sample=original;
   dt.sort((a,b)=>b-a);const tail=dt.slice(0,Math.ceil(dt.length*.01));
   return {frames:dt.length,fps:dt.length*1000/(last-start),low:1000*tail.length/tail.reduce((a,b)=>a+b),worst:dt[0],corners:goal,distance:dist,track,stalls}
  }''',17000 if east else 60000)
  record('loop'+str(n+1),m)
  if not east: shot('single' if single else 'ring'+str(n+1))
 b.close()

