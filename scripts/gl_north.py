"""古龙山第三阶段。截图、连续性能、同房互看分别独立运行。"""
import ast,json,sys,math,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright,TimeoutError
out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
mode=sys.argv[2]
source=ast.parse(Path(__file__).with_name('gl_check.py').read_text(encoding='utf8'))
hook=next(ast.literal_eval(n.value) for n in source.body if isinstance(n,ast.Assign) and getattr(n.targets[0],'id','')=='hook')
errors=[]
def shot(p,name):
    p.screenshot(path=out/(name+'.jpg'),quality=88)
def jump(p,s):
    p.evaluate("s=>e.sendWorldCommand('rafting-jump-progress',{t:s/2400})",s)
def boot(mobile=False,other=False):
    p=b.new_page(viewport=dict(width=390,height=844) if mobile else dict(width=960 if other else 1920,height=540 if other else 1080),is_mobile=mobile,has_touch=mobile,device_scale_factor=1)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
    p.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
    p.goto('http://127.0.0.1:'+os.getenv('GL_PORT','5303')+'/?skipOnboarding=1&world=world-gulongshan&stop=launch'+('&quality=mobile-60' if other else ''),wait_until='domcontentloaded')
    p.wait_for_function("window.__guanglvM5?.getStoreSnapshot().isReady && window.__guanglvEngine?.currentWorld?.north",timeout=60000)
    print(b.version,p.evaluate(hook),flush=True)
    p.evaluate("window.hud=()=>__guanglvM5.getStoreSnapshot().rafting")
    p.wait_for_timeout(1200)
    return p
def board(p):
    p.keyboard.press('f')
    p.wait_for_function('hud().active',timeout=4500)
    p.wait_for_timeout(400)
