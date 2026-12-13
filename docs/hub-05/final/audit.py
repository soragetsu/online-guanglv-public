from pathlib import Path
import json,ast,base64
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
src=(out.parents[2]/'scripts/m6-rc/run_m6_verify.py').read_text('utf-8-sig')
cams=ast.literal_eval(next(n.value for n in ast.parse(src).body if isinstance(n,ast.AnnAssign) and n.target.id=='STANDARD_CAMERAS'))
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 t=b.new_page(viewport={'width':1920,'height':1080})
 t.on('pageerror',lambda e:print(e))
 t.on('console',lambda m:print(m.text[:500]) if m.type=='error' else None)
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
            dict(id='bridge',pos=[-101,3,-68],lookAt=[-105,6,-86],fov=57,timeOfDay='day'),
            dict(id='stall',pos=[143.6,1.9,8.8],lookAt=[139.5,1.9,8],fov=62,timeOfDay='night'),
            dict(id='arcade',pos=[144,2.1,16],lookAt=[140,3,6],fov=70,timeOfDay='night'),
            dict(id='garden',pos=[-105,2,-31],lookAt=[-105,3,-59],fov=62,timeOfDay='day'),
            dict(cams[2],id='bank',timeOfDay='night'),
            dict(cams[1],id='market',timeOfDay='night')]:
  k=c['id'].split('-')[0]
  t.evaluate("""x=>{if(x==='night')e.updateEnvironment({timeMode:'paused',timeHours:21,weatherMode:'manual',weather:'clear'});else e.setTimeOfDay(x)}""",c['timeOfDay'])
  t.wait_for_timeout(550)
  r=t.evaluate("""c=>{let a=e.camera,g=e.renderer;a.fov=c.fov;a.updateProjectionMatrix();a.position.set(...c.pos);a.lookAt(...c.lookAt);a.updateMatrixWorld(true);e.renderActiveWorld(.016);e.renderActiveWorld(.016);let pic=g.domElement.toDataURL('image/jpeg',.93),s=g.shadowMap.enabled;g.shadowMap.enabled=false;let parts={};let hooks=[];e.worldScene.traverseVisible(o=>{if(!o.isMesh&&!o.isPoints&&!o.isSprite)return;let root=o;while(root.parent&&root.parent!==e.worldScene)root=root.parent;let key=root.name||root.type;let old=o.onBeforeRender;hooks.push(()=>o.onBeforeRender=old);o.onBeforeRender=function(...args){parts[key]=(parts[key]||0)+1;old.apply(this,args)}});g.info.reset();g.render(e.worldScene,a);let dc=g.info.render.calls,tris=g.info.render.triangles;hooks.forEach(f=>f());g.shadowMap.enabled=s;e.renderActiveWorld(0);return {dc,parts,tris,pic,hour:e.getEnvironmentSnapshot().timeHours}}""",c)
  (out/(k+'.jpg')).write_bytes(base64.b64decode(r.pop('pic').split(',')[1]))
  print(k,r["dc"],r["parts"] if k=="cam01" else "");d['cams'][k]=r
 t.evaluate("()=>{e.setTimeOfDay('day');e.camera.fov=60;e.camera.updateProjectionMatrix()}")
 t.wait_for_timeout(1200)
 d['routes']={}
 for k,x,z,end in [('street',144,32,-37),('park',-105,-32,-98),('pier',-143,30,-9)]:
  t.evaluate('a=>e.teleportOnFoot(a,0)',[x,.6,z])
  t.wait_for_timeout(500)
  t.keyboard.down('w')
  if k=='park':
   t.wait_for_function('()=>e.player.getPosition()[2]<-85',timeout=15000)
   d['deck']=t.evaluate('()=>e.player.getPosition()')
  try:t.wait_for_function('z=>e.player.getPosition()[2]<=z',arg=end,timeout=15500)
  except Exception:print('未到达',k)
  finally:t.keyboard.up('w')
  d['routes'][k]=t.evaluate('()=>e.player.getPosition()')
  print(k,d['routes'][k])
  shot(k)
  (out/'data.json').write_text(json.dumps(d,indent=2))
 # 独立推进世界模拟，核查摊前停留与车辆跨段位移，不计入帧率。
 d['life']=t.evaluate('''()=>{
   const w=e.currentWorld, fleet=w.aiCruisers, crowd=w.npcCrowd;
   const npc=crowd.npcs.find(n=>n.spec.id==='npc-qilou-stroll-west');
   e.camera.position.set(145,2,10);
   let maxStep=0, crossings=0, market=[], stops=[], prev=false;
   for(let i=0;i<1500;i++){
     const before=fleet.map(c=>[c.x,c.z,c.segIdx]);
     w.update(.05,e.currentWorldCtx);
     if(npc.pause && !prev)stops.push([npc.root.position.x,npc.root.position.z,npc.pause,npc.activeText]);
     prev=npc.pause>0;
     fleet.forEach((c,j)=>{
       const [x,z,k]=before[j];
       if(c.segIdx!==k)crossings++;
       maxStep=Math.max(maxStep,Math.hypot(c.x-x,c.z-z));
       if(Math.abs(c.x-156)<6 && Math.abs(c.z)<28)market.push(c.curSpeed);
     });
   }
   return {stops,crossings,maxStep,marketSamples:market.length,marketMax:Math.max(...market),fleet:fleet.length};
 }''')
 print(d['life'])
 (out/'data.json').write_text(json.dumps(d,indent=2,ensure_ascii=False),encoding='utf8')
 assert d['violations']==0
 assert d['life']['crossings']>0 and d['life']['maxStep']<=.626
 assert d['life']['marketSamples']>0 and d['life']['marketMax']<5.51
 assert {8,-32}.issubset({stop[1] for stop in d['life']['stops']})
 b.close()

