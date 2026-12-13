from pathlib import Path
import json
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 t=b.new_page(viewport={'width':1920,'height':1080},record_video_dir=str(out),record_video_size={'width':1280,'height':720})
 t.on('pageerror',lambda e:print(e))
 t.on('console',lambda m:print(m.text[:500]) if m.type=='error' else None)
 t.goto('http://127.0.0.1:5318/?skipOnboarding=1',wait_until='domcontentloaded')
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
 t.evaluate("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:15,weatherMode:'manual',weather:'light-rain'})}")
 t.wait_for_timeout(9500)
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
 print(pos())
 go(-math.pi/2,'x>=143.65')

 go(0,'z<=8.6')
 go(math.pi/2,'x<=141.95')

 print(t.evaluate("()=>[e.getEnvironmentSnapshot(), e.weatherFx.cover, e.weatherFx.heights]"))
 print(t.evaluate("()=>window.__guanglvM5.getStoreSnapshot().telemetry.nearbyInteractable"))
 shot('inside')
 t.wait_for_timeout(1200)
 go(-math.pi/2,'x>=144.1')
 shot('outside')
 t.wait_for_timeout(1200)
 go(math.pi/2,'x<=141.95')
 steps=t.evaluate("()=>steps")
 (out/'film.json').write_text(json.dumps(steps))
 t.keyboard.press('f',delay=100)
 t.wait_for_timeout(900)
 assert t.evaluate("()=>window.__guanglvM5.getStoreSnapshot().activeMiniGame?.gameId")== 'bagui-match3'
 t.close()
 if t.video:Path(t.video.path()).replace(out/'film.webm')
 print('bagui-match3')
 b.close()
