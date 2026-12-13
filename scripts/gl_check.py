"""在本地构建预览中按完整帧记录渲染开销。"""
import sys,json,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
out=Path(sys.argv[1])
out.mkdir(exist_ok=True,parents=True)
mode=sys.argv[2]
seconds=float(sys.argv[3])
hook="""()=>{
window.e=window.__guanglvEngine
e.updateEnvironment({timeMode:'paused',timeHours:10,weatherMode:'manual',weather:'clear'})
let r=e.renderer, pipe=e.renderPipeline, render=pipe.render, direct=r.renderBufferDirect
window.framesGL=[]
let counts={}, n=0, shadow=0,main=0
r.renderBufferDirect=function(cam,scene,geo,mat,obj,...rest){
 let before=r.info.render.calls
 let result=direct.call(this,cam,scene,geo,mat,obj,...rest)
 let delta=r.info.render.calls-before
 let root=obj;while(root.parent && root.parent!==e.worldScene)root=root.parent
 let key=root.name||root.type+'_'+root.id
 counts[key]=(counts[key]||0)+delta
 n+=delta
 if(mat.isMeshDepthMaterial||mat.isMeshDistanceMaterial) shadow+=delta
 else if(cam===e.camera)main+=delta
 return result
}
pipe.render=function(...a){
 n=main=shadow=0; counts={}
 let t=performance.now();render.apply(this,a)
 framesGL.push([t,n,main,shadow,n-main-shadow,r.info.render.calls])
 window.distribution=counts
}
let gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
return [ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),r.domElement.width,r.domElement.height,pipe.getQualityTier()]
}"""
report={}
errors=[]
def shot(name):
    page.screenshot(path=out/(name+'.png'))
    im=Image.open(out/(name+'.png'))
    im.thumbnail((800,500))
    im.save(out/(name+'.jpg'))
