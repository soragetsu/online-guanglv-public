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
  (out/'bridges.json').write_text(json.dumps(data,indent=2,ensure_ascii=False),encoding='utf8')
 def shot(k):t.screenshot(path=out/(k+'.jpg'),quality=90)
 record('space',t.evaluate('()=>window.__guanglvSpatialAudit.violations'))
 def move(k,condition,ms=12000):
  t.keyboard.down('w')
  try:t.wait_for_function('()=>{let [x,y,z]=e.getActiveFocusPosition();return '+condition+'}',timeout=ms)
  finally:t.keyboard.up('w')
  record(k,t.evaluate('()=>e.getActiveFocusPosition()'))
 for k in ['escooter','bus','convertible']:
  t.evaluate("k=>{if(e.activeVehicle)e.exitCurrentVehicle();e.enterVehicle(e.getWorldVehicles().find(v=>v.kind===k))}",k)
  move(k,'z>60',7500)
  shot('exit-'+k)
  t.evaluate('()=>e.activeVehicle.teleport([215,0,60],0,0)')
 for z in [-148,66,265]:
  for sign in [-1,1]:
   k='bridge'+str(z)+('e' if sign==1 else 'w')
   t.evaluate('a=>e.activeVehicle.teleport(...a)',[[-195-sign*64,0,z+4*sign],-sign*math.pi/2,17])
   move(k,'x>-136' if sign==1 else 'x<-254')
   if sign==1:shot(k)
 t.evaluate('()=>e.activeVehicle.teleport([310,0,70],-Math.PI/2,15)')
 move('gate',"e.controlMode==='tunnel'",8000)
 for world in ['world-gulongshan','world-hub-port']:
  if world=='world-hub-port':t.evaluate("()=>e.travelTo('world-hub-port')")
  t.wait_for_function("world=>e.getCurrentWorldMeta()?.id===world&&!e.transitions.isBusy()",arg=world,timeout=100000)
  record(world,t.evaluate("()=>[e.controlMode,e.getActiveFocusPosition(),e.activeVehicle?.kind]"))
  shot('bridge-'+world)
 t.evaluate("()=>{e.teleportOnFoot([0,.2,50.5],0);e.updateEnvironment({timeMode:'paused',timeHours:11,weatherMode:'manual',weather:'clear'})}")
 move('axis','z<0',12500)
 for name,x,z,yaw,cond in [('toEast',0,50.5,-math.pi/2,'x>142'),('toWest',0,50.5,math.pi/2,'x<-139'),('park',-64,-36,math.pi/2,'x<-133')]:
  t.evaluate('a=>e.teleportOnFoot(...a)',[[x,.2,z],yaw])
  t.wait_for_timeout(300)
  t.keyboard.down('Shift')
  move(name,cond,26000)
  t.keyboard.up('Shift')
  shot('approach-'+name)
 for k,z in [('pierNorth',34),('pierSouth',102)]:
  t.evaluate('z=>e.teleportOnFoot([-145,.18,z],Math.PI/2)',z)
  t.wait_for_timeout(250)
  move(k,'x<-154',6000)
  shot(k)
 record('returnSpace',t.evaluate('()=>window.__guanglvSpatialAudit.violations'))
 b.close()

