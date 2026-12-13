from pathlib import Path
import json,ast,base64
from playwright.sync_api import sync_playwright
import sys
root=Path(__file__).resolve().parent
out=root/sys.argv[1];out.mkdir(exist_ok=True)
src=(root.parents[1]/'scripts/m6-rc/run_m6_verify.py').read_text('utf-8-sig')
cams=ast.literal_eval(next(n.value for n in ast.parse(src).body if isinstance(n,ast.AnnAssign) and n.target.id=='STANDARD_CAMERAS'))
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 t=b.new_page(viewport={'width':1920,'height':1080})
 t.on('pageerror',lambda e:print(e))
 t.on('console',lambda m:print(m.text[:500]) if m.type=='error' else None)
 t.goto('http://127.0.0.1:'+sys.argv[2]+'/?skipOnboarding=1',wait_until='domcontentloaded')
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
 t.evaluate("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:15,weatherMode:'manual',weather:'clear'})}")
 t.wait_for_timeout(3500)
 d=t.evaluate("""()=>{let gl=e.renderer.getContext(),a=window.__guanglvSpatialAudit,h=window.__guanglvHubM2;return {world:e.getCurrentWorldMeta().id,gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),quality:e.renderPipeline.getQualityTier(),size:[gl.drawingBufferWidth,gl.drawingBufferHeight],passed:a.passed,violations:a.violations.length,npc:h?.getNpcTelemetry?.()?.totalCount,seats:e.seatSystem?.getTelemetry?.()?.totalSeats,points:h?.interactableIds?.length,vehicles:e.getWorldVehicles().length}}""")
 print(d,t.evaluate('()=>window.__guanglvSpatialAudit.violations.slice(0,10)'))
 assert t.request.get('http://127.0.0.1:3018/api/health').json()['onlineTotal']==1
 d['cams']={}
 print(d)
 for hour in [15,21]:
  t.evaluate("h=>e.updateEnvironment({timeMode:'paused',timeHours:h,weatherMode:'manual',weather:'clear'})",hour)
  t.wait_for_timeout(1500)
  for c in (cams if hour==15 else [])+[dict(id=k,pos=p,lookAt=l,fov=65) for k,p,l in [
   ('hq',[0,3,2],[0,12,-44]),('park',[-105,2,-32],[-105,3,-62]),('cbd',[0,3,87],[38,19,135]),
   ('street',[154,2,125],[142,6,96]),('east',[-145,2,28],[-150,2,-24]),('west',[-244,2,15],[-238,2,57]),
   ('route',[123,2,51],[60,2,51]),('pier',[-157,2,34],[-194,10,66]),
   ('north',[-132,3,-145],[-195,9,-148]),('south',[-132,3,269],[-195,9,265]),('gate',[0,2,-13],[0,4,-40])]]:
   k=str(hour)+'_'+c['id'].split('-')[0]
   t.evaluate("c=>e.teleportOnFoot([c.pos[0],.23,c.pos[2]],0)",c)
   t.wait_for_timeout(400)
   r=t.evaluate("""c=>{let a=e.camera,g=e.renderer;a.fov=c.fov;a.updateProjectionMatrix();a.position.set(...c.pos);a.lookAt(...c.lookAt);a.updateMatrixWorld(true);e.renderActiveWorld(.016);e.renderActiveWorld(.016);let pic=g.domElement.toDataURL('image/jpeg',.93),s=g.shadowMap.enabled;g.shadowMap.enabled=false;let parts={};let hooks=[];e.worldScene.traverseVisible(o=>{if(!o.isMesh&&!o.isPoints&&!o.isSprite)return;let root=o;while(root.parent&&root.parent!==e.worldScene)root=root.parent;let key=root.name||root.type;let old=o.onBeforeRender;hooks.push(()=>o.onBeforeRender=old);o.onBeforeRender=function(...args){parts[key]=(parts[key]||0)+1;old.apply(this,args)}});g.info.reset();g.render(e.worldScene,a);let dc=g.info.render.calls,tris=g.info.render.triangles;hooks.forEach(f=>f());g.shadowMap.enabled=s;e.renderActiveWorld(0);return {dc,parts,tris,pic,hour:e.getEnvironmentSnapshot().timeHours}}""",c)
   (out/(k+'.jpg')).write_bytes(base64.b64decode(r.pop('pic').split(',')[1]))
   assert r['parts'].get('guanglv-weather-fx',0)==0
   print(k,r["dc"],r["parts"] if k=="cam01" else "");d['cams'][k]=r
 d['build']=t.evaluate("()=>document.querySelector('script[type=module]').src")
 (out/'cams.json').write_text(json.dumps(d,indent=2,ensure_ascii=False),encoding='utf8')
 b.close()

