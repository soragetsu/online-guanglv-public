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
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
 t.evaluate("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:11,weatherMode:'manual',weather:'clear'})}")
 t.wait_for_timeout(3500)
 d=t.evaluate("""()=>{let gl=e.renderer.getContext(),a=window.__guanglvSpatialAudit,h=window.__guanglvHubM2;return {world:e.getCurrentWorldMeta().id,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),quality:e.renderPipeline.getQualityTier(),size:[gl.drawingBufferWidth,gl.drawingBufferHeight],passed:a.passed,violations:a.violations.length,npc:h?.getNpcTelemetry?.()?.totalCount,seats:e.seatSystem?.getTelemetry?.()?.totalSeats,points:h?.interactableIds?.length,vehicles:e.getWorldVehicles().length}}""")
 print(d,t.evaluate('()=>window.__guanglvSpatialAudit.violations.slice(0,10)'))
 def shot(k):t.screenshot(path=out/(k+'.jpg'),quality=91)
 def run(k,key=None):
  if key:t.keyboard.down(key)
  m=t.evaluate("""async()=>{const pos=()=>[...e.getActiveFocusPosition()],a=pos(),dt=[];let last;for(let i=0;i<=240;i++){let now=await new Promise(requestAnimationFrame);if(i)dt.push(now-last);last=now}dt.sort((a,b)=>a-b);return {mode:e.controlMode,start:a,end:pos(),fps:240000/dt.reduce((a,b)=>a+b),p99:dt[237],worst:dt[239]}}""")
  if key:t.keyboard.up(key)
  shot(k);print(k,m);d[k]=m
 run('spawn')
 d['cams']={}
 for c in cams+[
            dict(id='drum',pos=[-11,3.1,23],lookAt=[-18,3.4,14],fov=56,timeOfDay='day'),
            dict(id='entry',pos=[-5,2.2,-13],lookAt=[0,5,-33],fov=67,timeOfDay='day'),
            dict(id='crown',pos=[68,60,94],lookAt=[0,48,-44],fov=47,timeOfDay='day'),
            dict(id='south',pos=[-20,34,30],lookAt=[10,22,158],fov=64,timeOfDay='day'),
            dict(id='sky',pos=[0,155,136],lookAt=[0,0,0],fov=64,timeOfDay='day'),dict(id='ridge',pos=[50,70,-176],lookAt=[90,5,-286],fov=68,timeOfDay='day'),dict(id='north',pos=[15,100,-337],lookAt=[30,0,-185],fov=67,timeOfDay='day'),dict(id='west',pos=[-9,3,50.5],lookAt=[-115,3,50.5],fov=64,timeOfDay='day'),dict(cams[0],id='night',timeOfDay='night'),dict(cams[1],id='market',timeOfDay='night')]:
  k=c['id'].split('-')[0]
  t.evaluate("""x=>{if(x==='night')e.updateEnvironment({timeMode:'paused',timeHours:21,weatherMode:'manual',weather:'clear'});else e.setTimeOfDay(x)}""",c['timeOfDay'])
  t.wait_for_timeout(550)
  r=t.evaluate("""c=>{let a=e.camera,g=e.renderer;a.fov=c.fov;a.updateProjectionMatrix();a.position.set(...c.pos);a.lookAt(...c.lookAt);a.updateMatrixWorld(true);e.renderActiveWorld(.016);e.renderActiveWorld(.016);let pic=g.domElement.toDataURL('image/jpeg',.93),s=g.shadowMap.enabled;g.shadowMap.enabled=false;let parts={};let hooks=[];e.worldScene.traverseVisible(o=>{if(!o.isMesh&&!o.isPoints&&!o.isSprite)return;let root=o;while(root.parent&&root.parent!==e.worldScene)root=root.parent;let key=root.name||root.type;let old=o.onBeforeRender;hooks.push(()=>o.onBeforeRender=old);o.onBeforeRender=function(...args){parts[key]=(parts[key]||0)+1;old.apply(this,args)}});g.info.reset();g.render(e.worldScene,a);let dc=g.info.render.calls,tris=g.info.render.triangles;hooks.forEach(f=>f());g.shadowMap.enabled=s;e.renderActiveWorld(0);return {dc,parts,tris,pic,hour:e.getEnvironmentSnapshot().timeHours}}""",c)
  (out/(k+'.jpg')).write_bytes(base64.b64decode(r.pop('pic').split(',')[1]))
  print(k,r["dc"],r["parts"] if k=="cam01" else "");d['cams'][k]=r
 t.evaluate("()=>{e.setTimeOfDay('day');e.camera.fov=60;e.camera.updateProjectionMatrix()}")
 t.wait_for_timeout(1200)
 run('walk','w')
 t.keyboard.down('w')
 t.wait_for_function('()=>e.player.getPosition()[2]<-18',timeout=13000)
 t.keyboard.up('w')
 d['arrival']=t.evaluate('()=>e.player.getPosition()')
 shot('arrival')
 t.evaluate("()=>e.enterVehicle(e.getWorldVehicles().find(v=>v.kind==='convertible'))")
 t.wait_for_timeout(1200)
 run('drive','w')
 (out/'data.json').write_text(json.dumps(d,indent=2))
 t.evaluate('()=>e.teleportOnFoot([116,.04,-247],0)')
 t.keyboard.down('w')
 t.wait_for_function('()=>e.player.getPosition()[2]<-288',timeout=15000)
 t.keyboard.up('w')
 d['hill']=t.evaluate('()=>e.player.getPosition()')
 print('山坡',d['hill'])
 (out/'data.json').write_text(json.dumps(d,indent=2))
 shot('hill')
 b.close()

