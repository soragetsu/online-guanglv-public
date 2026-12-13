from pathlib import Path
import json,ast,base64,sys
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
src=(out.parents[2]/'scripts/m6-rc/run_m6_verify.py').read_text('utf-8-sig')
cams=ast.literal_eval(next(n.value for n in ast.parse(src).body if isinstance(n,ast.AnnAssign) and n.target.id=='STANDARD_CAMERAS'))
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 t=b.new_page(viewport={'width':1920,'height':1080})
 t.on('pageerror',lambda e:print(e))
 t.on('console',lambda m:print(m.text[:500]) if m.type=='error' else None)
 t.goto('http://127.0.0.1:5348/?skipOnboarding=1',wait_until='domcontentloaded')
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
 t.evaluate("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:15,weatherMode:'manual',weather:'clear'})}")
 t.wait_for_timeout(3500)
 d=t.evaluate("""()=>{let gl=e.renderer.getContext(),a=window.__guanglvSpatialAudit,h=window.__guanglvHubM2;return {world:e.getCurrentWorldMeta().id,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),quality:e.renderPipeline.getQualityTier(),size:[gl.drawingBufferWidth,gl.drawingBufferHeight],passed:a.passed,violations:a.violations.length,npc:h?.getNpcTelemetry?.()?.totalCount,seats:e.seatSystem?.getTelemetry?.()?.totalSeats,points:h?.interactableIds?.length,vehicles:e.getWorldVehicles().length}}""")
 print(d,t.evaluate('()=>window.__guanglvSpatialAudit.violations.slice(0,10)'))
 park_only='--park' in sys.argv
 d['cams']=json.loads((out/'cams.json').read_text(encoding='utf8'))['cams'] if park_only else {}
 print(d)
 print(t.request.get('http://127.0.0.1:3018/api/health').json()['onlineTotal'])
 d['map']=t.evaluate("""()=>{const m=e.worldScene.userData.rainMap;const {width,height,data}=m.texture.image;
 if(e.weatherFx.particles.material.uniforms.uRainMap.value!==m.texture)throw Error('高度图未绑定');
 let checks=0;function test(x,z,y,r){const i=2*(Math.floor((z-m.bounds.y)*height/m.bounds.w)*width+Math.floor((x-m.bounds.x)*width/m.bounds.z));
 if(data[i]!==100+y||data[i+1]!==r)throw Error([x,z,data[i],data[i+1]]);checks++}
 for(const [start,n] of [[-116,20],[88,7],[188,7]])for(let j=0;j<n;j++){let z=start+j*8+4;for(let x of [140,172])test(x,z,22,44);for(let x of [144,168])test(x,z,22,0)}
 for(let z of [-148,66,265]){test(-195,z,8,0);test(-195,z+14,-58,0)}
 test(-105,-86,50,44);test(-105,-60,8,39);test(-105,-57,8,0);test(0,-34,16,71);test(-136,-22,16,36);test(-155,34,14,0);test(-155,102,14,0);
 return {width,height,checks}}""")
 print(d['map'])
 for weather in ['clear','light-rain','storm']:
  t.evaluate("w=>e.updateEnvironment({timeMode:'paused',timeHours:15,weatherMode:'manual',weather:w})",weather)
  t.wait_for_timeout(9500 if weather!='clear' else 500)
  for c in cams+[
   dict(id='east',pos=[171.4,1.95,120],lookAt=[166,1.6,109],fov=68),
   dict(id='bridge',pos=[-195,2,66],lookAt=[-150,5,63],fov=67),
   dict(id='park',pos=[-104,2.1,-83],lookAt=[-101,1.9,-75],fov=70),
   dict(id='pier',pos=[-155,2,34],lookAt=[-190,4,66],fov=65),
   dict(id='square',pos=[0,2.5,52],lookAt=[0,13,-44],fov=63),
   dict(id='street',pos=[144.3,1.95,33],lookAt=[141.8,2.3,8],fov=69),
   dict(id='shelter',pos=[140.4,1.85,16],lookAt=[144,1.6,8],fov=70)]:
   if park_only and c['id']!='park':continue
   k=weather+'_'+c['id'].split('-')[0]
   t.evaluate("c=>e.teleportOnFoot([c.pos[0],.23,c.pos[2]-(c.id==='park'?3:0)],0)",c)
   t.wait_for_timeout(400)
   r=t.evaluate("""c=>{let a=e.camera,g=e.renderer;a.fov=c.fov;a.updateProjectionMatrix();a.position.set(...c.pos);a.lookAt(...c.lookAt);a.updateMatrixWorld(true);e.renderActiveWorld(.016);e.renderActiveWorld(.016);let pic=g.domElement.toDataURL('image/jpeg',.93),s=g.shadowMap.enabled;g.shadowMap.enabled=false;let parts={};let hooks=[];e.worldScene.traverseVisible(o=>{if(!o.isMesh&&!o.isPoints&&!o.isSprite)return;let root=o;while(root.parent&&root.parent!==e.worldScene)root=root.parent;let key=root.name||root.type;let old=o.onBeforeRender;hooks.push(()=>o.onBeforeRender=old);o.onBeforeRender=function(...args){parts[key]=(parts[key]||0)+1;old.apply(this,args)}});g.info.reset();g.render(e.worldScene,a);let dc=g.info.render.calls,tris=g.info.render.triangles;hooks.forEach(f=>f());g.shadowMap.enabled=s;e.renderActiveWorld(0);return {dc,parts,tris,pic,hour:e.getEnvironmentSnapshot().timeHours}}""",c)
   (out/(k+'.jpg')).write_bytes(base64.b64decode(r.pop('pic').split(',')[1]))
   assert r['parts'].get('guanglv-weather-fx',0)==int(weather!='clear')
   print(k,r["dc"],r["parts"] if k=="cam01" else "");d['cams'][k]=r
 d['build']=t.evaluate("()=>document.querySelector('script[type=module]').src")
 (out/'cams.json').write_text(json.dumps(d,indent=2,ensure_ascii=False),encoding='utf8')
 b.close()
