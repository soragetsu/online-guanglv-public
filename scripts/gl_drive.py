"""双峡道路实机回归，按路段抽检或通过真实车辆输入连续行驶。"""
import sys, json, time
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path(sys.argv[1])
out.mkdir(exist_ok=True,parents=True)
mode=sys.argv[2]
kind=sys.argv[3] if len(sys.argv)>3 else 'bus'
if mode=='rideprobe':
    # 运行原始回归脚本，退出后按原始时间戳关联艇的最近里程样本。
    import runpy
    sys.argv[2:]=['ride','3']
    data=runpy.run_path(str(Path(__file__).with_name('gl_check.py')))
    frames=data['frames']
    track=data['track']
    intervals=sorted(q[0]-p[0] for p,q in zip(frames,frames[1:]))
    long_frames=[]
    for a,b in zip(frames,frames[1:]):
        ms=b[0]-a[0]
        if ms>16.7:
            sample=min(track,key=lambda item:abs(item[0]-a[0]))
            long_frames.append([round(ms,2),sample[1],a[1]])
    result=dict(p99=round(intervals[int(.99*len(intervals))],2),longFrames=long_frames,frames=frames)
    (out/'frames.json').write_text(json.dumps(result),encoding='utf8')
    print(data['perf'],result['p99'],long_frames)
    sys.exit(0)
