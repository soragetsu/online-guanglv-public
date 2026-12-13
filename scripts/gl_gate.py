"""雨夜从折梯方向连续跑回红门，追踪第一次显示公路时的绘制和上传耗时。"""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', args=['--ignore-gpu-blocklist','--enable-webgl','--use-gl=angle'])
    p = b.new_page(viewport={'width':1920,'height':1080})
    p.goto(f'http://127.0.0.1:{int(sys.argv[2])}/?world=world-gulongshan&skipOnboarding=1&stop=tongling')
    p.wait_for_function('window.__guanglvM5?.getStoreSnapshot().isReady&&window.__guanglvEngine?.currentWorld?.tongling')
    ev = p.evaluate
    ev('''()=>{
      window.e=__guanglvEngine;
      e.updateEnvironment({timeMode:'paused',timeHours:21,weatherMode:'manual',weather:'storm'});
      window.log=[];window.frame=[];window.part='';
      const r=e.renderer,gl=r.getContext(),pipe=e.renderPipeline;
      function wrap(obj,key,threshold){
        const original=obj[key];if(!original)return;
        obj[key]=function(...args){
          const t=performance.now();
          if(key==='renderBufferDirect'){
            let o=args[4],m=args[3];part=[o.name||o.id,m.type,m.map?.image?.width,m.map?.image?.currentSrc?.split('/').slice(-2).join('/')];
          }
          const result=original.apply(this,args),ms=performance.now()-t;
          if(ms>threshold)log.push([e.player.getPosition()[0],key,ms,part]);
          if(key==='renderBufferDirect')part='';
          return result;
        }
      }
      for(const k of ['texImage2D','texSubImage2D','texStorage2D','generateMipmap','bufferData','drawElements','drawArrays','getProgramParameter','useProgram','linkProgram','compileShader'])wrap(gl,k,1.5);
      wrap(r,'renderBufferDirect',2);wrap(r,'initTexture',1);wrap(pipe,'render',12);
      const render=pipe.render;
      pipe.render=function(...args){frame.push([performance.now(),e.player.getPosition()[0]]);return render.apply(this,args)};
    }''')
    stairs = 'stairs' in sys.argv[3:]
    start = [-343,-40.2,-80,0.16] if stairs else [-198,.2,-18,-1.45]
    route = [[-345,-68],[-300,-63],[-304,-52],[-349,-51]] if stairs else [[-165,-22],[-145,-34],[-119,-34]]
    for lap in range(3 if stairs else 2):
        ev('([x,y,z,a])=>e.teleportOnFoot([x,y,z],a)',start);p.wait_for_timeout(1300)
        ev('log.length=frame.length=0');p.keyboard.down('Shift');p.keyboard.down('w')
        ev('''async route=>{for(const [x,z] of route){
            const start=performance.now();while(true){await new Promise(requestAnimationFrame);
            const [u,v,w]=e.player.getPosition();if(Math.hypot(u-x,w-z)<.55)break;
            if(performance.now()-start>8500)throw Error('未到达 '+x);
            e.input.alignCameraTo(Math.atan2(u-x,w-z));}
        }}''',route)
        p.keyboard.up('w');p.keyboard.up('Shift')
        frames,log=ev('[frame,log]')
        slow=sorted([[y[0]-x[0],x[1]] for x,y in zip(frames,frames[1:])],reverse=True)
        print(lap,slow[:3],sorted(log,key=lambda row:-row[2])[:6],flush=True)
        (out/f'gate{lap}.json').write_text(json.dumps(dict(slow=slow[:15],events=log),ensure_ascii=False,indent=1),encoding='utf8')
