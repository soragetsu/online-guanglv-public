from pathlib import Path
from playwright.sync_api import sync_playwright
import math,json,sys,ast
out=Path(__file__).parent.resolve()
port=sys.argv[1] if len(sys.argv)>1 else '5337'
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist'])
 t=b.new_page(viewport={'width':1920,'height':1080})
 errors=[]
 t.on('pageerror',lambda e:errors.append(str(e)))
 t.goto('http://127.0.0.1:'+port+'/?skipOnboarding=1',wait_until='domcontentloaded')
 def shot(name):
  if "profile" in sys.argv: return
  t.screenshot(path=out/(port+'-'+name+'.jpg'),quality=91)
 press=t.keyboard.press
 wait=t.wait_for_timeout
 ev=t.evaluate
 t.wait_for_selector('.bg-compass',timeout=60000)
 print(ev("document.querySelector('script[type=module]').src"))
 ev("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:15,weatherMode:'manual',weather:'clear'})}")
 wait(1300)
 shot('day')
 wait(2900)
 assert not t.locator('.bg-place').count()
 press('m')
 t.wait_for_selector('dialog[open]')
 t.locator('.bg-atlas aside button').nth(1).click()
 wait(900)
 shot('map')
 press('Escape')
 wait(150)
 assert not t.locator('dialog[open]').count()
 press('m')
 t.wait_for_selector('dialog[open]')
 t.locator('.bg-start').click()
 wait(300)
 print(t.inner_text('.bg-guide'))
 shot('guide')
 ev("()=>{window.steps=[];window.hitches=[];let last=0;function frame(ts){if(last){steps.push(ts-last);if(ts-last>24)hitches.push([Math.round(ts-last),...e.getActiveFocusPosition().map(Math.round)])}last=ts;window.sampleFrame=requestAnimationFrame(frame)}window.sampleFrame=requestAnimationFrame(frame)}")
 def go(a,expr):
  ev("a=>e.input.alignCameraTo(a)",a)
  wait(350)
  t.keyboard.down('w')
  try:t.wait_for_function('()=>{let [x,y,z]=e.getActiveFocusPosition();return '+expr+'}',timeout=42000)
  finally:
   t.keyboard.up('w')
   wait(180)
   print(ev('e.getActiveFocusPosition()'))
 go(-math.pi/2,'x>=143.65')
 go(0,'z<=8.6')
 ev("cancelAnimationFrame(sampleFrame)")
 print('慢帧毫秒及坐标',ev('hitches'))
 print('在线人数',t.request.get('http://127.0.0.1:3036/api/health').json()['onlineTotal'])
 times=sorted(ev('steps'),reverse=True)
 slow=times[:max(1,len(times)//100)]
 print('秒、均帧、低帧、最长帧',sum(times)/1000,1000*len(times)/sum(times),1000*len(slow)/sum(slow),times[0])
 shot('arrival')
 assert '老友粉摊' in t.inner_text('.bg-place',timeout=2000)
 if 'profile' in sys.argv:
  assert not errors,errors
  sys.exit()
 wait(3500)
 assert not t.locator('.bg-place').count()
 ev("e.updateEnvironment({timeMode:'paused',timeHours:21,weatherMode:'manual',weather:'clear'})")
 wait(2300)
 shot('street')
 t.reload(wait_until='domcontentloaded')
 t.wait_for_selector('.bg-compass')
 ev("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:15,weatherMode:'manual',weather:'clear'})}")
 wait(5000)
 def measure():
  print('在线',t.request.get('http://127.0.0.1:3036/api/health').json()['onlineTotal'])
  src=(out.parents[2]/'scripts/m6-rc/run_m6_verify.py').read_text('utf-8-sig')
  cams=ast.literal_eval(next(n.value for n in ast.parse(src).body if isinstance(n,ast.AnnAssign) and n.target.id=='STANDARD_CAMERAS'))
  print(ev('[e.renderPipeline.getQualityTier(),e.renderer.domElement.width,e.renderer.domElement.height,window.__guanglvSpatialAudit.violations.length]'))
  for c in cams[:6]:
   ev("c=>e.teleportOnFoot([c.pos[0],.23,c.pos[2]],0)",c)
   wait(420)
   print(c['id'],ev("""c=>{let a=e.camera,g=e.renderer;a.fov=c.fov;a.updateProjectionMatrix();a.position.set(...c.pos);a.lookAt(...c.lookAt);a.updateMatrixWorld(true);e.renderActiveWorld(.016);e.renderActiveWorld(.016);let s=g.shadowMap.enabled;g.shadowMap.enabled=false;g.info.reset();g.render(e.worldScene,a);let dc=g.info.render.calls;g.shadowMap.enabled=s;return dc}""",c))
  assert not errors,errors
 measure()
 for world in ['world-gulongshan','world-hub-port']:
  ev("world=>e.travelTo(world)",world)
  t.wait_for_function("world=>e.getCurrentWorldMeta()?.id===world&&!e.transitions.isBusy()",arg=world,timeout=90000)
  wait(1800)
  print(world,ev('[e.remotePlayers.entries.size,e.renderer.info.memory]'))
 ev("e.updateEnvironment({timeMode:'paused',timeHours:15,weatherMode:'manual',weather:'clear'})")
 wait(3200)
 measure()