def land(p):
    p.wait_for_function('hud().finished',timeout=6000)
    shot(p,'finish')
    p.keyboard.press('f')
    p.wait_for_timeout(800)
    print('上岸',p.evaluate('[hud().active,e.player.getPosition()]'),flush=True)
    assert p.evaluate('!hud().active&&Math.abs(e.player.getPosition()[2]+159)<3')
    shot(p,'shore')
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True,args=['--ignore-gpu-blocklist','--enable-webgl','--use-gl=angle'])
    p=boot(mode=='touch')
    if mode=='continuity':
        board(p)
        result=p.evaluate('''()=>{
          const input=e.latestInputState, world=e.currentWorld, c=world.north, boat=world.rafting
          const runs=[]
          for(const hz of [60,120,144,165]){
            let repeated=0,peak=0,worst=0
            const sections=[]
            for(const at of [63,118,200,225,390,605,800,990,1112,1220,1430,1650,1690,1840,1870,2270,2350]){
              boat.jumpProgress((at-12)/2400)
              e.latestInputState={...input,steer:0,throttle:1,boost:false,handbrake:false,interact:false}
              let last=0,prev=e.camera.position.clone(),top=0
              for(let i=0;i<9*hz;i++){
                boat.update(1/hz)
                let m=c.wake.y*2443-11
                if(last===m&&i>3)repeated++
                if(m>=at-3&&m<=at+3)top=Math.max(top,prev.distanceTo(e.camera.position)*hz)
                last=m;prev.copy(e.camera.position)
                if(m>at+3)break
              }
              if(top>peak){peak=top;worst=at}
              sections.push([at,top])
            }
            runs.push({hz,repeated,peak,worst,sections})
          }
          e.latestInputState=input
          return runs
        }''')
        (out/'motion.json').write_text(json.dumps(result))
        print([(r['hz'],r['repeated'],r['peak'],r['worst']) for r in result])
        assert all(r['repeated']==0 and r['peak']<35 and all(q[1]>0 for q in r['sections']) for r in result)
    elif mode=='profile':
        p.evaluate("e.updateEnvironment({timeMode:'paused',timeHours:21,weatherMode:'manual',weather:'storm'})")
        board(p)
        p.evaluate("""()=>{
          window.measurements=[];window.tasks=[]
          const c=e.currentWorld,pipe=e.renderPipeline
          let world=0,boat=0
          for(const obj of [c,c.rafting]){
            const orig=obj.update
            obj.update=function(...a){
              const t=performance.now()
              const result=orig.apply(this,a)
              if(this===c)world=performance.now()-t
              else boat=performance.now()-t
              return result
            }
          }
          const render=pipe.render
          pipe.render=function(...a){
            const t=performance.now(),m=c.north.wake.y*2443-11
            const result=render.apply(this,a)
            measurements.push([t,m,world,boat,performance.now()-t,framesGL.at(-1)[1],hud().inBay])
            return result
          }
          new PerformanceObserver(list=>{for(const x of list.getEntries())tasks.push([x.startTime,x.duration])}).observe({type:'longtask'})
        }""")
        runs=[]
        for lap in range(3):
            jump(p,77)
            p.wait_for_timeout(650)
            p.keyboard.down('w')
            p.wait_for_function('hud().metres>=90')
            p.evaluate('measurements.length=tasks.length=0')
            p.wait_for_function('hud().metres>=151')
            p.keyboard.up('w')
            rows,tasks=p.evaluate('[measurements,tasks]')
            slow=sorted([[round(b[0]-a[0],2),*[round(x,2) for x in a[1:6]]] for a,b in zip(rows,rows[1:])],reverse=True)
            print(lap,len(rows),slow[:3],tasks[:3],flush=True)
            runs.append([rows,tasks])
            (out/'profile.json').write_text(json.dumps(runs))
    elif mode=='spots':
        p.evaluate("e.updateEnvironment({timeMode:'paused',timeHours:21,weatherMode:'manual',weather:'storm'})")
        board(p)
        results=[]
        for lap in range(2):
            for m in (117,399,957,1990):
                p.keyboard.up('w')
                jump(p,m-38)
                p.wait_for_timeout(650)
                p.keyboard.down('w')
                p.wait_for_function('m=>hud().metres>=m-25',arg=m)
                p.evaluate("framesGL.length=0")
                p.wait_for_function('m=>hud().metres>=m+25',arg=m)
                frames=p.evaluate('framesGL')
                dt=sorted(b[0]-a[0] for a,b in zip(frames,frames[1:]))
                row=[lap,m,len(dt),round(1000*len(dt)/sum(dt),2),round(dt[-1],2),sum(x>33.3 for x in dt),sum(x>50 for x in dt)]
                print(row,flush=True)
                results.append([row,frames])
                (out/'spots.json').write_text(json.dumps(results))
                if not lap:shot(p,'rain'+str(m))
        p.keyboard.up('w')
    elif mode=='views':
        board(p)
        for m in [0,76,195,225,335,389,447,504,637,739,798,865,898,947,995,1064,1100,1148,1250,1300,1340,1424,1510,1685,1760,1850,1940,2100,2190,2255,2290,2360]:
            jump(p,m)
            p.wait_for_timeout(550)
            shot(p,str(m))
            print(m,p.evaluate('[hud().actTitle,hud().metres,framesGL.at(-1)[1]]'),flush=True)
        jump(p,2400);land(p)
    elif mode in ['run','tour','wet','short','film']:
        if mode=='wet':p.evaluate("e.updateEnvironment({timeMode:'paused',timeHours:21,weatherMode:'manual',weather:'storm'})")
        board(p)
        if mode=='short':p.keyboard.press('2')
        if mode=='tour':p.keyboard.press('t')
        p.wait_for_timeout(220)
        p.evaluate("""tour=>{
          const c=e.currentWorld[hud().longRoute?'north':'canyon'],gates=c.route.gates
          let last=0
          const original=e.input.sample.bind(e.input);window.restore=()=>e.input.sample=original
          window.track=[];framesGL.length=0
          e.input.sample=function(...a){
            const input=original(...a),m=c.wake.y*c.totalLengthM,x=c.wake.x
            const gate=gates.find(([s])=>s>m)
            let goal=gate&&gate[0]-m<16?gate[1]:0
            if(m>=58&&m<117)goal=-4.8
            if(m>=1652&&m<1695)goal=-2.1
            if(m>=1695&&m<1870)goal=(-6.6-1.6*Math.sin((m-1690)*.064-1))*Math.min(1,(1870-m)/26)
            if(m>1090&&m<1160)goal=2
            const steer=Math.max(-1,Math.min(1,(goal-x)*.42-(x-last)*28))
            last=x
            return tour?input:{...input,steer,throttle:1,boost:m>380&&m<403,handbrake:(m>1460&&m<1470)||(m>566&&m<574)}
          }
          window.timer=setInterval(()=>{const r=hud();track.push([performance.now(),r.metres,r.speedKmh,r.score,r.collisionCount,r.actTitle])},100)
        }""",mode=='tour')
        for _ in range(80):
            try:p.wait_for_function('hud().finished',timeout=10000)
            except TimeoutError:pass
            p.wait_for_timeout(120)
            r=p.evaluate('hud()')
            print(r['metres'],r['actTitle'],r['score'],r['collisionCount'],flush=True)
            if r['finished']:break
            if mode=='film':shot(p,str(r['metres']))
        assert r['finished']
        frames,track=p.evaluate('()=>{clearInterval(timer);restore();return [framesGL,track]}')
        stop=next(t[0] for t in track if t[1]>=r['length'] and t[2]==0)
        frames=[a for a in frames if a[0]<=stop]
        dt=sorted(y[0]-x[0] for x,y in zip(frames,frames[1:]))
        slow=dt[-max(1,len(dt)//100):]
        stats=dict(fps=1000*len(dt)/sum(dt),low=1000*len(slow)/sum(slow),p99=dt[int(len(dt)*.99)],peak=dt[-1],calls=max(f[1] for f in frames),over=[sum(x>v for x in dt) for v in [16.7,33.3,50]])
        print(stats,r,flush=True)
        (out/'trip.json').write_text(json.dumps([stats,r,track,errors],ensure_ascii=False),encoding='utf8')
        (out/'frames.json').write_text(json.dumps(frames))
        land(p)
    elif mode=='touch':
        board(p)
        shot(p,'phone')
        p.get_by_text('划桨',exact=True).tap()
        p.get_by_text('2 短线 669 m',exact=True).tap()
        p.wait_for_function('hud().length===669')
        p.get_by_text('1 全程 2.4 km',exact=True).tap()
        p.wait_for_function('hud().length===2400')
        jump(p,1100)
        p.wait_for_function('hud().inBay')
        p.keyboard.press('f')
        p.wait_for_function('hud().moored')
        p.keyboard.press('f')
        p.wait_for_function('!hud().moored')
        jump(p,2400)
        p.wait_for_function('hud().finished')
        shot(p,'arrive')
        p.get_by_text('上岸',exact=True).tap()
        p.wait_for_function('!hud().active')
    elif mode=='multi':
        q=boot(other=True)
        board(q);board(p)
        jump(q,38);jump(p,23)
        q.keyboard.down('w')
        see="Array.from(e.remotePlayers.entries.values()).some(r=>r.root.visible&&r.state.raft&&r.vehicleShell.getObjectByName('paddle')&&r.vehicleShell.getObjectByName('hull'))"
        for page in [p,q]:page.wait_for_function(see,timeout=12000)
        p.wait_for_function('hud().company?.count>0')
        shot(p,'other')
        q.keyboard.up('w');jump(p,42);jump(q,27)
        p.wait_for_function("hud().company?.direction==='后方'",timeout=5000)
        p.keyboard.down('q');p.wait_for_timeout(460)
        shot(p,'rear');p.keyboard.up('q')
        jump(q,1090);jump(p,1090);p.wait_for_timeout(900)
        shot(p,'parallel')
        jump(q,1105);jump(p,1090)
        q.wait_for_function('hud().inBay');q.keyboard.press('f')
        p.wait_for_function("Array.from(e.remotePlayers.entries.values()).some(r=>r.state.raft?.moored&&r.root.visible)",timeout=8000)
        shot(p,'lake')
        legacy=p.evaluate("""()=>{
          const r=[...e.remotePlayers.entries.values()].find(v=>v.state.raft?.moored)
          window.sid=r.sessionId
          const s={...r.state};delete s.raft
          e.remotePlayers.removePlayer(sid)
          e.remotePlayers.upsertPlayer(s)
          const v=e.remotePlayers.entries.get(sid)
          const found=!!v.vehicleShell.getObjectByName('hull')
          e.remotePlayers.patchPlayer(sid,{position:[95,-14.05,-159],anim:'sit'})
          return [found,!v.vehicleShell.getObjectByName('hull')]
        }""")
        assert legacy==[True,True]
        (out/'legacy.json').write_text(json.dumps(legacy))
        p.wait_for_function("e.remotePlayers.entries.get(sid)?.state.raft?.moored")
        jump(q,2400);land(q)
        p.wait_for_function("!e.remotePlayers.entries.get(sid)?.vehicleShell.getObjectByName('hull')")
        q.close()
    print('错误',errors[:5],flush=True)
    (out/'errors.json').write_text(json.dumps(errors))
    b.close()
    assert not errors
