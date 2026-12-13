from pathlib import Path
import json,math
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
 data={}
 def record(k,v):
  print(k,v)
  data[k]=v
  (out/'routes.json').write_text(json.dumps(data,indent=2,ensure_ascii=False),encoding='utf8')
 def shot(k):t.screenshot(path=out/(k+'.jpg'),quality=90)
 record('space',t.evaluate('()=>window.__guanglvSpatialAudit.violations'))
 def move(k,condition,ms=12000):
  t.keyboard.down('w')
  try:t.wait_for_function('()=>{let [x,y,z]=e.getActiveFocusPosition();return '+condition+'}',timeout=ms)
  finally:t.keyboard.up('w')
  record(k,t.evaluate('()=>e.getActiveFocusPosition()'))
 t.evaluate("()=>e.enterVehicle(e.getWorldVehicles().find(v=>v.kind==='bus'))")
 t.evaluate("()=>e.activeVehicle.teleport([152,.1,40],0,10)")
 move('bus','z < -112',20000)
 shot('bus')
 t.evaluate("()=>e.exitCurrentVehicle()")
 for k,z in [('pierNorth',34),('pierSouth',102)]:
  t.evaluate('z=>e.teleportOnFoot([-145,.18,z],Math.PI/2)',z)
  t.wait_for_timeout(250)
  move(k,'x<-154',6000)
  shot(k)
 record('returnSpace',t.evaluate('()=>window.__guanglvSpatialAudit.violations'))
 b.close()
