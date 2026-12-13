from pathlib import Path
from playwright.sync_api import sync_playwright
import json
out=Path(__file__).parent
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--ignore-gpu-blocklist'])
 t=b.new_page(viewport={'width':1280,'height':720})
 t.goto('http://127.0.0.1:5349/?skipOnboarding=1&previewWeather=clear',wait_until='domcontentloaded')
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
 t.evaluate("()=>{window.e=__guanglvEngine;e.teleportOnFoot([145,.22,8],Math.PI/2)}")
 t.wait_for_timeout(3600)
 r=t.evaluate("""()=>{
 const c=e.currentWorld.npcCrowd, dt=1/30;
 let now=0, shops=new Set(),states=new Set(),overlap=0;
 function run(seconds,hour,rain){
  for(let i=0;i<seconds*30;i++){
   c.update(dt,now+=dt,[0,0,48],0,hour,rain,[]);
   if(i%3)continue;
   const rows=c.getTelemetry().market;
   const seats=new Set();
   for(const a of rows){
    states.add(a.stage);
    if(a.stage==='用餐'){
     const id=Math.round(a.z);
     shops.add(id);
     if(seats.has(id))overlap++;
     seats.add(id);
    }
   }
  }
  return c.getTelemetry().market;
 }
 run(180,15,0);
 const sheltered=run(35,19,.52).filter(a=>a.stage==='避雨' && (a.x<142||a.x>170));
 const closed=run(25,2,0).filter(a=>a.stage==='休息');
 const reopened=run(90,15,0).filter(a=>a.stage==='营业');
 return {script:document.querySelector('script[type=module]').src,seats:[...shops],states:[...states],overlap,sheltered,closed,reopened}
 }""")
 print(r)
 (out/'cycle.json').write_text(json.dumps(r,indent=2,ensure_ascii=False),'utf8')
 assert len(r['seats'])==3 and r['overlap']==0 and len(r['sheltered'])==4 and len(r['closed'])==len(r['reopened'])==3
 t.goto('http://127.0.0.1:5339/?skipOnboarding=1&previewWeather=storm',wait_until='domcontentloaded')
 t.wait_for_selector('.walk-toggle',timeout=90000)
 assert t.evaluate('()=>!window.__guanglvEngine && !window.__guanglvM5')
 t.locator('.walk-toggle').click()
 t.locator('.walk-sheet button').first.click()
 t.wait_for_timeout(3500)
 t.screenshot(path=out/'player.jpg',quality=92)
 print(t.evaluate("()=>document.querySelector('script[type=module]').src"))
 b.close()
