"""独立预览的连续徒步与定点取证。"""
import sys,ast,json,time,math,csv
from pathlib import Path
import os
port=int(os.getenv('GL_PORT','5304'))
from playwright.sync_api import sync_playwright
out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
mode=sys.argv[2]
rows=[[float(r[k]) for k in ['x_m','y_m','z_m','s_m']] for r in csv.DictReader(open('docs/gl-world-04/alignment.csv'))]
hook=next(ast.literal_eval(n.value) for n in ast.parse(Path('scripts/gl_check.py').read_text('utf8')).body if isinstance(n,ast.Assign) and getattr(n.targets[0],'id','')=='hook')
errors=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True,args=['--ignore-gpu-blocklist','--enable-webgl','--use-gl=angle'])
 p=b.new_page(viewport=dict(width=1920,height=1080))
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 ev=p.evaluate
 start=time.monotonic()
 p.goto(f'http://127.0.0.1:{port}/?world=world-gulongshan&skipOnboarding=1&stop=tongling',wait_until='domcontentloaded')
 try:p.wait_for_function('window.__guanglvM5?.getStoreSnapshot().isReady&&window.__guanglvEngine?.currentWorld?.tongling',timeout=35000)
 except:print(errors);raise
 ready=time.monotonic()-start
 print(ready,ev(hook),flush=True)
 p.wait_for_timeout(1200)
 def shot(n):p.screenshot(path=out/(str(n)+'.jpg'),quality=88)
 ev("window.views=0;addEventListener('tongling-view',()=>views++)")
 if mode=='group':
  clients=[p]
  for j in range(3):
   q=b.new_page(viewport=dict(width=640,height=360))
   q.add_init_script('const nextFrame=requestAnimationFrame.bind(window);window.requestAnimationFrame=fn=>setTimeout(()=>nextFrame(fn),48)')
   q.goto(f'http://127.0.0.1:{port}/?world=world-gulongshan&skipOnboarding=1&stop=falls&quality=mobile-60',wait_until='domcontentloaded')
   q.wait_for_function('window.__guanglvM5?.getStoreSnapshot().isReady&&window.__guanglvEngine?.currentWorld?.tongling',timeout=35000)
   q.evaluate('()=>{window.e=__guanglvEngine}')
   clients.append(q)
  for j,client in enumerate(clients):
   client.evaluate('j=>{e.teleportOnFoot([-210-j*1.45,-77.8,-157.4+j*1.28],1.57);e.input.alignCameraTo(1.4,-.22)}',j)
  count='[...e.remotePlayers.entries.values()].filter(r=>r.root.visible&&Math.hypot(r.state.position[0]+210,r.state.position[1]+78,r.state.position[2]+155)<8).length'
  for client in clients:client.wait_for_function(count+'===3',timeout=15000)
  before=[client.evaluate(count) for client in clients]
  shot('four')
  clients.pop().close()
  p.wait_for_function(count+'===2',timeout=15000)
  after=ev(count)
  print('四人会合及退出',before,after)
  (out/'group.json').write_text(json.dumps([before,after,errors]))
 elif mode=='shuttle':
  checks=[]
  def interact(point,goal):
   ev('p=>e.teleportOnFoot(p,1.57)',point)
   p.wait_for_timeout(850)
   p.keyboard.press('f');p.wait_for_timeout(1600)
   actual=ev('e.player.getPosition()')
   checks.append([point,goal,actual])
   print(checks[-1],flush=True)
   shot('stop'+str(len(checks)))
   assert math.dist(actual,goal)<1
  interact([-129,.2,-34],[-210,-78,-155])
  assert ev('views')==1
  interact([-210,-77.8,-155],[-116,0,-34])
  interact([104,-13.7,-159],[-116,0,-34])
  interact([-149,-80.8,-113],[-116,0,-34])
  (out/'links.json').write_text(json.dumps(checks))
 elif mode=='friends':
  q=b.new_page(viewport=dict(width=960,height=540))
  q.goto(f'http://127.0.0.1:{port}/?world=world-gulongshan&skipOnboarding=1&stop=falls',wait_until='domcontentloaded')
  q.wait_for_function('window.__guanglvM5?.getStoreSnapshot().isReady&&window.__guanglvEngine?.currentWorld?.tongling',timeout=35000)
  q.evaluate('()=>{window.e=__guanglvEngine}')
  print('观瀑直达',q.evaluate('e.player.getPosition()'))
  for name,a,c in [('deck',[-210,-77.8,-155,1.39,-.25],[-216,-78,-153.7,2,.05]),('window',[-470,-85.5,-158,-1.57,.05],[-442,-85,-179.1,1,.1])]:
   for client,pose in [(p,a),(q,c)]:
    client.evaluate('([x,y,z,r,h])=>{e.teleportOnFoot([x,y,z],r);e.input.alignCameraTo(r,h)}',pose)
   for client,pose in [(p,c),(q,a)]:
    client.wait_for_function('([x,y,z])=>[...e.remotePlayers.entries.values()].some(r=>r.root.visible&&Math.hypot(r.state.position[0]-x,r.state.position[1]-y,r.state.position[2]-z)<3)',arg=pose,timeout=9000)
   p.wait_for_timeout(1000)
   shot(name)
   print(name,'双向同步',flush=True)
  q.close()
 elif mode=='photos':
  ev("window.ferns=0;addEventListener('tongling-fern-found',()=>ferns++)")
  for i in [15,16,17,18,19,20,21,1,2,3]:
   x,y,z,s=rows[i];u,_,v,_=rows[i+1]
   for delta in [0,.38,-.38]:
    a=math.atan2(x-u,z-v)+delta
    ev('([x,y,z,a])=>{e.teleportOnFoot([x,y+.2,z],a);e.input.alignCameraTo(a,-.21)}',[x,y,z,a])
    p.wait_for_timeout(570)
    ev("dispatchEvent(new Event('tongling-photo'))")
    if ev('ferns'):
     ev('ferns=0')
     p.keyboard.press('p');p.wait_for_timeout(500)
     p.keyboard.press('Enter');p.wait_for_timeout(800)
     print('摄影实拍',i,delta,ev('[ferns,e.camera.position.toArray()]'))
     shot('fern')
     if ev('ferns'):break
     p.keyboard.press('p')
   if ev('ferns'):break
  assert ev('ferns')
 elif mode in ('views','night','sample'):
  if mode=='night':ev("e.updateEnvironment({timeMode:'paused',timeHours:21,weatherMode:'manual',weather:'storm'})")
  shots=[0,4,9,11,15,17,22,25,27,29,31,34,36,38,40,42,45,48,53,56] if mode=='views' else [4,11,15,22,27,29,36,40,45,48]
  stats={}
  for i in shots:
   x,y,z,s=rows[i];u,_,v,_=rows[min(i+1,56)]
   a,h={29:(1.39,-.25),31:(1.47,-.22),34:(1.29,-.22),36:(1.06,-.19),38:(.31,-.14),40:(-1.57,.05),42:(-2.2,.05),56:(-1.57,.06)}.get(i,(math.atan2(x-u,z-v),.13))
   ev('([x,y,z,a,h])=>{e.teleportOnFoot([x,y+.2,z],a);e.input.alignCameraTo(a,h)}',[x,y,z,a,h])
   p.wait_for_timeout(1550 if i==29 else 760);shot(i)
   pos=ev('[e.player.getPosition(),framesGL.at(-1)[1],views]')
   print(i,pos,flush=True)
   assert math.dist(pos[0],[x,y,z])<1.3
   stats[i]=dict(pose=pos)
   if mode=='sample':
    ev('framesGL.length=0');p.wait_for_timeout(30000)
    f=ev('framesGL')
    d=sorted(y[0]-x[0] for x,y in zip(f,f[1:]))
    low=d[-max(1,len(d)//100):]
    stats[i].update(fps=1000*len(d)/sum(d),low=1000*len(low)/sum(low),p99=d[int(len(d)*.99)],peak=max(d),calls=max(x[1] for x in f),over=[sum(t>k for t in d) for k in [16.7,33.3,50]])
   (out/'views.json').write_text(json.dumps(stats,indent=2))
 else:
  if 'wet' in mode:ev("e.updateEnvironment({timeMode:'paused',timeHours:21,weatherMode:'manual',weather:'storm'})")
  if 'reverse' in mode:
   rows.reverse()
   ev('e.teleportOnFoot([-149,-80.8,-113],2.7)');p.wait_for_timeout(650)
  p.keyboard.down('Shift');p.keyboard.down('w')
  ev('window.tasks=[];new PerformanceObserver(l=>l.getEntries().forEach(t=>tasks.push([t.startTime,t.duration]))).observe({type:"longtask"});framesGL.length=0;window.tr=[];window.jumps=[];window.pos=e.player.getPosition()')
  result=ev("""async rows=>{
   for(const [x,y,z,s] of rows){
    let best=1e6,last=performance.now()
    while(true){
     await new Promise(requestAnimationFrame)
     const [u,v,w]=e.player.getPosition(),d=Math.hypot(x-u,z-w)
     if(Math.hypot(u-pos[0],v-pos[1],w-pos[2])>1.5)jumps.push([s,pos,[u,v,w]])
     pos=[u,v,w]
     if(d<.55){tr.push([performance.now(),s,u,v,w]);break}
     if(d<best-.1){best=d;last=performance.now()}
     if(performance.now()-last>2000||Math.abs(v-y)>15)return [s,u,v,w]
     e.input.alignCameraTo(Math.atan2(u-x,w-z))
    }
   }
   return null
  }""",rows)
  p.keyboard.up('w');p.keyboard.up('Shift')
  f,tr,jumps=ev('[framesGL,tr,jumps]')
  shot('end')
  d=sorted(y[0]-x[0] for x,y in zip(f,f[1:]))
  low=d[-max(1,len(d)//100):]
  stats=dict(ready=ready,seconds=sum(d)/1000,fps=1000*len(d)/sum(d),low=1000*len(low)/sum(low),p99=d[int(len(d)*.99)],peak=max(d),calls=max(x[1] for x in f),over=[sum(t>k for t in d) for k in [16.7,33.3,50]])
  print(result,stats,len(tr),jumps[:2],flush=True)
  p.wait_for_timeout(500)
  if not result and 'reverse' not in mode:
   p.keyboard.press('f');p.wait_for_timeout(900)
  exitPos=ev('e.player.getPosition()')
  print(exitPos)
  (out/'trip.json').write_text(json.dumps(dict(stats=stats,track=tr,jumps=jumps,stop=result,exit=exitPos,errors=errors,frames=f,tasks=ev("tasks"),views=ev("views"))))
  assert not result and not jumps and len(tr)==57
 print(errors[:3])
 assert not errors