# 复用漂流检查的完整帧计数钩子，不改动交接的脚本。
import ast
tree=ast.parse(Path(__file__).with_name('gl_check.py').read_text(encoding='utf8'))
hook=next(ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.Assign) and getattr(n.targets[0],'id','')=='hook')
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True,args=['--ignore-gpu-blocklist','--enable-webgl','--use-gl=angle'])
    page=b.new_page(viewport={'width':1920,'height':1080},device_scale_factor=1,**({'record_video_dir':str(out),'record_video_size':{'width':1280,'height':720}} if mode in ('video','backfilm') else {}))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    page.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
    t=time.monotonic()
    page.goto('http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1&roadAudit=1',wait_until='domcontentloaded')
    page.wait_for_function("window.__guanglvM5?.getStoreSnapshot().isReady && window.__guanglvEngine?.worldScene.getObjectByName('双峡山路')")
    print(time.monotonic()-t,page.evaluate(hook),flush=True)
    page.wait_for_timeout(1600)
    def shot(name):
        page.screenshot(path=out/(name+'.jpg'),quality=90)
    if mode=='walk':
        # 测试从镇口穿过商街、下到桥台、折回码头，沿途只操作键盘和视角。
        def walk(points):
            page.keyboard.down("Shift")
            page.keyboard.down("w")
            try:
                result=page.evaluate("""async points=>{
                    const trail=[]
                    for(const [x,z] of points){
                        let best=1e6,stamp=performance.now()
                        while(true){
                            await new Promise(requestAnimationFrame)
                            const [px,y,pz]=e.player.getPosition()
                            const d=Math.hypot(px-x,pz-z)
                            if(d<.46){trail.push([px,y,pz]);break}
                            if(d<best-.1){stamp=performance.now();best=d}
                            if(performance.now()-stamp>2200||y< -17)return {fail:[px,y,pz],target:[x,z],trail}
                            e.input.alignCameraTo(Math.atan2(px-x,pz-z))
                        }
                    }
                    return {trail}
                }""",points)
            finally:
                page.keyboard.up("w")
                page.keyboard.up("Shift")
            print(result,flush=True)
            if 'fail' in result:
                shot('blocked')
                raise RuntimeError('步道障碍')
            page.wait_for_timeout(500)
            return result['trail']
        report={}
        report['bridge']=walk([[0,41],[11,41],[23,41],[34,41],[40,40],[45,34],[46,12],[50,2],[47,-23],[46,-30],[35,-30],[24,-30],[24,-42]])
        page.evaluate('e.input.alignCameraTo(.7,.18)')
        page.wait_for_timeout(800)
        shot('underbridge')
        report['dock']=walk([[24,-30],[45,-30],[47,-17],[46,12],[37,12],[21,12]])
        shot('dock')
        page.keyboard.press('f')
        page.wait_for_timeout(850)
        assert page.evaluate('e.currentWorld.rafting.isActive()')
        page.evaluate("e.sendWorldCommand('rafting-exit',{landing:'launch'})")
        page.wait_for_timeout(850)
        report['car']=walk([[43,12],[41,17]])
        page.keyboard.press('f')
        page.wait_for_timeout(900)
        report['shuttle']=page.evaluate('e.getLocalPosePacket()')
        print(report['shuttle'],flush=True)
        shot('return')
        page.keyboard.press('f')
        page.wait_for_timeout(900)
        report['vehicle']=page.evaluate('e.getLocalPosePacket()')
        assert report['vehicle']['mode']=='driving'
        page.evaluate("e.vehicle.teleport([-84,.3,89],Math.PI);e.input.alignCameraTo(Math.PI)")
        page.keyboard.down('w')
        page.wait_for_timeout(3400)
        page.keyboard.up('w')
        page.wait_for_function("e.getCurrentWorldMeta()?.id==='world-hub-port'&&!e.transitions.isBusy()",timeout=35000)
        shot('hub')
        report['world']=page.evaluate("e.getCurrentWorldMeta()?.id")
        (out/'walk.json').write_text(json.dumps([report,errors],indent=2))
        b.close()
        assert not errors
        sys.exit(0)
    if mode in ('profile','check','facade'):
        duration=1000 if mode=='check' else 30000
        report={}
        for name,x,y,z,a in [('entry',-7,.3,51,-.39),('parking',31,.3,72,0),('square',0,.3,83,0),('market',14,.3,41,-1.57),('bridge',6,6.7,-61,0),('west',-104,.3,21,0),('rim',47,.3,-22,0),('launch',22,-5.2,12,.93),('forest',-166,-2.1,-34,0),('high',239,32.8,-43,1.57),('end',95,-13.6,-159,2.4),('tunnel',0,.35,146,0)]:
            if mode=='facade' and name not in ('parking','market'):continue
            page.evaluate('([x,y,z,a])=>{e.teleportOnFoot([x,y,z],a);e.input.alignCameraTo(a,.18)}',[x,y,z,a])
            page.wait_for_timeout(1250)
            if mode!='check':shot(name)
            page.evaluate('framesGL.length=0')
            page.wait_for_timeout(duration)
            frames,dist=page.evaluate('[framesGL,distribution]')
            dt=sorted([r[0]-p[0] for p,r in zip(frames,frames[1:])],reverse=True)
            fps=lambda a:round(1000*len(a)/sum(a),2)
            report[name]=dict(fps=fps(dt),low=fps(dt[:max(1,len(dt)//100)]),maxMs=round(max(dt),2),calls=max(f[1] for f in frames),over=[sum(x>m for x in dt) for m in [16.7,33.3,50]],distribution={k:v for k,v in dist.items() if v>1})
            print(name,report[name],flush=True)
            (out/'profile.json').write_text(json.dumps([report,errors]))
        page.close()
        b.close()
        sys.exit(0)
    if mode in ('town','dusk','views'):
        if mode=='dusk':page.evaluate("e.updateEnvironment({timeMode:'paused',timeHours:20,weatherMode:'manual',weather:'clear'})")
        page.wait_for_timeout(600)
        shot('street')
        if mode!='views':
            for i,pos in enumerate([[14,41,-1.57],[22,42.5,0],[-26,40,1.57],[0,80,0],[238,-44,1.6],[48,-28,1.4],[-110,17,0]]):
                page.evaluate('([x,z,a])=>{e.teleportOnFoot([x,x===238?32.9:.35,z],a);e.input.alignCameraTo(a,.15)}',pos)
                page.wait_for_timeout(1150)
                shot('town'+str(i))
            page.close()
            b.close()
            print(errors[:3])
            sys.exit(0)
    audit=page.evaluate("""()=>{
      window.routes=e.worldScene.getObjectByName('双峡山路').userData.routes
      return routes.map(({rows,length,id})=>{
        const bad=[]
        let slope=0,n=0,peak=0
        rows.forEach((p,i)=>{
          if(i)slope=Math.max(slope,Math.abs(p.y-rows[i-1].y)/(p.s-rows[i-1].s))
          // 站点之间增加半站采样，同时检查两条行车道中线。
          for(const d of [-3,-1.65,0,1.65,3])for(const t of (i?[0,.5]:[0])){
            const q=(rows[i-1]||p).at(d)
            const [x,y,z]=p.at(d).map((v,j)=>v+(q[j]-v)*t)
            n++
            const diff=1-e.worldPhysics.castGroundRay([x,y+1,z],2)
            peak=Math.max(peak,Math.abs(diff))
            if(!Number.isFinite(diff)||Math.abs(diff)>.02||e.currentWorld.querySurface([x,y,z])!=='asphalt')bad.push([x,y,z,d,diff])
          }
        })
        return {length,id,slope,bad,n,peak}
      })
    }""")
    (out/'audit.json').write_text(json.dumps(audit,ensure_ascii=False),encoding='utf8')
    print([(round(r['length']),r['n'],len(r['bad']),r['bad'][:1]) for r in audit],flush=True)
    page.evaluate('''async kind=>{
      const v=e.worldVehicles.find(v=>v.kind===kind)??await e.currentWorld.activeCtx.spawnVehicle({id:'audit-'+kind,kind,name:'试车',position:[0,.3,81],yaw:0})
      e.enterVehicle(v)
    }''',kind)
    page.wait_for_timeout(650)
    if mode=='wet':
        page.evaluate("e.updateEnvironment({timeMode:'paused',timeHours:20,weatherMode:'manual',weather:'storm'})")
    if mode in ('views','night','rain'):
        if mode!='views':page.evaluate("m=>e.updateEnvironment({timeMode:'paused',timeHours:m==='night'?21:16,weatherMode:'manual',weather:m==='night'?'clear':'rain'})",mode)
        for j,p in enumerate([[0,.07],[0,.42],[0,.76],[1,.32],[2,.31],[3,.02],[3,.13],[3,.19],[3,.35],[3,.5],[3,.71],[3,.9]]):
            page.evaluate("""([n,t])=>{let a=routes[n].rows,i=Math.floor(t*a.length),p=a[i],q=a[i+1],yaw=Math.atan2(p.x-q.x,p.z-q.z);e.vehicle.teleport([p.x,p.y+.15,p.z],yaw);e.input.alignCameraTo(yaw)}""",p)
            page.wait_for_timeout(1050)
            shot('v'+str(j))
    elif mode!='audit':
        print(page.evaluate("""rev=>{
          const [w,a,c,r]=routes.map(o=>o.rows)
          const line=(x,z,u,v)=>Array.from({length:Math.ceil(Math.hypot(u-x,v-z))},(_,i,b)=>({x:x+(u-x)*i/Math.ceil(Math.hypot(u-x,v-z)),z:z+(v-z)*i/Math.ceil(Math.hypot(u-x,v-z)),y:.15}))
          const points=[...w,...line(-28,-52,16,-52).map(p=>({...p,y:6.5})),...a,...c.filter(p=>p.z< -78&&p.z> -134),...line(153,-134,156,-144),...line(156,-144,164,-152),...r.filter(p=>p.x>164||p.z> -132),...line(56,58,37,58),...line(37,58,7,60),...line(7,60,0,80),...line(0,80,-9,86),...line(-9,86,-23,81),...line(-23,81,-46,80),...line(-46,80,-54,72),...line(-54,72,-55,61),...line(-55,61,-66,58),...line(-66,58,-84,58)]
          if(rev)points.reverse()
          window.path=points
          const [p,q]=points
          let yaw=Math.atan2(p.x-q.x,p.z-q.z)
          e.vehicle.teleport([p.x,p.y+.16,p.z],yaw);e.input.alignCameraTo(yaw)
          return points.length
        }""",mode in ('reverse','backfilm')),flush=True)
        page.wait_for_timeout(1200)
        page.evaluate("""()=>{
          window.idx=0;window.track=[];window.done=false;framesGL.length=0
          const original=e.input.sample.bind(e.input)
          e.input.sample=function(...args){
            const input=original(...args),v=e.vehicle,[x,y,z]=v.getPosition(),a=v.getYaw()
            const dist=p=>Math.hypot(x-p.x,z-p.z)
            for(let k=idx+1;k<Math.min(idx+14,path.length);k++)if(dist(path[k])<dist(path[idx]))idx=k
            const p=path[Math.min(idx+6,path.length-1)],yaw=Math.atan2(x-p.x,z-p.z)
            const diff=Math.atan2(Math.sin(a-yaw),Math.cos(a-yaw))
            const speed=v.getSpeedKmh(), target=(path[idx].x>131&&path[idx].x<177&&path[idx].z< -22)||(path[idx].x<80&&path[idx].z>2)?22:40
            if(!track.length||performance.now()-track.at(-1)[0]>150)track.push([performance.now(),idx,x,y,z,speed,dist(path[idx]),y-path[idx].y])
            if(idx>=path.length-3)done=true
            return {...input,steer:Math.max(-1,Math.min(1,diff*2.2)),throttle:done?0:Math.min(1,Math.max(0,(target-speed)*.23)),brake:done||speed>target+2}
          }
        }""")
        if mode=='physics':
            runs=page.evaluate('''()=>{
              const v=e.vehicle,ph=e.worldPhysics,h=1/60,runs=[]
              const [w,a,c,r]=routes.map(o=>o.rows)
              const normal=path.slice()
              const lane=(x,z,u,b)=>Array.from({length:Math.ceil(Math.hypot(u-x,b-z))},(_,i)=>({x:x+(u-x)*i/Math.ceil(Math.hypot(u-x,b-z)),z:z+(b-z)*i/Math.ceil(Math.hypot(u-x,b-z)),y:.14}))
              const cut=normal.findIndex(p=>p.x>129&&p.z< -50)
              const join=normal.findIndex(p=>p.x===56&&p.z===58)
              const short=[...normal.slice(0,cut),...routes[4].rows,...c.filter(p=>p.z> -29&&p.x>70).reverse(),...lane(70,8,60,11),...lane(60,11,56,21),...lane(56,21,56,58),...normal.slice(join)]
              for(const [name,line] of [['长环',normal],['短环',short]]){
                for(const reverse of [false,true]){
                  window.path=reverse?line.slice().reverse():line
                  idx=0;done=false;track=[]
                  const [p,q]=path
                  v.teleport([p.x,p.y+.12,p.z],Math.atan2(p.x-q.x,p.z-q.z))
                  let last=0,stuck=0,maxOffset=0,maxStep=0,previous=p.y,steps=0
                  for(;steps<24000&&!done&&stuck<240;steps++){
                    const input=e.input.sample()
                    ph.step(h,dt=>v.stepPhysicsControl(dt,input),()=>v.capturePostPhysicsStep())
                    v.syncVisual(h,ph.getInterpolationAlpha(),input)
                    const [x,y,z]=v.getPosition()
                    if(steps>30)maxStep=Math.max(maxStep,Math.abs(previous-y))
                    previous=y
                    maxOffset=Math.max(maxOffset,Math.hypot(x-path[idx].x,z-path[idx].z))
                    stuck=idx===last?stuck+1:0;last=idx
                  }
                  runs.push({name,reverse,done,idx,total:path.length,steps,maxStep,maxOffset,end:v.getPosition()})
                }
              }
              return runs
            }''')
            print(runs,flush=True)
            (out/'physics.json').write_text(json.dumps([runs,errors],ensure_ascii=False),encoding='utf8')
            page.close()
            b.close()
            sys.exit(0 if all(r['done'] for r in runs) and not errors and not any(r['bad'] for r in audit) else 1)
        last=-1
        while True:
            page.wait_for_timeout(2000)
            i,done,row=page.evaluate('[idx,done,track.at(-1)]')
            print(i,row,flush=True)
            if done or i==last:break
            last=i
        frames,track=page.evaluate('[framesGL,track]')
        shot('finish')
        dt=sorted([r[0]-p[0] for p,r in zip(frames,frames[1:])],reverse=True)
        fps=lambda a:round(1000*len(a)/sum(a),2)
        stats=dict(done=done,fps=fps(dt),low=fps(dt[:max(1,len(dt)//100)]),maxMs=max(dt),calls=max(f[1] for f in frames),over=[sum(x>m for x in dt) for m in [16.7,33.3,50]],errors=errors)
        print(stats)
        (out/'drive.json').write_text(json.dumps([stats,track,frames]))
    page.close()
    b.close()
    print(errors[:3])
    assert not any(r["bad"] for r in audit)
    if mode in ('drive','video','reverse','wet','backfilm'):assert done and not errors