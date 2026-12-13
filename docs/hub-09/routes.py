from pathlib import Path
import json,math
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 t=b.new_page(viewport={'width':1920,'height':1080})
 t.on('pageerror',lambda e:print(e))
 t.goto('http://127.0.0.1:5349/?skipOnboarding=1',wait_until='domcontentloaded')
 t.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
 t.evaluate("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:11,weatherMode:'manual',weather:'clear'})}")
 t.wait_for_timeout(2500)
 data={}
 def record(k,v):
  print(k,v)
  data[k]=v
  (out/'routes.json').write_text(json.dumps(data,indent=2,ensure_ascii=False),encoding='utf8')
 def shot(k):t.screenshot(path=out/(k+'.jpg'),quality=90)
 record('space',t.evaluate('()=>window.__guanglvSpatialAudit.violations'))
 def move(k,condition,ms=12000):
  t.keyboard.down('w')
  try:t.wait_for_function('()=>{let [x,y,z]=e.getActiveFocusPosition();return '+condition+'}',timeout=ms)
  finally:t.keyboard.up('w')
  record(k,t.evaluate('()=>e.getActiveFocusPosition()'))
 t.evaluate("()=>window.hud=window.__guanglvM5.getStoreSnapshot")
 def click(css):
  t.locator(css).click(timeout=4000)
  t.wait_for_timeout(350)
 click('.walk-toggle')
 shot('walk')
 for i,k in enumerate(['noodle','fruit','tea']):
  if i:click('.walk-toggle')
  click(f'.walk-sheet button:nth-of-type({i+1})')
  record(k+'-hint',t.evaluate('()=>hud().telemetry.nearbyInteractable'))
  shot(k+'-door')
  t.keyboard.press('f',delay=120)
  t.wait_for_timeout(1200)
  record(k,t.evaluate('()=>[hud().activeMiniGame?.gameId,hud().economy.stamps,hud().toastMessage]'))
  shot(k)
  if i<2:t.evaluate('()=>window.__guanglvM5.closeAll()')
  t.wait_for_timeout(400)
 record('shops',t.evaluate('''()=>e.currentWorld.npcCrowd.npcs.filter(n=>n.spec.role==='stall-vendor').map(n=>[n.spec.id,n.root.rotation.y])'''))
 assert data['noodle'][0]=='bagui-match3' and data['fruit'][0]=='fruit-merge'
 assert any(s['stampId']=='qilou-stall-liubao-tea' for s in data['tea'][1])
 t.evaluate("()=>e.teleportOnFoot([26.3,.2,39],Math.PI)")
 t.wait_for_timeout(400)
 record('busNear',t.evaluate('()=>hud().telemetry.nearbyVehicle'))
 t.keyboard.press('f',delay=120)
 t.wait_for_timeout(500)
 record('busEnter',t.evaluate('()=>e.activeVehicle?.kind'))
 assert data["busEnter"]=="bus"
 click('.walk-toggle')
 t.evaluate('''()=>{
 window.gaps=[];window.running=true;
 function check(){
  const [x,,z]=e.getActiveFocusPosition(),crowd=e.currentWorld.npcCrowd.npcs;
  if(!window.running)return;
  const near=crowd.map(n=>[n.spec.id,Math.abs(x-n.root.position.x),Math.abs(z-n.root.position.z)]);
  for(const [id,dx,dz] of near)if(dz<6)gaps.push([id,dx,dz,z]);
  requestAnimationFrame(check)
 }
 e.activeVehicle.teleport([152,.1,40],0,10);requestAnimationFrame(check);
 }''')
 move('bus','z < -112',20000)
 record('busCheck',t.evaluate("()=>{running=false;return {samples:gaps.length,minSide:Math.min(...gaps.map(g=>g[1])),overlap:gaps.filter(g=>g[1]<1.8).length,crossing:gaps.filter(g=>g[0].endsWith('crossing')).length}}"))
 assert data['busCheck']['crossing']>0 and not data['busCheck']['overlap']
 shot('bus')
 record('drive',t.locator('.city-walk').inner_text())
 t.evaluate('()=>e.activeVehicle.teleport([310,0,70],-Math.PI/2,15)')
 move('gate',"e.controlMode==='tunnel'",8000)
 for world in ['world-gulongshan','world-hub-port']:
  if world=='world-hub-port':t.evaluate("()=>e.travelTo('world-hub-port')")
  t.wait_for_function("world=>e.getCurrentWorldMeta()?.id===world&&!e.transitions.isBusy()",arg=world,timeout=100000)
  t.wait_for_timeout(600)
  record(world,t.evaluate("()=>[e.controlMode,e.getActiveFocusPosition(),e.activeVehicle?.kind]"))
  shot(world)
 record('done',t.locator('.city-walk').inner_text(timeout=3000))
 assert '5 / 5' in data['done'] or '五站走遍' in data['done']
 record('returnSpace',t.evaluate('()=>window.__guanglvSpatialAudit.violations'))
 assert not data['space'] and not data['returnSpace']
 assert data['world-gulongshan'][2]==data['world-hub-port'][2]=='bus'
 b.close()
