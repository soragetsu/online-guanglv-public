from pathlib import Path
import json,ast,base64
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
src=(out.parents[2]/'scripts/m6-rc/run_m6_verify.py').read_text('utf-8-sig')
cams=ast.literal_eval(next(n.value for n in ast.parse(src).body if isinstance(n,ast.AnnAssign) and n.target.id=='STANDARD_CAMERAS'))
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 t=b.new_page(viewport={'width':1920,'height':1080},**({'record_video_dir':str(out),'record_video_size':{'width':1280,'height':720}} if out.name=='after' else {}))
 t.on('pageerror',lambda e:print(e))
 t.on('console',lambda m:print(m.text[:500]) if m.type=='error' else None)
 t.goto('http://127.0.0.1:5310/?skipOnboarding=1',wait_until='domcontentloaded')
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
 t.evaluate("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:15,weatherMode:'manual',weather:'clear'})}")
 t.wait_for_timeout(3500)
 import time,math
 t.evaluate("""()=>{window.steps=[];let last=0;function frame(ts){if(last)steps.push([ts,ts-last,...e.getActiveFocusPosition()]);last=ts;requestAnimationFrame(frame)}requestAnimationFrame(frame)}""")
 def pos():return t.evaluate("()=>e.getActiveFocusPosition()")
 def face(a):
  t.evaluate("a=>e.input.alignCameraTo(a)",a)
  t.wait_for_timeout(350)
 def shot(k):t.screenshot(path=out/(k+'.jpg'),quality=88)
 def go(a,expr):
  face(a)
  t.keyboard.down('w')
  try:t.wait_for_function('()=>{let [x,y,z]=e.getActiveFocusPosition();return '+expr+'}',timeout=48000)
  finally:
   t.keyboard.up('w')
   t.wait_for_timeout(180)
   print(pos(),flush=True)
 print(pos())
 go(-math.pi/2,'x>=143.03')
 shot('corner')
 go(0,'z<=8.6')
 go(math.pi/2,'x<=141.95')
 shot('door')
 print(t.evaluate("()=>window.__guanglvM5.getStoreSnapshot().telemetry.nearbyInteractable"))
 steps=t.evaluate("()=>steps")
 (out/'walk.json').write_text(json.dumps(steps))
 t.keyboard.press('f',delay=100)
 t.wait_for_timeout(900)
 print(t.evaluate("()=>window.__guanglvM5.getStoreSnapshot().activeMiniGame?.gameId"))
 t.close()
 if t.video:t.video.save_as(out/'walk.webm')
 b.close()
