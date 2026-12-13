// 在已授权的单台 Android 手机上启动本地玩家版。仅操作指定的本地试玩页。
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const adb = process.env.ADB || [join(tmpdir(),'gl-phone-05','platform-tools','adb.exe'),join(process.env.LOCALAPPDATA || '','Android','Sdk','platform-tools','adb.exe')].find(p=>existsSync(p)) || 'adb'
const run=(...args)=>execFileSync(adb,args,{encoding:'utf8',timeout:15000}).trim()
const port=Number(process.env.HUB_PORT || 5325)
if(!Number.isInteger(port)||port<1024||port>65535)throw Error('端口不合法')
const root='http://127.0.0.1:'+port+'/', url=root+'?skipOnboarding=1'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
if(!(await fetch(root,{signal:AbortSignal.timeout(4000)})).ok)throw Error('请先启动本地玩家版')
if(run('get-state')!=='device')throw Error('请连接一台已授权的手机')
const socket='tcp:'+port
const old=run('reverse','--list').split('\n').find(line=>line.split(/\s+/)[1]===socket)
if(old&&!old.trim().endsWith(' '+socket))throw Error('手机端口已被其他服务占用')
if(!old)run('reverse','--no-rebind',socket,socket)
run('shell','am','start','-W','-n','com.android.chrome/com.google.android.apps.chrome.Main')
const local=run('forward','tcp:0','localabstract:chrome_devtools_remote')
let ws
try{
 const base='http://127.0.0.1:'+local+'/json'
 const get=async(path,method='GET')=>(await fetch(base+path,{method,signal:AbortSignal.timeout(3500)})).json()
 let tabs
 for(let i=0;i<12&&!tabs;i++){
  try{tabs=await get('/list')}catch{await wait(400)}
 }
 if(!tabs)throw Error('手机 Chrome 未就绪，检查首次运行引导')
 const page=tabs.find(t=>t.url===url)||await get('/new?'+url,'PUT')
 if(!page.id)throw Error('未能创建试玩页')
 await fetch(base+'/activate/'+page.id)
 ws=new WebSocket(page.webSocketDebuggerUrl)
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j})
 let seq=0
 const evaluate=(expression,userGesture=false)=>new Promise((r,j)=>{
  const id=++seq
  const timer=setTimeout(()=>j(Error('页面检测超时')),25000)
  ws.onmessage=({data})=>{
   const m=JSON.parse(data)
   if(m.id!==id)return
   clearTimeout(timer)
   if(m.error||m.result.exceptionDetails)j(Error('页面执行失败'))
   else r(m.result.result.value)
  }
  ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,userGesture,awaitPromise:true,returnByValue:true}}))
 })
 let ready=false
 for(let i=0;i<60;i++){
  await wait(500)
  if(await evaluate('location.href==='+JSON.stringify(url)+' && document.visibilityState==="visible" && !!document.querySelector(".bg-compass,.touch-speed")')){ready=true;break}
 }
 if(!ready||!run('shell','dumpsys','window').split('\n').some(s=>s.includes('mCurrentFocus')&&s.includes('com.android.chrome')))throw Error('未确认步行或驾驶前台状态，请检查手机是否解锁、是否已退出菜单或摄影')
 const css=[['--compat','check.css'],['--reach','reach.css']]
  .filter(([flag])=>process.argv.includes(flag))
  .map(([,file])=>readFileSync(new URL(file,import.meta.url),'utf8')).join('\n')
 console.log(await evaluate(`(()=>{const css=${JSON.stringify(css)};const old=document.getElementById("hub11-test");if(old)old.remove();if(css){const s=document.createElement('style');s.id='hub11-test';s.textContent=css;document.head.appendChild(s)}return [location.href,document.querySelector('script[type=module]').src,innerWidth,innerHeight,css?'临时兼容样式':'玩家原版']})()`))
 if(process.argv.includes('--fullscreen')){
  // 走游戏自己的全屏按钮，保留其横屏逻辑，并核实浏览器确实已切换。
  const active='Boolean(document.fullscreenElement || document.webkitFullscreenElement)'
  if(!await evaluate(active)){
   const clicked=await evaluate(`(()=>{const b=document.querySelector('.touch-bar [aria-label="进入全屏"]');if(!b||!b.offsetWidth||document.querySelector('dialog[open]'))return false;b.click();return true})()`,true)
   if(!clicked)throw Error('请检查是否在手机漫游界面及浏览器是否支持全屏')
  }
  for(let i=0;i<25&&!await evaluate(active);i++)await wait(200)
  if(!await evaluate(active))throw Error('浏览器未进入全屏')
  await wait(1200)
  console.log('全屏状态与视口',await evaluate('['+active+',innerWidth,innerHeight]'))
 }
 if(process.argv.includes('--sample')){
  console.log('正在记录 10 秒页面帧回调')
  console.log(await evaluate(`new Promise(resolve=>{let begin,last,a=[];function tick(t){if(!begin)begin=t;if(last)a.push(t-last);last=t;if(t-begin<10000)return requestAnimationFrame(tick);a.sort((x,y)=>y-x);const rate=b=>1000*b.length/b.reduce((s,x)=>s+x,0);resolve({frames:a.length,hz:rate(a),low:rate(a.slice(0,Math.ceil(a.length*.01))),maxMs:a[0]})}requestAnimationFrame(tick)})`))
 }
}finally{
 ws?.close()
 run('forward','--remove','tcp:'+local)
}
