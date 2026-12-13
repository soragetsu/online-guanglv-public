from pathlib import Path
from playwright.sync_api import sync_playwright
import json,sys
out=Path(__file__).parent
film='film' in sys.argv
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding'])
 t=b.new_page(viewport={'width':1280 if film else 960,'height':720 if film else 540},record_video_dir=str(out) if film else None)
 t.on('pageerror',lambda e: print(e))
 t.goto('http://127.0.0.1:5349/?skipOnboarding=1&previewWeather=clear',wait_until='domcontentloaded')
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
 t.evaluate("""()=>{window.e=__guanglvEngine;window.h=__guanglvHubM2;window.market=()=>h.getNpcTelemetry().market; e.teleportOnFoot([145,.22,6],Math.PI/2);window.cam=[144.6,2,5.1,140.1,1.28,8.35];const f=e.renderPipeline.render.bind(e.renderPipeline);e.renderPipeline.render=(...args)=>{const c=e.camera;c.position.set(...cam.slice(0,3));c.lookAt(...cam.slice(3));c.updateMatrixWorld();f(...args)};document.querySelectorAll('body *').forEach(o=>{if(!o.querySelector('canvas')&&o.tagName!=='CANVAS')o.style.visibility='hidden'})}""")
 print(t.evaluate("()=>[market(),e.getEnvironmentSnapshot().timeHours, e.currentWorld.npcCrowd.npcs.find(n=>n.spec.id.endsWith('diner-1')).root.children.map(c=>c.name)]"))
 def shot(k):
  t.screenshot(path=out/(k+'.jpg'),quality=92)
  print(k,t.evaluate('()=>market().filter(a=>a.id.includes("diner")||a.id.includes("crossing"))'))
 t.wait_for_timeout(1500)
 shot('counter')
 t.wait_for_function("()=>market().some(a=>a.z>7 && a.stage==='用餐')",timeout=55000)
 t.wait_for_timeout(1150)
 shot('sit')
 if film:
  t.wait_for_timeout(6000)
  t.evaluate("()=>{cam=[143,2,19,145,1.4,11];e.updateEnvironment({timeMode:'paused',timeHours:19,weatherMode:'manual',weather:'light-rain'})}")
  t.wait_for_timeout(19000)
  shot('rain')
  print(t.evaluate("()=>market()"))
  t.evaluate("()=>{cam=[144.6,2,5.1,140.1,1.28,8.35];e.updateEnvironment({timeMode:'paused',timeHours:2})}")
  t.wait_for_timeout(3500)
  shot('closed')
  t.evaluate("()=>e.updateEnvironment({timeMode:'paused',timeHours:15,weatherMode:'manual',weather:'clear'})")
  t.wait_for_timeout(12500)
  shot('reopen')
  t.close()
  t.video.save_as(out/'market.webm')
  t.video.delete()
 b.close()
