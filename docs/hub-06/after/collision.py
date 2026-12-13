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
 def probe(name, x, z, wall, car=False):
  if car:
   t.evaluate('a=>e.activeVehicle.teleport(...a)',[[x,.1,z],math.pi/2,4])
  else:
   t.evaluate('a=>e.teleportOnFoot(...a)',[[x,.22,z],math.pi/2])
  t.wait_for_timeout(350)
  start=t.evaluate('()=>e.getActiveFocusPosition()')
  t.keyboard.down('w')
  t.wait_for_timeout(1700)
  t.keyboard.up('w')
  end=t.evaluate('()=>e.getActiveFocusPosition()')
  print(name,start,end)
  data[name]=[start,end]
  (out/'collision.json').write_text(json.dumps(data,indent=2))
  assert wall-.12 < end[0] < start[0]-.45
 probe('sill',140.6,24,137.8)
 probe('column',144.8,28,142.52)
 probe('stall',142.6,8,140.1)
 t.evaluate("()=>e.enterVehicle(e.getWorldVehicles().find(v=>v.kind==='convertible'))")
 probe('car-column',147,28,142.52,True)
 b.close()
