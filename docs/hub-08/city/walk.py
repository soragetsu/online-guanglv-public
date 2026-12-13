from pathlib import Path
import json
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
import sys
film='--film' in sys.argv
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 t=b.new_page(viewport={'width':1920,'height':1080},record_video_dir=str(out) if film else None,record_video_size={'width':1280,'height':720} if film else None)
 t.on('pageerror',lambda e:print(e))
 t.on('console',lambda m:print(m.text[:500]) if m.type=='error' else None)
 t.goto('http://127.0.0.1:5348/?skipOnboarding=1',wait_until='domcontentloaded')
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
 t.evaluate("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:15,weatherMode:'manual',weather:'light-rain'})}")
 t.wait_for_timeout(10500)
 import math
 t.evaluate("""()=>{window.steps=[];let last=0;function frame(ts){if(last)steps.push([ts,ts-last,...e.getActiveFocusPosition()]);last=ts;requestAnimationFrame(frame)}requestAnimationFrame(frame)}""")
 def pos():return t.evaluate("()=>e.getActiveFocusPosition()")
 def face(a):
  t.evaluate("a=>e.input.alignCameraTo(a)",a)
  t.wait_for_timeout(350)
 def shot(k):t.screenshot(path=out/(k+'.jpg'),quality=88)
 def go(a,expr):
  face(a)
  t.keyboard.down('w')
  try:t.wait_for_function('()=>{let [x,y,z]=e.getActiveFocusPosition();return '+expr+'}',timeout=65000)
  finally:
   t.keyboard.up('w')
   t.wait_for_timeout(180)
   print(pos(),flush=True)
 t.evaluate('()=>e.teleportOnFoot([141.9,.22,8.5],-Math.PI/2)')
 t.wait_for_timeout(1200)
 print(pos())
 print(t.evaluate("()=>window.__guanglvM5.getStoreSnapshot().telemetry.nearbyInteractable"))
 t.evaluate("()=>steps.length=0")
 go(-math.pi/2,'x>=143.85')
 go(math.pi,'z>=50.2')
 t.keyboard.down('Shift')
 go(math.pi/2,'x<=-144.2')
 t.keyboard.up('Shift')
 go(0,'z<=34.3')
 go(math.pi/2,'x<=-156')
 steps=t.evaluate("()=>steps")
 key='walk' if film else 'performance'
 (out/(key+'.json')).write_text(json.dumps(steps))
 times=sorted([v[1] for v in steps],reverse=True)
 slow=times[:max(1,len(times)//100)]
 print(len(times),sum(times)/1000,1000*len(times)/sum(times),1000*len(slow)/sum(slow),times[0])
 t.close()
 if film:Path(t.video.path()).replace(out/'walk.webm')
 b.close()

