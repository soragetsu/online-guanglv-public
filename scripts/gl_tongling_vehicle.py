"""实机按键检查通灵电驴、停车、救援和跨世界高度。"""
import sys,json,math,csv
from pathlib import Path
from playwright.sync_api import sync_playwright

out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
port=int(sys.argv[2]) if len(sys.argv)>2 else 5304
rows=[[float(r[k]) for k in ['x_m','y_m','z_m','s_m']] for r in csv.DictReader(open('docs/gl-world-04/alignment.csv'))]
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True,args=['--ignore-gpu-blocklist','--enable-webgl','--use-gl=angle'])
 p=b.new_page(viewport={'width':1920,'height':1080})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
 p.goto(f'http://127.0.0.1:{port}/?world=world-gulongshan&skipOnboarding=1&stop=tongling',wait_until='domcontentloaded')
 ev=p.evaluate
 p.wait_for_function("window.__guanglvM5?.getStoreSnapshot().isReady&&window.__guanglvEngine?.currentWorld?.tongling")
 ev('()=>{window.e=__guanglvEngine;e.teleportOnFoot([-113,.2,-27],0)}')
 wait=p.wait_for_timeout
 def interact():
  wait(450);p.keyboard.press("f");wait(600)
 interact()
 assert ev("e.controlMode==='driving'&&e.vehicle.kind==='escooter'")
 ev("()=>{window.v=e.vehicle}")
 data={}
 def record(k,shot=False):
  r=ev("""()=>({mode:e.controlMode,position:e.getLocalPosePacket().position,visual:v.getPosition(),body:(v.body??v.parkedBody)?.translation(),floor:e.worldPhysics.vehicleFloorY})""")
  data[k]=r;print(k,r,flush=True)
  if shot:p.screenshot(path=out/(k+'.jpg'),quality=88)
  (out/'result.json').write_text(json.dumps([data,errors],indent=2))
  return r
 def place(i,t=0,dy=.15):
  a,c=rows[i:i+2];x,y,z=[u+(v-u)*t for u,v in zip(a[:3],c[:3])]
  yaw=math.atan2(a[0]-c[0],a[2]-c[2])
  ev('([x,y,z,r])=>{v.teleport([x,y,z],r);e.input.alignCameraTo(r,.16)}',[x,y+dy,z,yaw])
  wait(500)
 def drive(ms):
  p.keyboard.down('w');wait(ms);p.keyboard.up('w')
 if 'fleet' in sys.argv:
  for kind in ('escooter','bus','suv','convertible','taxi'):
   if kind!='escooter':
    ev("""async kind=>{
     e.teleportOnFoot([-116,.2,-34],0)
     v=e.worldVehicles.find(v=>v.kind===kind)??await e.currentWorld.activeCtx.spawnVehicle({id:'height-'+kind,kind,name:'测试',position:[0,.3,81],yaw:0})
     e.enterVehicle(v)
    }""",kind)
   place(30,.4)
   drive(1300)
   a=record(kind)
   h=ev("v.spec.halfExtents[1]")
   assert a['visual'][1]<-78 and abs(a['body']['y']-h-a['visual'][1])<.12
   ev('()=>{v.teleport([-116,.2,-34],0)}')
  assert not errors,errors
  sys.exit(0)
 if 'full' in sys.argv:
  for reverse in (False,True):
   result=ev("""([rows,reverse])=>{
   const ph=e.worldPhysics,h=1/60,base=e.input.sample(),line=[]
   for(let j=1;j<rows.length;j++){
     const a=rows[j-1],b=rows[j],n=Math.ceil((b[3]-a[3])*2)
     for(let k=0;k<n;k++)line.push(a.map((u,i)=>u+(b[i]-u)*k/n))
   }
   line.push(rows.at(-1))
   if(reverse)line.reverse();v.teleport(line[0].slice(0,3),Math.atan2(line[0][0]-line[1][0],line[0][2]-line[1][2]))
   let idx=0,last=0,steps=0,maxGap=0,high=0,lat=0,trace=[]
   for(;steps<60000&&idx<line.length-4&&steps-last<300;steps++){
     const [x,y,z]=v.getPosition(),a=v.getYaw(),dist=p=>Math.hypot(x-p[0],z-p[2])
     for(let j=idx+1;j<Math.min(idx+10,line.length);j++)if(dist(line[j])<dist(line[idx])){idx=j;last=steps}
     const p=line[Math.min(idx+6,line.length-1)],dir=Math.atan2(x-p[0],z-p[2]),diff=Math.atan2(Math.sin(a-dir),Math.cos(a-dir))
     const speed=v.getSpeedKmh(),target=10
     const input={...base,steer:Math.max(-1,Math.min(1,diff*2)),throttle:Math.min(1,Math.max(0,(target-speed)*.4)),brake:speed>target+1}
     const gap=Math.abs(y-v.body.translation().y+.45)
     maxGap=Math.max(maxGap,gap);high=Math.max(high,Math.abs(y-line[idx][1]));lat=Math.max(lat,dist(line[idx]))
     if(!(steps%30))trace.push([steps,line[idx][3],x,y,z,speed,gap])
     ph.step(h,dt=>v.stepPhysicsControl(dt,input),()=>v.capturePostPhysicsStep())
     v.syncVisual(h,ph.getInterpolationAlpha(),input)
   }
   return {steps,m:line[idx][3],end:v.getPosition(),maxGap,high,lat,trace}
  }""",[rows,reverse])
   (out/('up.json' if reverse else 'down.json')).write_text(json.dumps(result))
   print({k:v for k,v in result.items() if k!='trace'},flush=True)
   assert (result['m']<2 if reverse else result['m']>1478) and result['maxGap']<.2
  sys.exit(0)
 place(4);drive(3370)
 r=record('slope',True)
 assert r['visual'][1]<-1 and abs(r['visual'][1]-r['body']['y']+.45)<.18
 for i,tag in [(22,'bridge'),(45,'cave')]:
  place(i,.34);drive(810);p.keyboard.down('Space');wait(700);p.keyboard.up('Space')
  r=record(tag,True)
  assert r['visual'][1]<-60 and abs(r['visual'][1]-r['body']['y']+.45)<.15
  interact();a=record(tag+'Exit',True)
  assert a['mode']=='on-foot' and abs(a['position'][1]-r['visual'][1])<.55 and abs(a['body']['y']-.45-a['visual'][1])<.01
  interact();a=record(tag+'Return')
  assert a['mode']=='driving' and abs(a['position'][1]-r['visual'][1])<.55
 place(22,.5,-7);wait(400);r=record('rescue')
 assert r['mode']=='driving' and abs(r['visual'][1]+71.1)<.35
 for world,floor in [('world-hub-port',0),('world-gulongshan',-110)]:
  ev('id=>e.travelTo(id)',world)
  p.wait_for_function("id=>!e.transitions.isBusy()&&e.getCurrentWorldMeta()?.id===id",arg=world,timeout=35000)
  wait(1000);ev("()=>{window.v=e.vehicle}");a=record(world)
  assert a['floor']==floor
  if not floor:
   drive(1400);r=record('hubRide')
   assert r['visual'][1]>=0 and math.dist(a['visual'],r['visual'])>1
 assert not errors,errors
