from pathlib import Path
import json
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 results={}
 def open_page(port,mobile=False):
  t=b.new_page(viewport={'width':844 if mobile else 1440,'height':390 if mobile else 900},has_touch=mobile,is_mobile=mobile)
  t.on('pageerror',lambda e:print(e))
  t.goto(f'http://127.0.0.1:{port}/?skipOnboarding=1&previewWeather=storm',wait_until='domcontentloaded')
  t.wait_for_function('()=>window.__guanglvSpatialAudit?.passed',timeout=90000)
  t.wait_for_timeout(2400)
  t.set_default_timeout(8000)
  print(port,t.locator('body').inner_text()[:130])
  return t
 def state(t):return t.evaluate('()=>window.__guanglvEngine.getEnvironmentSnapshot()')
 def server(t):return t.request.get('http://127.0.0.1:3018/api/health').json()
 sel='.bg-time'
 a=open_page(5348)
 c=open_page(5338)
 assert c.evaluate('()=>!window.__guanglvEngine && !window.__guanglvM5')
 assert c.locator(sel).first.evaluate("el=>!el.closest('button')")
 results['before']=server(a)
 assert state(a)['weatherMode']=='manual'
 a.bring_to_front()

 a.wait_for_timeout(9500)
 results['dev']=state(a)['weather']
 c.bring_to_front()
 results['player']=c.locator(sel).first.inner_text()
 results['after']=server(c)
 assert results['dev']=='storm' and '雨' not in results['player'] if results['before']['environment']['weather']=='clear' else results['dev']=='storm'
 assert results['before']['environment']['nextWeatherAtMs']==results['after']['environment']['nextWeatherAtMs']
 assert results['before']['environment']['weather']==results['after']['environment']['weather']
 c.screenshot(path=out/'player.jpg')
 c.close()
 a.bring_to_front()
 for target in ['world-gulongshan','world-hub-port']:
  a.evaluate("w=>{let e=window.__guanglvEngine;if(e.worldScene.userData.rainMap)e.worldScene.userData.rainMap.texture.addEventListener('dispose',()=>window.released=true);e.travelTo(w)}",target)
  a.wait_for_function("w=>{let e=window.__guanglvEngine;return e.getCurrentWorldMeta()?.id===w&&!e.transitions.isBusy()}",arg=target,timeout=100000)
  results[target]=a.evaluate("()=>{let e=window.__guanglvEngine;return [window.released,e.weatherFx.particles.material.uniforms.uRainMap.value?.name||null]}")
  print(target,results[target])
 (out/'permissions.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
 assert results['world-gulongshan']==[True,None] and results['world-hub-port']==[True,'hub-rain-map']
 b.close()