def sample(name):
    page.wait_for_timeout(2000)
    shot(name)
    page.evaluate("framesGL.length=0")
    page.wait_for_timeout((seconds if mode!="final" or name[5:] in ["Tunnel","Bridge","Pier","Forest","Pool","Cave","Dark","Fall"] else 2)*1000)
    frames,dist,pose,mem=page.evaluate("[framesGL,distribution,e.getLocalPosePacket(),e.renderer.info.memory]")
    dt=sorted([b[0]-a[0] for a,b in zip(frames,frames[1:])], reverse=True)
    def fps(seq):return round(1000*len(seq)/sum(seq),2)
    report[name]=dict(fps=fps(dt),low=fps(dt[:max(1,len(dt)//100)]),maximum=list(map(max,zip(*frames)))[1:],mean=[round(sum(v)/len(v),1) for v in list(zip(*frames))[1:]],pose=pose,memory=mem,distribution=dist)
    print(name,report[name]["fps"],report[name]["low"],report[name]["maximum"],flush=True)
    (out/(mode+'.json')).write_text(json.dumps([report,errors],ensure_ascii=False,indent=2),encoding='utf8')
def boot(world):
    global page
    page=browser.new_page(viewport=(dict(width=390,height=844) if mode=='mobile' else dict(width=1920,height=1080)),device_scale_factor=1,is_mobile=mode=='mobile',has_touch=mode=='mobile',**({'record_video_dir':str(out),'record_video_size':dict(width=1280,height=720)} if mode=='record' else {}))
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    page.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
    page.add_init_script("""window.timeline=[];let previous='',count=0;
if(location.search.includes('profileStart')){
 const proto=WebGL2RenderingContext.prototype
 for(const key of Object.getOwnPropertyNames(proto).filter(k=>k!='constructor'&&typeof Object.getOwnPropertyDescriptor(proto,k)?.value==='function')){
  const orig=proto[key]
  proto[key]=function(...args){const t=performance.now(); const result=orig.apply(this,args);const cost=performance.now()-t;if(cost>20)timeline.push([key,t,cost]);return result}
 }
}
function monitor(){
  const e=window.__guanglvEngine
  if(e && location.search.includes('profileStart')&&!e.timing){
    e.timing=true
    const r=e.renderer
    for(const [obj,k] of [[r,'compile'],[r,'render'],[e.renderPipeline,'render'],[e.styleUnifier,'updateFrame']]){
      const raw=obj[k];obj[k]=function(...args){const t=performance.now();const v=raw.apply(this,args);if(performance.now()-t>30)timeline.push([obj===r?'renderer':k,k,t,performance.now()-t]);return v}
    }
  }
  const s=[!!e,e?.getCurrentWorldMeta()?.id,window.__guanglvM5?.getStoreSnapshot().isReady]
  if(s.join()!=previous||s[2])timeline.push([performance.now(),...s])
  previous=s.join()
  if(!s[2]||count++<4)requestAnimationFrame(monitor)
}
requestAnimationFrame(monitor)
new PerformanceObserver(list=>{for(const item of list.getEntries())timeline.push(['长任务',item.startTime,item.duration])}).observe({type:'longtask',buffered:true})""")
    if mode=='multi' and 'mobile-60' in world:
        page.add_init_script("""const original=window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame=fn=>setTimeout(()=>original(fn),48)""")
    start=time.monotonic()
    page.goto('http://127.0.0.1:'+os.getenv('GL_PORT','5299')+'/?skipOnboarding=1&world=world-'+world,wait_until='domcontentloaded')
    page.wait_for_function("window.__guanglvEngine?.getCurrentWorldMeta()?.id==='world-"+world.split('&')[0]+"'")
    page.wait_for_function("window.__guanglvM5?.getStoreSnapshot().isReady")
    report[world]=[time.monotonic()-start,page.evaluate(hook),browser.version]
    print(report[world],flush=True)
    page.wait_for_timeout(350)
    print(page.evaluate("timeline.slice(0,65)"),flush=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True,args=['--ignore-gpu-blocklist','--enable-webgl','--use-gl=angle'])
    if mode=='audit':
        boot('gulongshan')
        page.evaluate("""()=>{
          const gl=e.renderer.getContext()
          window.submits=0
          for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
            const orig=gl[k]
            gl[k]=function(...args){++submits;return orig.apply(this,args)}
          }
          const pipe=e.renderPipeline,render=pipe.render
          window.checks=[]
          pipe.render=function(...a){submits=0;render.apply(this,a);checks.push([submits,framesGL.at(-1)[1]])}
        }""")
        for pos in [[31,.3,72],[6,6.7,-61],[19.5,-5.25,12]]:
            page.evaluate("p=>e.teleportOnFoot(p,0)",pos)
            page.wait_for_timeout(1500)
        print(page.evaluate("[checks.length,checks.filter(([a,b])=>a!==b).length,checks.at(-1)]"))
    if mode in ('stage','light','ride','physics','continuity'):
        boot('gulongshan&stop=launch')
        page.wait_for_timeout(850)
        if mode=='stage':
            shot('pier')
        page.keyboard.press('f')
        page.wait_for_timeout(550)
        page.evaluate('''()=>{
          window.boat=e.currentWorld.rafting
          window.canyon=e.currentWorld.canyon
          window.len=canyon.totalLengthM
          window.jump=m=>boat.jumpProgress((m-11)/(len-43))
          window.ctrl=boat.update.bind(boat)
        }''')
        assert page.evaluate('boat.isActive()')
        if mode=='continuity':
            runs=page.evaluate("""()=>{
              const input=e.latestInputState
              e.latestInputState={...input,steer:0,throttle:1,boost:false,handbrake:false}
              const runs=[]
              for(const hz of [60,120,144]){
                jump(11)
                let m=11, repeats=0
                const peaks=[58,138,211,301,343,407,615].map(at=>({at,step:0,frames:0}))
                const prev=e.camera.position.clone()
                for(let i=0;i<hz*120 && m< len-32.01;i++){
                  ctrl(1/hz)
                  const next=canyon.wake.y*len
                  if(next===m && m>15) repeats++
                  m=next
                  for(const p of peaks)if(Math.abs(m-p.at)<3){
                    p.frames++
                    p.step=Math.max(p.step,prev.distanceTo(e.camera.position))
                  }
                  prev.copy(e.camera.position)
                }
                runs.push({hz,m,repeats,peaks})
              }
              e.latestInputState=input
              return runs
            }""")
            (out/'continuity.json').write_text(json.dumps(runs))
            for r in runs:
                print(r['hz'],r['repeats'],[round(p['step'],3) for p in r['peaks']])
            assert all(r['m']>679 and not r['repeats'] and
                       all(p['frames'] and p['step']*r['hz']<35 for p in r['peaks']) for r in runs)
        if mode=='stage':
            for m in [11,46,70,110,150,224,288,306,322,340,370,422,490,553,610,651,676]:
                page.evaluate("m=>jump(m)",m)
                page.wait_for_timeout(510)
                shot('m'+str(m))
                print(m,flush=True)
        if mode=='light':
            for name,h,w in [('dawn',7,'clear'),('sunset',17.7,'clear'),('night',22,'clear'),('storm',12,'storm')]:
                page.evaluate("([timeHours,weather])=>{e.updateEnvironment({timeMode:'paused',timeHours,weatherMode:'manual',weather});jump(16)}",[h,w])
                page.wait_for_timeout(1200)
                shot(name)
                page.evaluate('jump(312)')
                page.wait_for_timeout(700)
                shot(name+'Lake')
        if mode=='ride':
            page.evaluate('''()=>{
              jump(11)
              window.track=[]
              const original=e.input.sample.bind(e.input)
              const gates=[[35,-1.6],[128,2.5],[159,-2.6],[189,2.4],[432,2.6],[458,-2.5],[486,2.7],[511,-2.2],[554,2.5],[581,-2.6],[609,2.2]]
              let prev=0
              e.input.sample=function(...args){
                const input=original(...args), m=canyon.wake.y*len, x=canyon.wake.x
                const gate=gates.find(([s])=>s>m)
                let goal=gate&&gate[0]-m<16?gate[1]:0
                if(m>=58 && m<124)goal=-4.8
                const steer=Math.max(-1,Math.min(1,(goal-x)*.42-(x-prev)*28))
                prev=x
                return {...input,steer,throttle:1,boost:m>380&&m<403,handbrake:m>566&&m<574}
              }
              window.store=__guanglvM5.getStoreSnapshot
              framesGL.length=0
              window.timer=setInterval(()=>{const r=store().rafting;track.push([performance.now(),r.metres,r.speedKmh,r.score,r.collisionCount,r.boostReadyPct])},200)
            }''')
            page.wait_for_function('store().rafting.finished',timeout=150000)
            frames,track,hud=page.evaluate('()=>{clearInterval(timer);return [framesGL,track,store().rafting]}')
            dt=sorted([b[0]-a[0] for a,b in zip(frames,frames[1:])],reverse=True)
            perf=dict(fps=round(len(dt)*1000/sum(dt),2),low=round(1000*max(1,len(dt)//100)/sum(dt[:max(1,len(dt)//100)]),2),maxMs=round(dt[0],2),calls=max(f[1] for f in frames))
            print(perf,hud,flush=True)
            (out/'trip.json').write_text(json.dumps([perf,hud,track,errors],ensure_ascii=False),encoding='utf8')
            assert hud['score']>=4 and max(r[2] for r in track)>40
            shot('finish')
            page.get_by_text('上岸',exact=True).first.click()
            page.wait_for_timeout(1200)
            assert not page.evaluate('boat.isActive()')
            shot('walk')

        if mode=='physics':
            result=page.evaluate('''()=>{
              const input=e.latestInputState
              const runs=[]
              for(const k of ['free','left','auto','sprint','stop']){
                jump(11)
                boat.setMode(k==='auto'?'relaxed':'fun')
                let m=11,hold=0,track=[],top=0
                for(let i=0;i<18000&&m<len-32.01;i++){
                  let steer=k==='left'&&m>59&&m<74?-1:0
                  let throttle=k==='stop'&&m>99&&hold<100?-1:hold>=100||k==='sprint'||k==='left'?1:0
                  e.latestInputState={...input,steer,throttle,boost:k==='sprint'&&i%900<170,handbrake:false}
                  ctrl(1/60)
                  let next=canyon.wake.y*len
                  top=Math.max(top,(next-m)*60)
                  m=next
                  if(e.getLocalPosePacket().raft.moored)hold++
                  if(i%15===0)track.push([i/60,+m.toFixed(2),+canyon.wake.x.toFixed(2)])
                }
                runs.push({k,m,hold,top,track})
              }
              e.latestInputState=input
              return runs
            }''')
            (out/'physics.json').write_text(json.dumps(result))
            for row in result:
                print(row['k'],row['m'],row['hold'],row['top'],row['track'][-1],next((v for v in row['track'] if v[1]>=96),None))
            assert all(row['m']>679 for row in result)
            assert result[-1]['hold']>=100
            lanes=[next(v[2] for v in r['track'] if v[1]>=96) for r in result]
            assert lanes[1]<-3 and lanes[0]>3 and lanes[2]>3
            assert result[3]['track'][-1][0]<result[0]['track'][-1][0]
    if mode=='revision':
        boot('gulongshan')
        for weather in ['clear','storm']:
            page.evaluate("w=>e.updateEnvironment({weatherMode:'manual',weather:w})",weather)
            for name,pos,yaw,pitch in [
                ('West',[-57,.4,58],1.57,.22),('Turn',[-104,.4,16],.2,.14),
                ('Park',[-103,.4,-24],1.21,.22),('Exit',[-120,.4,-39],-1.91,.2),
                ('Gate',[-137,.2,-34],1.57,.12),('Forest',[-166,-2,-34],0,.13),
                ('Bend',[-171,-11,-110],1.57,.08)]:
                if weather=='storm' and name in ['West','Turn','Park','Exit']:continue
                page.evaluate("([p,y,a])=>{e.teleportOnFoot(p,y);e.input.alignCameraTo(y,a)}",[pos,yaw,pitch])
                sample(weather+name)
    if mode=='shore':
        boot('gulongshan')
        page.wait_for_timeout(1000)
        samples=page.evaluate('''()=>{
          let bad=[]
          for(let z=-43;z<=23;z++)for(const d of [-4,0,4]){
            const x=56-9*Math.sin(Math.PI*Math.min(1,(z+52)/52))**2+d
            const y=1-e.worldPhysics.castGroundRay([x,1,z],2)
            if(Math.abs(y-.14)>.015||e.currentWorld.querySurface([x,y,z])==='grass')bad.push([x,y,z])
          }
          return bad
        }''')
        print('异常路面',samples,flush=True)
        for name,pos,yaw in [('road',[55,.34,17],.17),('rim',[47,.34,-22],-.15),('cross',[6,6.8,-61],0),('deck',[22,-5.25,12],.93),('arrival',[95,-13.6,-159],2.4)]:
            page.evaluate("([p,y])=>{e.teleportOnFoot(p,y);e.input.alignCameraTo(y,.18)}",[pos,yaw])
            sample(name)
        assert not samples
    if mode=='landing':
        boot('gulongshan')
        page.wait_for_timeout(950)
        checks=page.evaluate('''()=>{
          const points=[]
          for(const d of [-4,0,4]){
            function probe(x,z){
              const y=1-e.worldPhysics.castGroundRay([x,1,z],2)
              points.push([x,z,y,e.currentWorld.querySurface([x,y,z])])
            }
            for(let x=-55;x>=-88;x--)probe(x,58+d)
            for(let i=0;i<=32;i++){
              const a=i*Math.PI/64
              probe(-88-(16+d)*Math.sin(a),42+(16+d)*Math.cos(a))
              probe(-88-(16+d)*Math.cos(a),-36-(16+d)*Math.sin(a))
            }
            for(let z=42;z>=-36;z--)probe(-104-d,z)
            for(let x=-88;x<=-64;x++)probe(x,-52-d)
          }
          return points
        }''')
        (out/'ground.json').write_text(json.dumps(checks))
        bad=[r for r in checks if abs(r[2]-.14)>.01 or r[3]!='asphalt']
        print('路面采样',len(checks),bad[:6],flush=True)
        assert not bad
        page.evaluate("()=>{if(e.activeVehicle)e.exitCurrentVehicle();e.enterVehicle(e.worldVehicles.find(v=>v.kind==='suv'))}")
        for x,yaw,goal in [(-89,-1.570796,-39),(-39,1.570796,-88)]:
            page.evaluate('([x,a])=>{e.vehicle.teleport([x,x<-64?.32:4.8,-52],a);e.input.alignCameraTo(a)}',[x,yaw])
            page.wait_for_timeout(800)
            shot('bridge'+str(x))
            page.keyboard.down('w')
            page.wait_for_function("g=>g<-64?e.vehicle.getPosition()[0]<g:e.vehicle.getPosition()[0]>g",arg=goal,timeout=13000)
            page.keyboard.up('w')
            print('桥头',page.evaluate("e.vehicle.getPosition()"))
    if mode=='overview':
        boot('gulongshan')
        page.evaluate('''()=>{
          e.teleportOnFoot([-104,.4,8],0)
          const pipe=e.renderPipeline,draw=pipe.render
          window.view=[-90,117,5]
          pipe.render=function(...args){
            e.camera.position.set(...view)
            e.camera.rotation.set(-Math.PI/2,0,0,'YXZ')
            e.camera.updateMatrixWorld()
            return draw.apply(this,args)
          }
        }''')
        for name,view in [('overview',[-90,117,5]),('landing',[-87,58,-40]),('junction',[-87,58,49])]:
            page.evaluate("v=>window.view=v",view)
            page.wait_for_timeout(1100)
            shot(name)
    if mode=='feedback':
        boot('gulongshan')
        def place(pos,yaw,pitch=.16):
            page.evaluate("([p,y,a])=>{e.teleportOnFoot(p,y);e.input.alignCameraTo(y,a)}",[pos,yaw,pitch])
            page.wait_for_timeout(600)
        def move(key,ms):
            page.keyboard.down(key)
            page.wait_for_timeout(ms)
            page.keyboard.up(key)
            page.wait_for_timeout(160)
        page.evaluate("e.updateEnvironment({timeMode:'paused',timeHours:10,weatherMode:'manual',weather:'storm'})")
        place([-19,.3,64],1.571,-.12)
        shot('center')
        for i,(x,z,yaw) in enumerate([(-22,56,1.57),(-22,68,1.57),(20,42,-1.57)]):
            place([x+(.68 if x<0 else -.68),.32,z+.84],yaw)
            page.keyboard.press('c')
            page.wait_for_timeout(700)
            page.evaluate('e.input.alignCameraTo(.46,.12)')
            page.wait_for_timeout(500)
            print('坐下',page.evaluate('[e.seatSystem.isSeated(),e.player.root.position.toArray(),e.player.root.rotation.y]'),flush=True)
            assert page.evaluate("e.seatSystem.isSeated()")
            shot('bench'+str(i))
            page.keyboard.press('c')
            page.wait_for_timeout(500)
            assert not page.evaluate("e.seatSystem.isSeated()")
            print('起身',page.evaluate('[e.seatSystem.isSeated(),e.player.getPosition()]'),flush=True)
        place([-65,.3,64],-2.51,-.24)
        shot('sign')
        place([56,.3,-42],-1.57,-.12)
        shot('bridge-sign')
        place([-121,.3,-28],1.12,.1)
        shot('parking')
        place([-120,.3,-37],2.05,.1)
        shot('parking2')
        place([-124,.25,-45],2.44,-.08)
        shot('cliff')
        place([-125,.3,-45],.23,-.06)
        shot('cliff-north')
        bound=page.evaluate("""()=>{
            const p=e.worldScene.getObjectByName('通灵·天坑层理与溪床').geometry.attributes.position
            let edge=-Infinity
            for(let i=0;i<p.count;i++){
                if(p.getZ(i)<-15 && p.getZ(i)>-110 && p.getY(i)>.1 && p.getY(i)<4)
                    edge=Math.max(edge,p.getX(i))
            }
            return edge
        }""")
        print('入口近地崖壁最东侧',bound,flush=True)
        assert bound < -126
        place([-124,.25,-23],.25,.08)
        shot('north')
        page.evaluate("e.updateEnvironment({timeMode:'paused',timeHours:10,weatherMode:'manual',weather:'clear'})")
        def camera(name):
            page.keyboard.press('p')
            page.wait_for_timeout(400)
            def pos():return page.evaluate('e.camera.position.toArray()')
            path=[pos()]
            for key,ms in [('d',160),('q',90),('e',100),('c',100),('w',160)]:
                move(key,ms)
                path.append(pos())
            print(name,path,flush=True)
            assert abs(path[1][1]-path[0][1])<.001 and abs(path[5][1]-path[4][1])<.001
            assert path[2][1]<path[1][1] and path[3][1]>path[2][1] and path[4][1]<path[3][1]
            shot(name)
            page.keyboard.press('p')
            page.wait_for_timeout(350)
        place([-121,.3,-59],-.17)
        camera('grass')
        place([-184,-11.2,-108],.4)
        camera('pool')
        place([19.5,-5.25,12],1.57)
        camera('pier')
        page.keyboard.press('f')
        page.wait_for_timeout(650)
        page.evaluate("e.sendWorldCommand('rafting-jump-progress',{t:.52})")
        page.wait_for_timeout(600)
        camera('boat')
    if mode=='tti':
        for i in range(2):
            boot('gulongshan&profileStart=1')
            page.keyboard.down('w')
            page.wait_for_timeout(500)
            print(page.evaluate("[e.getLocalPosePacket(),e.renderer.info.programs.length]"),flush=True)
            page.close()
    if mode=='base':
        boot('hub-port')
        sample('hub')
        page.close()
        boot('gulongshan')
        sample('oldPier')
        page.keyboard.press('f')
        sample('oldRiver')
        page.evaluate("e.sendWorldCommand('rafting-exit',{landing:'launch'});e.teleportOnFoot([6,6.7,-55],0)")
        sample('oldBridge')
    if mode in ('gray','final'):
        boot('gulongshan')
        sample(mode+'Arrival')
        page.keyboard.press('f')
        page.wait_for_timeout(500)
        page.keyboard.down('w')
        page.wait_for_timeout(1750)
        page.keyboard.up('w')
        shot(mode+'Drive')
        print(page.evaluate("e.getLocalPosePacket()"),flush=True)
        page.keyboard.press('f')
        for name,pos,yaw in [('Tunnel',[0,.4,146],0),('Square',[0,.4,83],0),('Bridge',[6,6.7,-61],0),('Pier',[22.5,-5.4,12],1.57),('Forest',[-284,-54.8,-73],1.57),('Pool',[-210,-77.8,-155],1.39)]:
            page.evaluate("([p,y])=>e.teleportOnFoot(p,y)",[pos,yaw])
            sample(mode+name)
        page.evaluate("e.teleportOnFoot([22.5,-5.4,12],1.57)")
        page.wait_for_timeout(700)
        page.keyboard.press('f')
        page.wait_for_function('__guanglvM5.getStoreSnapshot().rafting.active',timeout=5000)
        for name,t in [('River',.016),('Cave',.29),('Cross',.081),('Dark',.53),('Fall',.955)]:
            page.evaluate("t=>e.sendWorldCommand('rafting-jump-progress',{t})",t)
            if mode=='final':
                page.wait_for_timeout(600)
                page.evaluate("""()=>{const boat=e.currentWorld.rafting;window.tick=boat.update;boat.update=()=>tick(0);
                if(e.getLocalPosePacket().raft && e.getLocalPosePacket().position[1]<-10 && e.getLocalPosePacket().position[1]>-13)e.input.alignCameraTo(Math.PI)}""")
            sample(mode+name)
            if mode=='final':page.evaluate("e.currentWorld.rafting.update=tick")
        page.evaluate("e.sendWorldCommand('rafting-exit',{landing:'finish'})")
        sample(mode+'PierEnd')
    if mode=='switch':
        boot('gulongshan')
        page.wait_for_timeout(1000)
        history=[]
        for i in range(5):
            for target in ['world-hub-port','world-gulongshan']:
                page.evaluate("id=>{window.lastPhysics=e.worldPhysics;return e.travelTo(id)}",target)
                page.wait_for_function("id=>!e.transitions.isBusy()&&e.getCurrentWorldMeta()?.id===id",arg=target,timeout=26000)
                page.wait_for_timeout(1350)
                hist=page.evaluate("""()=>[e.getCurrentWorldMeta().id,e.renderer.info.memory,lastPhysics.disposed,e.worldPhysics.world.bodies.len(),e.worldPhysics.world.colliders.len(),e.controlMode,e.getLocalPosePacket().position,e.hornListeners.size,e.worldQualityListeners.size,e.worldEnvironmentListeners.size]""")
                history.append(hist)
                if i==0:shot('return'+target)
                print(hist,flush=True)
                (out/'switch.json').write_text(json.dumps([history,errors],indent=2),encoding='utf8')
    if mode=='mobile':
        boot('gulongshan&stop=launch')
        sample('phonePier')
        page.keyboard.press('f')
        page.wait_for_timeout(750)
        page.evaluate("window.paddles=[];window.addEventListener('gulong-paddle',ev=>paddles.push(ev.detail))")
        for key in ['左','右','划桨','反桨','稳','冲','坐姿','跟拍','观光漂流','自己掌舵']:
            page.get_by_text(key,exact=True).first.tap(timeout=3500)
            page.wait_for_timeout(180)
        print('触屏',page.evaluate("paddles"),flush=True)
        sample('phoneRaft')
        print(page.evaluate("[document.documentElement.scrollWidth,innerWidth]"))
    if mode=='record' or mode=='routes':
        boot('gulongshan')
        p=page
        p.evaluate('window.events=[]; for(const k of ["tongling-fern-found","tongling-view"])window.addEventListener(k,()=>events.push(k));window.store=__guanglvM5.getStoreSnapshot')
        def pose():
            return p.evaluate("e.getLocalPosePacket()")
        def wait(ms):
            p.wait_for_timeout(ms)
        def hold(key,ms):
            p.keyboard.down(key)
            wait(ms)
            p.keyboard.up(key)
        def walk(points):
            p.keyboard.down("Shift")
            p.keyboard.down("w")
            result=p.evaluate("""async points=>{
                const path=[]
                for(const [x,z] of points){
                    const start=performance.now()
                    while(true){
                        await new Promise(requestAnimationFrame)
                        const [px,y,pz]=e.player.getPosition()
                        if(Math.hypot(px-x,pz-z)<.45){path.push([px,y,pz]);break}
                        if(performance.now()-start>12000||y< -16)return {fail:[px,y,pz],target:[x,z],path}
                        e.input.alignCameraTo(Math.atan2(px-x,pz-z))
                    }
                }
                return {path,events}
            }""",points)
            p.keyboard.up("w")
            p.keyboard.up("Shift")
            print(result,flush=True)
            assert 'fail' not in result, result
            wait(420)
        wait(1400)
        p.keyboard.press('f')
        wait(750)
        print('上车',pose(),flush=True)
        for x,yaw,goal in [(56,1.570796,-65),(-89,-1.570796,52)]:
            p.evaluate('([x,a])=>{e.vehicle.teleport([x,.32,-52],a);e.input.alignCameraTo(a)}',[x,yaw])
            wait(800)
            p.keyboard.down('w')
            try:
                p.wait_for_function("([x,g])=>{let cx=e.vehicle.getPosition()[0];return x>0?cx<=g:cx>=g}",arg=[x,goal],timeout=13500)
            except Exception:raise RuntimeError('车辆未到目标')
            p.keyboard.up('w')
            print('过桥',pose(),flush=True)
            shot('drive'+str(x))
            hold('Space',700)
        p.keyboard.press('f')
        wait(500)
        p.evaluate("e.teleportOnFoot([6,6.7,-61],0)")
        wait(700)
        try:
            p.wait_for_function('e.currentWorld.ferries.some(v=>v.position.z< -74&&v.position.z> -81)',timeout=22000)
            shot('bridgeRaft')
        except Exception:raise RuntimeError('观景台未见艇')
        wait(2100)
        p.evaluate("e.teleportOnFoot([44,.3,12],1.57)")
        wait(500)
        walk([[20,12]])
        print('起漂台',pose(),flush=True)
        shot('walkPier')
        if mode=='routes':
            walk([[43,12]])
            p.evaluate("e.teleportOnFoot([-119,.3,-34],1.57)")
            wait(500)
            points=[[-119,-34],[-166,-34],[-166,-55],[-149,-55],[-149,-78],[-163,-78],[-163,-110],[-186,-110],[-186,-154],[-212,-154]]
            walk(points[1:]+points[-2::-1])
            p.evaluate("e.teleportOnFoot([41,.3,17],0)")
            wait(550)
            p.keyboard.press('f')
            wait(500)
            print('接驳取车',pose(),flush=True)
            p.keyboard.press('f')
            wait(600)
            print('重新上车',pose(),flush=True)
            p.evaluate("e.vehicle.teleport([-84,.3,89],Math.PI);e.input.alignCameraTo(Math.PI)")
            hold('w',3400)
            p.wait_for_function("e.getCurrentWorldMeta()?.id==='world-hub-port'&&!e.transitions.isBusy()",timeout=35000)
            wait(1200)
            shot('backToHub')
            print('返程',p.evaluate("e.getCurrentWorldMeta()?.id"),pose())
        else:
            p.keyboard.press('f')
            wait(950)
            if not p.evaluate("!!e.getLocalPosePacket().raft"):raise Exception('没有成功登艇')
            hold('w',3800)
            hold('a',700)
            hold('d',730)
            p.get_by_text('坐姿',exact=True).first.click()
            wait(2800)
            p.get_by_text('观光漂流',exact=True).first.click()
            wait(5200)
            p.get_by_text('跟拍',exact=True).first.click()
            p.wait_for_function('store().rafting.progressPct>7',timeout=80000)
            p.evaluate('e.input.alignCameraTo(0,.03)')
            wait(3200)
            shot('riverBridge')
            p.wait_for_function('store().rafting.progressPct>43',timeout=65000)
            if p.get_by_text('停泊',exact=True).count():
                p.get_by_text('停泊',exact=True).first.click()
                wait(900)
                p.evaluate("e.input.alignCameraTo(Math.PI,.03)")
                wait(1700)
                shot('lookBack')
                p.get_by_text('归正',exact=True).first.click()
                p.evaluate("window.dispatchEvent(new CustomEvent('gulong-paddle',{detail:{action:'berth'}}))")
            p.wait_for_function("store().rafting.progressPct>55",timeout=105000)
            p.evaluate("e.input.alignCameraTo(-.4,0)")
            wait(4000)
            p.evaluate("e.input.alignCameraTo(0,.24)")
            p.wait_for_function("store().rafting.finished",timeout=220000)
            print('全程漂流',p.evaluate("store().rafting"),flush=True)
            wait(1200)
            p.get_by_text('上岸',exact=True).first.click()
            wait(1600)
            walk([[104,-159]])
            p.keyboard.press('f')
            wait(1000)
            print('通灵入口',pose(),flush=True)
            walk([[-166,-34],[-166,-55],[-149,-55],[-149,-78],[-163,-78],[-163,-110],[-186,-110]])
            p.evaluate("e.input.alignCameraTo(.5,0)")
            wait(2900)
            walk([[-186,-154],[-202,-154]])
            p.evaluate("e.input.alignCameraTo(Math.PI)")
            wait(3400)
            print('到达',pose(),p.evaluate('store().economy.stamps'))
            video=p.video
            p.close()
            video.save_as(out/'trip.webm')

    if mode=='multi':
        pages=[]
        for i in range(4):
            boot('gulongshan&stop=launch'+('&quality=mobile-60' if i else ''))
            if i:page.set_viewport_size(dict(width=640,height=360))
            pages.append(page)
        for i,page in reversed(list(enumerate(pages))):
            page.keyboard.press('f')
            page.wait_for_timeout(300)
            page.evaluate("t=>e.sendWorldCommand('rafting-jump-progress',{t})",.204+.026*i)
            page.keyboard.down('w')
        page=pages[0]
        page.bring_to_front()
        page.evaluate("window.dispatchEvent(new CustomEvent('gulong-paddle',{detail:{action:'camera'}}))")
        page.wait_for_timeout(750)
        inspect="""Array.from(e.remotePlayers.entries.values(),v=>[v.state.raft,!!v.vehicleShell.getObjectByName('paddle'),v.root.position.toArray()])"""
        page.wait_for_function("Array.from(e.remotePlayers.entries.values()).filter(r=>r.state.raft&&r.vehicleShell.getObjectByName('paddle')).length>=3",timeout=10000)
        print(page.evaluate(inspect),flush=True)
        sample('fleet')
        print(page.evaluate(inspect),flush=True)
        for q in pages:q.keyboard.up('w')
        pages[1].evaluate("e.sendWorldCommand('rafting-exit',{landing:'launch'})")
        page.wait_for_function("Array.from(e.remotePlayers.entries.values()).filter(r=>r.state.raft).length===2",timeout=10000)
        print('离艇后',page.evaluate(inspect),flush=True)
    if mode=='rain':
        boot('gulongshan&stop=launch')
        page.evaluate("e.updateEnvironment({timeMode:'paused',timeHours:22,weatherMode:'manual',weather:'storm'})")
        page.keyboard.press('f')
        for name,t in [('open',.025),('covered',.53)]:
            page.evaluate("t=>e.sendWorldCommand('rafting-jump-progress',{t})",t)
            sample(name)
            print(page.evaluate("[e.worldScene.getObjectByName('guanglv-weather-fx')?.visible,e.getLocalPosePacket()]"))
    if mode=='fern':
        boot('gulongshan&stop=tongling')
        page.evaluate("window.found=false;window.addEventListener('tongling-fern-found',()=>found=true)")
        for x,z,angle in [(-166,-34,-.88),(-149,-55,.87),(-163,-78,.57),(-163,-90,.58),(-186,-110,2.1),(-186,-112,-1.0)]:
            page.evaluate("([x,z,a])=>e.teleportOnFoot([x,z<-85?-10:z<-65?-6.9:z<-48?-4.8:-2,z],a)",[x,z,angle])
            page.wait_for_timeout(680)
            page.keyboard.press('p')
            page.wait_for_timeout(350)
            page.evaluate("e.input.alignCameraTo("+str(angle)+",-.2)")
            page.wait_for_timeout(650)
            shot('fern'+str(x)+str(z))
            page.keyboard.press('Enter')
            page.wait_for_timeout(350)
            print(x,z,page.evaluate("[found,e.camera.position.toArray()]"),flush=True)
            if page.evaluate('found'):
                shot('fern')
                break
            page.keyboard.press('p')
            page.wait_for_timeout(250)
    if mode=='moving':
        boot('gulongshan')
        page.wait_for_timeout(900)
        page.evaluate('''()=>{
          if(e.activeVehicle)e.exitCurrentVehicle()
          e.enterVehicle(e.worldVehicles.find(v=>v.kind==='bus'))
          e.vehicle.teleport([-104,.32,40],0)
          e.input.alignCameraTo(0)
        }''')
        page.wait_for_timeout(900)
        page.keyboard.down('w')
        sample('bus')
        page.keyboard.up('w')
        print('行车终点',page.evaluate('e.vehicle.getPosition()'))
        page.evaluate("e.exitCurrentVehicle();e.sendWorldCommand('shuttle-to-launch')")
        page.wait_for_timeout(900)
        page.evaluate("e.sendWorldCommand('rafting-start');e.sendWorldCommand('rafting-jump-progress',{t:.058})")
        page.keyboard.down('w')
        seconds=27
        sample('passage')
        page.keyboard.up('w')
        m=page.evaluate("e.currentWorld.canyon.wake.y*e.currentWorld.canyon.totalLengthM")
        print('航行里程',m)
        assert m>102
    if mode=='west':
        boot('gulongshan')
        page.wait_for_timeout(900)
        for i,kind in enumerate(['suv','bus','escooter']):
            page.evaluate('k=>{if(e.activeVehicle)e.exitCurrentVehicle();e.enterVehicle(e.worldVehicles.find(v=>v.kind===k))}',kind)
            for z,yaw,goal in [(36,0,-20),(-25,3.141593,29)]:
                page.evaluate('([z,a])=>{e.vehicle.teleport([-104,.32,z],a);e.input.alignCameraTo(a)}',[z,yaw])
                page.wait_for_timeout(750)
                shot(kind+str(z))
                page.keyboard.down('w')
                page.wait_for_function('g=>{let [x,y,z]=e.vehicle.getPosition();return Math.abs(x+104)<5 && y>-.1 && (g<0?z<=g:z>=g)}',arg=goal,timeout=16000)
                page.keyboard.up('w')
                print(kind,page.evaluate("e.vehicle.getPosition()"),flush=True)
                page.keyboard.down('Space')
                page.wait_for_timeout(900)
                page.keyboard.up('Space')
            page.evaluate('i=>e.vehicle.teleport([-118.27+3.45*i,.32,-40],Math.PI)',i)
            page.wait_for_timeout(650)
            page.keyboard.down('s')
            page.wait_for_function('e.vehicle.getPosition()[2]<-42.5',timeout=6000)
            page.keyboard.up('s')
            page.evaluate('()=>e.exitCurrentVehicle()')
            page.wait_for_timeout(600)
            assert page.evaluate("!e.activeVehicle && e.player.getPosition()[1]>-1")
            page.evaluate("e.teleportOnFoot([-119,.3,-24],0)")
            page.wait_for_timeout(450)
            page.evaluate("e.sendWorldCommand('shuttle-to-car')")
            page.wait_for_timeout(600)
            assert page.evaluate("e.player.getPosition()[2]<-39")
            print('倒车、下车和取车通过',kind,flush=True)
    if mode=='fork':
        boot('gulongshan&stop=launch')
        page.keyboard.press('f')
        page.wait_for_timeout(600)
        paths=page.evaluate('''()=> {
          const {rafting:boat,canyon:c}=e.currentWorld, input=e.latestInputState
          const result=[]
          for(const k of ['free','fast','stop','auto']){
            boat.jumpProgress((20-11)/(c.totalLengthM-43))
            boat.setMode(k==='auto'?'relaxed':'fun')
            let m=20,hold=0,path=[]
            for(let i=0;i<11000&&m<150;i++){
              let steer=k==='fast'&&m>=62&&m<71?-1:0
              let throttle=k==='stop'&&m>99&&hold<120?-1:hold>=120?1:0
              e.latestInputState={...input,steer,throttle}
              boat.update(1/60)
              m=c.wake.y*c.totalLengthM
              const parked=e.getLocalPosePacket().raft.moored
              if(parked)hold++
              if(i%12===0)path.push([i/60,+m.toFixed(3),+c.wake.x.toFixed(3),parked])
            }
            result.push(path)
          }
          e.latestInputState=input
          return result
        }''')
        (out/'tracks.json').write_text(json.dumps(paths))
        for path in paths:
            print(next(row for row in path if row[1]>85),sum(r[-1] for r in path),path[-1])
            assert path[-1][1]>149 and all(abs(row[2])>2.8 for row in path if 87<row[1]<115)
        assert any(r[-1] for r in paths[2])
        assert [next(row[2]>0 for row in path if row[1]>85) for path in paths]==[True,False,True,True]
        for m in [68,87,106]:
            page.evaluate('m=>e.currentWorld.rafting.jumpProgress((m-11)/(e.currentWorld.canyon.totalLengthM-43))',m)
            sample('fork'+str(m))
    if mode=='bend':
        boot('gulongshan&stop=launch')
        page.keyboard.press('f')
        page.wait_for_timeout(500)
        data=page.evaluate("""()=>[0,1,2].map(k=>{
            const boat=e.currentWorld.rafting, start=e.latestInputState
            boat.jumpProgress(.123);boat.setMode('fun')
            let path=[],stopped=false,hold=0
            for(let i=0;i<2400;i++){
                let steer=k===1&&i<78?-1:k===2&&i<85?1:0
                let throttle=k===2&&i>=85&&!stopped?-1:stopped&&hold++>100?1:0
                e.latestInputState={...start,steer,throttle}
                boat.update(1/60)
                const packet=e.getLocalPosePacket()
                if(packet.raft.moored)stopped=true
                if(i%15===0)path.push([i/60,...packet.position,packet.raft.moored])
            }
            e.latestInputState=start
            return path
        })""")
        (out/'bend.json').write_text(json.dumps(data))
        for path in data:print(path[8],sum(int(a[-1]) for a in path),path[-1])
    print(errors)
    assert not errors,errors
    if mode=='final':
        assert report['gulongshan'][1][1:]==[1920,1080,'ultra']
        assert report['gulongshan'][0]<=6,report['gulongshan']
        for station in ('Tunnel','Bridge','Pier','Cave','Dark','Fall','Forest','Pool'):
            result=report['final'+station]
            assert result['fps']>=60 and result['low']>=45 and result['maximum'][0]<=125,(station,result)
    if mode=='switch':
        assert len(history)==10 and all(row[2] for row in history)
        for seq in [history[::2],history[1::2]]:
            assert len({tuple(row[3:5]) for row in seq})==1
            assert len({tuple(row[7:]) for row in seq})==1
            for key in ('geometries','textures'):
                values=[row[1][key] for row in seq]
                assert not all(a<b for a,b in zip(values,values[1:])),(key,values)
    if mode=='bend':
        assert data[2][8][-1] and not any(path[-1][-1] for path in data)
        assert len({round(path[8][1],1) for path in data})==3
    if mode=='fern':
        assert page.evaluate('found')
