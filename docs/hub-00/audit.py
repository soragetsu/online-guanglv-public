from pathlib import Path
import json,ast,base64
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
src=(out.parents[1]/'scripts/m6-rc/run_m6_verify.py').read_text('utf-8-sig')
cams=ast.literal_eval(next(n.value for n in ast.parse(src).body if isinstance(n,ast.AnnAssign) and n.target.id=='STANDARD_CAMERAS'))
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 t=b.new_page(viewport={'width':1920,'height':1080})
 t.on('pageerror',lambda e:print(e))
 t.goto('http://127.0.0.1:5310/?skipOnboarding=1',wait_until='domcontentloaded')
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=45000)
 t.evaluate("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:11,weatherMode:'manual',weather:'clear'})}")
 t.wait_for_timeout(3500)
 d=t.evaluate("""()=>{let gl=e.renderer.getContext(),a=window.__guanglvSpatialAudit,h=window.__guanglvHubM2;return {world:e.getCurrentWorldMeta().id,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),quality:e.renderPipeline.getQualityTier(),size:[gl.drawingBufferWidth,gl.drawingBufferHeight],passed:a.passed,violations:a.violations.length,npc:h?.getNpcTelemetry?.()?.totalCount,seats:e.seatSystem?.getTelemetry?.()?.totalSeats,points:h?.interactableIds?.length,vehicles:e.getWorldVehicles().length}}""")
 print(d)
 def shot(k):t.screenshot(path=out/(k+'.jpg'),quality=91)
 def run(k,key=None):
  if key:t.keyboard.down(key)
  m=t.evaluate("""async()=>{const pos=()=>[...e.getActiveFocusPosition()],a=pos(),dt=[];let last;for(let i=0;i<=240;i++){let now=await new Promise(requestAnimationFrame);if(i)dt.push(now-last);last=now}dt.sort((a,b)=>a-b);return {mode:e.controlMode,start:a,end:pos(),fps:240000/dt.reduce((a,b)=>a+b),p99:dt[237],worst:dt[239]}}""")
  if key:t.keyboard.up(key)
  shot(k);print(k,m);d[k]=m
 run('spawn')
 d['cams']={}
 for c in cams+[dict(id='sky',pos=[-35,440,120],lookAt=[-35,0,0],fov=58,timeOfDay='day'),dict(cams[0],id='night',timeOfDay='night'),dict(cams[1],id='market',timeOfDay='night')]:
  k=c['id'].split('-')[0]
  t.evaluate("""x=>{if(x==='night')e.updateEnvironment({timeMode:'paused',timeHours:21,weatherMode:'manual',weather:'clear'});else e.setTimeOfDay(x)}""",c['timeOfDay'])
  t.wait_for_timeout(550)
  r=t.evaluate("""c=>{let a=e.camera,g=e.renderer;a.fov=c.fov;a.updateProjectionMatrix();a.position.set(...c.pos);a.lookAt(...c.lookAt);a.updateMatrixWorld(true);e.renderActiveWorld(.016);e.renderActiveWorld(.016);let pic=g.domElement.toDataURL('image/jpeg',.93),s=g.shadowMap.enabled;g.shadowMap.enabled=false;g.info.reset();g.render(e.worldScene,a);let dc=g.info.render.calls,tris=g.info.render.triangles;g.shadowMap.enabled=s;e.renderActiveWorld(0);return {dc,tris,pic,hour:e.getEnvironmentSnapshot().timeHours}}""",c)
  (out/(k+'.jpg')).write_bytes(base64.b64decode(r.pop('pic').split(',')[1]))
  print(k,r);d['cams'][k]=r
 t.evaluate("()=>{e.setTimeOfDay('day');e.camera.fov=60;e.camera.updateProjectionMatrix()}")
 t.wait_for_timeout(1200)
 run('walk','w')
 t.evaluate("()=>e.enterVehicle(e.getWorldVehicles().find(v=>v.kind==='convertible'))")
 t.wait_for_timeout(1200)
 run('drive','w')
 (out/'data.json').write_text(json.dumps(d,indent=2))
 b.close()

