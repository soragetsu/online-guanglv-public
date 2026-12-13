from playwright.sync_api import sync_playwright
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parent)
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist'])
 t=b.new_page(viewport={'width':844,'height':390},has_touch=True,is_mobile=True)
 t.set_default_timeout(4500)
 t.on('pageerror',lambda e:print('错误',str(e)[:180]))
 t.on('console',lambda m:print(m.text[:100]) if m.type=='error' else None)
 t.goto('http://127.0.0.1:5324/?skipOnboarding=1',wait_until='domcontentloaded')
 wait=t.wait_for_timeout
 def shot(name):
  wait(420)
  t.screenshot(path=name+'.jpg',quality=85)
  print(name,flush=True)
 def tap(css):
  t.locator(css).first.tap()
  wait(280)
 try:
  t.wait_for_selector('.handheld .bg-compass',timeout=30000)
  ev=t.evaluate
  ev("()=>{window.e=window.__guanglvEngine;e.updateEnvironment({timeMode:'paused',timeHours:15,weatherMode:'manual',weather:'clear'})}")
  wait(3200)
  shot('day')
  def stats():
   print(ev("""()=>{let g=e.renderer,s=g.shadowMap.enabled;g.shadowMap.enabled=false;g.info.reset();g.render(e.worldScene,e.camera);let dc=g.info.render.calls;g.shadowMap.enabled=s;return [e.renderPipeline.getQualityTier(),g.domElement.width,g.domElement.height,dc]}"""))
  stats()
  session=t.context.new_cdp_session(t)
  def touch(kind,x=0,y=0):
   session.send('Input.dispatchTouchEvent',{'type':'touch'+kind,'touchPoints':[] if kind=='End' else [{'x':x,'y':y}]})
  tap('.bg-compass')
  tap('.bg-atlas section button:first-child')
  tap('.bg-start')
  touch('Start',74,311)
  touch('Move',74,251)
  ev("()=>{window.steps=[];let last=0;function frame(ts){if(last)steps.push(ts-last);last=ts;if(steps.length<2000)requestAnimationFrame(frame)}requestAnimationFrame(frame)}")
  wait(10000)
  touch('End')
  print(ev("""()=>{let s=steps.slice().sort((a,b)=>b-a),fps=a=>a.length*1000/a.reduce((x,y)=>x+y,0);return [s.length,fps(s),fps(s.slice(0,Math.ceil(s.length*.01))),s[0]]}"""))
  shot('joystick')
  tap('.bg-compass')
  print(t.locator('.bg-atlas section button').first.inner_text())
  tap('.bg-close')
  ev("()=>e.teleportOnFoot([26.3,.2,39],Math.PI)")
  wait(900)
  tap('text=上车 · 广旅文旅接驳车')
  shot('drive')
  touch('Start',786,329)
  wait(1200)
  print(t.locator('.touch-speed').inner_text())
  shot('pedal')
  touch('End')
  t.set_viewport_size({'width':390,'height':844})
  shot('drive-p')
  tap('text=下车')
  t.set_viewport_size({'width':844,'height':390})
  wait(450)
  tap('.bagui nav button:first-child')
  with t.expect_download(timeout=7000) as dl:
   tap('text=拍摄明信片')
  print(dl.value.suggested_filename)
  t.get_by_text('退出',exact=True).first.tap()
  t.wait_for_selector('.bg-compass')
 finally:
  shot('end')

