// 只在本机巡检页执行，使用引擎输入连续行驶，不跳里程。
const runId=Date.now()+'-'+Math.random().toString(36).slice(2,10)
const send=data=>fetch('/sample/'+runId,{method:'POST',body:JSON.stringify(data)}).catch(()=>{})
send({wx:/MicroMessenger/i.test(navigator.userAgent),width:innerWidth,height:innerHeight,webgl:!!document.createElement('canvas').getContext('webgl2')})
addEventListener('error',ev=>send({error:ev.message}))
addEventListener('unhandledrejection',ev=>send({error:String(ev.reason)}))
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function run(){
 const boot=performance.now()
 while(!window.__guanglvM5?.getStoreSnapshot().isReady){
  if(performance.now()-boot>60000)return send({error:'启动超时'})
  await wait(300)
 }
 const e=window.__guanglvEngine,hud=()=>__guanglvM5.getStoreSnapshot().rafting
 const original=e.input.sample
 let stage='码头',dt=[],prev=0,last=0,idx=0,move={},start=performance.now()
 const report=()=>{
  const r=hud(),canvas=e.renderer.domElement
  send({stage,idx,pos:e.player.getPosition(),m:r.metres,score:r.score,collisions:r.collisionCount,frames:dt.length,ms:dt.reduce((a,b)=>a+b,0),peak:Math.max(...dt),size:[canvas.width,canvas.height],hidden:document.hidden})
  dt=[]
 }
 let raf
 function tick(now){
  if(prev)dt.push(now-prev)
  prev=now
  raf=requestAnimationFrame(tick)
 }
 tick(performance.now())
 const timer=setInterval(report,3000)
 e.input.sample=function(...args){
  const input=original.apply(this,args)
  if(stage!=='漂流')return {...input,...move}
  const c=e.currentWorld.north,m=c.wake.y*c.totalLengthM,x=c.wake.x,gates=c.route.gates
  const gate=gates.find(([s])=>s>m)
  let goal=gate&&gate[0]-m<16?gate[1]:0
  if(m>=58&&m<117)goal=-4.8
  if(m>=1652&&m<1695)goal=-2.1
  if(m>=1695&&m<1870)goal=(-6.6-1.6*Math.sin((m-1690)*.064-1))*Math.min(1,(1870-m)/26)
  if(m>1090&&m<1160)goal=2
  const steer=Math.max(-1,Math.min(1,(goal-x)*.42-(x-last)*28))
  last=x
  return {...input,steer,throttle:1,boost:m>380&&m<403,handbrake:(m>1460&&m<1470)||(m>566&&m<574)}
 }
 const interact=async()=>{move={interact:true};await wait(300);move={};await wait(1500)}
 const walk=async points=>{
  for(const [x,y,z] of points){
   const t=performance.now()
   while(true){
    await new Promise(requestAnimationFrame)
    const [u,v,w]=e.player.getPosition()
    if(Math.hypot(u-x,w-z)<.65)break
    if(performance.now()-t>18000||Math.abs(v-y)>17)throw Error('未到达 '+x+','+z)
    e.input.alignCameraTo(Math.atan2(u-x,w-z))
    move={throttle:1,boost:true}
   }
   idx++
  }
  move={};await wait(800)
 }
 try{
  report();await wait(3000);await interact()
  if(!hud().active||hud().length!==2400)throw Error('上艇失败')
  stage='漂流'
  while(!hud().finished){await wait(200);if(performance.now()-start>600000)throw Error('漂流超时')}
  report();stage='上岸'
  await wait(1200);Array.from(document.querySelectorAll('button')).find(b=>b.innerText.includes('上岸')).click()
  await wait(1500);await walk([[104,-14,-159]]);await interact()
  if(Math.abs(e.player.getPosition()[0]+116)>2)throw Error('接驳失败')
  report();stage='徒步';idx=0
  await walk(trail);report();stage='返程';await interact()
  const [x,y,z]=e.player.getPosition()
  if(Math.hypot(x+116,z+34)>2)throw Error('返程失败')
  stage='完成'
 }catch(err){send({error:String(err),stage,idx});stage='中止'}
 finally{report();clearInterval(timer);cancelAnimationFrame(raf);e.input.sample=original}
}
run().catch(err=>send({error:String(err)}))
