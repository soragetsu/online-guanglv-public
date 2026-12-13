from pathlib import Path
import json,base64
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 t=b.new_page(viewport={'width':1920,'height':1080})
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.on('console',lambda m:errors.append(m.text[:300]) if 'Shader Error' in m.text else None)
 t.goto('http://127.0.0.1:5310/?skipOnboarding=1',wait_until='domcontentloaded')
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
 t.evaluate("()=>{window.e=window.__guanglvEngine}")
 d={'errors':errors,'build':t.evaluate("()=>document.querySelector('script[type=module]').src")}
 def save(k,v):
  d[k]=v
  print(k,v)
  (out/'climate.json').write_text(json.dumps(d,indent=2,ensure_ascii=False),encoding='utf8')
 for k,h,w,pos,look in [('plaza',12,'clear',[0,3,50],[0,9,-24]),('overcast',15,'cloudy',[0,3,50],[0,9,-24]),('fog',7,'misty',[-146,5,39],[-196,5,65]),('shower',17,'light-rain',[144,2,24],[146,3,-10]),('storm',19,'storm',[-144,4,38],[-198,4,66]),('river',22,'clear',[-144,4,38],[-198,4,66])]:
  t.evaluate("([h,w])=>e.updateEnvironment({timeMode:'paused',timeHours:h,weatherMode:'manual',weather:w})",[h,w])
  t.wait_for_timeout(850)
  mid=t.evaluate("()=>e.getEnvironmentSnapshot().weatherTransition")
  t.wait_for_function("w=>{const a=e.getEnvironmentSnapshot();return a.weather===w&&a.weatherTransition>=.99}",arg=w,timeout=35000)
  r=t.evaluate("""([p,q])=>{const c=e.camera;c.position.set(...p);c.lookAt(...q);e.renderActiveWorld(.016);e.renderActiveWorld(.016);
  const s=e.getEnvironmentSnapshot();return {pic:e.renderer.domElement.toDataURL('image/jpeg',.9),hour:s.timeHours,w:s.weather,rain:s.rainIntensity,wet:s.wetness,night:s.nightFactor,water:e.currentWorld.waterfront.waterUniforms.uClimate.value.toArray()}}""",[pos,look])
  (out/(k+'.jpg')).write_bytes(base64.b64decode(r.pop('pic').split(',')[1]))
  save(k,dict(r,mid=mid))
 for label,x,z,yaw in [('counter',141.9,8,1.5708),('column',144.9,12,1.5708),('east',170,0,-1.5708),('corridor',144,32,0)]:
  t.evaluate('a=>e.teleportOnFoot(...a)',[[x,.4,z],yaw])
  t.wait_for_timeout(400)
  t.keyboard.down('w')
  t.wait_for_timeout(1600)
  t.keyboard.up('w')
  save(label,t.evaluate('()=>e.getActiveFocusPosition()'))
 b.close()
 assert not errors
 assert 140<=d['counter'][0]<141 and 142.5<=d['column'][0]<143.6 and 170.5<d['east'][0]<172.1 and d['corridor'][2]<27
