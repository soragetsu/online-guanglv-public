from pathlib import Path
from playwright.sync_api import sync_playwright
import json
out=Path(__file__).parent
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--ignore-gpu-blocklist','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'])
 def start(main):
  t=b.new_page(viewport={'width':1920 if main else 844,'height':1080 if main else 390})
  t.on('pageerror',lambda e:print(e))
  t.goto('http://127.0.0.1:5349/?skipOnboarding=1&previewWeather=clear',wait_until='domcontentloaded')
  t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
  t.evaluate("""main=>{window.e=__guanglvEngine;e.teleportOnFoot([145,.22,main?8:10],Math.PI/2)}""",main)
  t.wait_for_timeout(3500)
  return t
 t=start(True)
 result={}
 def sample(k):
  t.bring_to_front()
  t.wait_for_timeout(1500)
  r=t.evaluate("""async()=>{let gl=e.renderer.getContext(),g=e.renderer,a=[],begin=performance.now(),last;
   await new Promise(done=>{function f(ts){if(last)a.push(ts-last);last=ts;if(ts-begin<12000)requestAnimationFrame(f);else done()}requestAnimationFrame(f)});
   a.sort((a,b)=>b-a);const rate=v=>1000*v.length/v.reduce((s,x)=>s+x,0);
   const prev=g.shadowMap.enabled;g.shadowMap.enabled=false;g.info.reset();g.render(e.worldScene,e.camera);let dc=g.info.render.calls;g.shadowMap.enabled=prev;e.renderActiveWorld(0);
   return {script:document.querySelector('script[type=module]').src,remote:e.remotePlayers.getRemotePlayersCount(),gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),quality:e.renderPipeline.getQualityTier(),size:[gl.drawingBufferWidth,gl.drawingBufferHeight],weather:e.getEnvironmentSnapshot().weather,frames:a.length,fps:rate(a),low:rate(a.slice(0,Math.ceil(a.length*.01))),max:a[0],dc,position:e.getActiveFocusPosition()}}""")
  print(k,r)
  t.screenshot(path=out/(k+'.jpg'),quality=88)
  result[k]=r
  (out/'perf.json').write_text(json.dumps(result,indent=2),'utf8')
 sample('clear')
 t.evaluate("()=>e.updateEnvironment({weatherMode:'manual',weather:'light-rain'})")
 t.wait_for_timeout(10000)
 sample('rainPerf')
 other=start(False)
 print('对端人数',other.evaluate('()=>e.remotePlayers.getRemotePlayersCount()'))
 sample('pair')
 print('互见',t.evaluate('()=>e.remotePlayers.getRemotePlayersCount()'),other.evaluate('()=>e.remotePlayers.getRemotePlayersCount()'))
 other.close()
 t.wait_for_timeout(2400)
 print('离线后',t.evaluate('()=>e.remotePlayers.getRemotePlayersCount()'))
 b.close()
