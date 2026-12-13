import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {writeFileSync} from 'node:fs'
const adb=process.env.ADB || join(tmpdir(),'gl-phone-05','platform-tools','adb.exe')
const run=(...args)=>execFileSync(adb,args,{encoding:'utf8'}).trim()
const local=run('forward','tcp:0','localabstract:chrome_devtools_remote')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
let ws
try {
 const tabs=await (await fetch('http://127.0.0.1:'+local+'/json/list')).json()
 const page=tabs.find(t=>t.url==='http://127.0.0.1:5368/?skipOnboarding=1')
 if(!page)throw Error('请先打开 5368 玩家版')
 ws=new WebSocket(page.webSocketDebuggerUrl)
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j})
 let seq=0
 const call=(method,params={})=>new Promise((r,j)=>{
  const id=++seq
  const timer=setTimeout(()=>j(Error(method+' 超时')),25000)
  ws.onmessage=({data})=>{
   const m=JSON.parse(data)
   if(m.id!==id)return
   clearTimeout(timer)
   if(m.error||m.result.exceptionDetails)j(Error(JSON.stringify(m.error||m.result.exceptionDetails)))
   else r(m.result)
  }
  ws.send(JSON.stringify({id,method,params}))
 })
 const ev=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result.value
 const shot=async name=>writeFileSync(new URL(name+'.jpg',import.meta.url),Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:85})).data,'base64'))
 const touch=(type,x,y)=>call('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
 const tap=async selector=>{
  const point=await ev("(()=>{const e="+selector+";if(!e||!e.offsetWidth)return null;let b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()")
  if(!point)throw Error('找不到 '+selector)
  await touch('touchStart',...point);await wait(95);await touch('touchEnd');await wait(700)
 }
 const layout=()=>ev("Array.from(document.querySelectorAll('button,.h-28.w-28,.thumb-steer>div')).filter(e=>e.offsetWidth&&(/疾跑|跳跃|刹车|起步|上车|下车|左转|右转/.test(e.innerText)||e.matches('.h-28.w-28,.thumb-steer>div,.thumb-pair button,.thumb-row button'))).map(e=>{let b=e.getBoundingClientRect();return [e.innerText||'转向',Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]})")
 if(!await ev("document.visibilityState==='visible'&&!!document.fullscreenElement"))throw Error('请先进入全屏')
 console.log('布局',await layout())
 for(const arg of process.argv.slice(2)){
  if(arg==='map'){
   await tap("document.querySelector('.bg-compass')")
   console.log('地图',await ev("[document.querySelectorAll('.bg-atlas section button').length,document.querySelector('.bg-atlas main').offsetWidth,document.querySelector('.bg-atlas section button').innerText]"))
   await shot('phone-map')
   await tap("document.querySelector('.bg-start')")
  }else if(arg==='car'){
   await tap("Array.from(document.querySelectorAll('button')).find(e=>e.offsetWidth&&/上车|下车/.test(e.innerText))")
  }else if(arg.includes(',')){
   const [dx,dy,ms]=arg.split(',').map(Number)
   const [,x,y]=(await layout()).find(a=>/摇杆|移动/.test(a[0]))
   await touch('touchStart',x,y)
   try{await wait(90);for(let i=1;i<=6;i++){await touch('touchMove',x+dx*i/6,y+dy*i/6);await wait(35)};console.log('摇杆操作',await layout());await wait(ms)}finally{await touch('touchEnd')}
   await wait(500)
  }else if(arg==='sample'){
   console.log('页面帧回调',await ev("new Promise(r=>{let a=[],last,start;function tick(t){if(!start)start=t;if(last)a.push(t-last);last=t;if(t-start<10000)return requestAnimationFrame(tick);a.sort((x,y)=>y-x);const rate=b=>1000*b.length/b.reduce((s,x)=>s+x,0);r([a.length,rate(a),rate(a.slice(0,Math.ceil(a.length*.01))),a[0]])}requestAnimationFrame(tick)})"))
  }else await shot('phone-'+arg)
  console.log(arg,await layout(),await ev("document.querySelector('.bg-guide')&&document.querySelector('.bg-guide').innerText"))
 }
}finally{ws?.close();run('forward','--remove','tcp:'+local)}
