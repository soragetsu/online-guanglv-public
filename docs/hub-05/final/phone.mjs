import fs from 'node:fs'
const dir='docs/hub-05/final/'
const [, ,port,action='status',name='phone']=process.argv
const list=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
const page=list.find(p=>(!process.env.HUB_TEST_TAB||p.id===process.env.HUB_TEST_TAB)&&p.url.startsWith('http://127.0.0.1:5310/?skipOnboarding=1'))
if(!page)throw Error('未找到主城真机页')
const ws=new WebSocket(page.webSocketDebuggerUrl)
await new Promise(r=>ws.onopen=r)
let id=0
const queue=new Map()
const wait=ms=>new Promise(r=>setTimeout(r,ms))
ws.onmessage=({data})=>{
 const m=JSON.parse(data)
 if(m.id)queue.get(m.id)(m)
 if(m.method==='Runtime.exceptionThrown')console.log(m.params.exceptionDetails.exception?.description?.slice(0,230))
 if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')console.log(m.params.args.map(a=>a.description||a.value).join(' ').slice(0,230))
}
async function send(method,params={}){
 const msg=await new Promise(r=>{queue.set(++id,r);ws.send(JSON.stringify({id,method,params}))})
 if(msg.error)throw Error(msg.error.message)
 return msg.result
}
const run=async f=>{
 const m=await send('Runtime.evaluate',{expression:'('+f+')()',returnByValue:true,awaitPromise:true})
 if(m.exceptionDetails)throw Error(m.result.description)
 return m.result.value
}
const shot=async key=>fs.writeFileSync(dir+key+'.jpg',Buffer.from((await send('Page.captureScreenshot',{format:'jpeg',quality:82})).data,'base64'))
const touch=async(type,x,y)=>send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
const tap=async(x,y)=>{await touch('touchStart',x,y);await wait(80);await touch('touchEnd');await wait(600)}
const status=()=>run(()=>{const c=document.querySelector('canvas');return [document.visibilityState,document.hasFocus(),innerWidth,innerHeight,screen.orientation.type,c&&[c.width,c.height],document.body.innerText.slice(0,115)]})
try{
 await send('Runtime.enable')
 if(action==='reload'){await send('Page.reload',{ignoreCache:true});await wait(600)}
 if(action==='wide'){
 for(let i=0;i<90;i++){if(await run(()=>!!document.querySelector('.walk-toggle')))break;await wait(1000)}
 const rect=await run(()=>{const b=document.querySelector('[aria-label="进入全屏"]')||Array.from(document.querySelectorAll('button')).find(b=>b.innerText.includes('一键全屏'));if(!b)return null;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})
 console.log(rect)
 if(rect)await tap(...rect)
 await wait(1800)
 }
 if(action==='play'){
 const stats=await status()
 if(stats[0]!=='visible'||!stats[1]||stats[2]<=stats[3]||stats[5][1]<200)throw Error('缺少前台横屏画布')
 const data={stats,build:await run(()=>document.querySelector('script[type=module]').src)}
 const save=()=>fs.writeFileSync(dir+name+'.json',JSON.stringify(data,null,2))
 const sample=()=>run(async()=>{
 const e=window.__guanglvEngine,frames=[],start=performance.now(),pos=e.getActiveFocusPosition()
 let last=start
 while(last-start<10000){const now=await new Promise(requestAnimationFrame);if(now>last)frames.push(now-last);last=now}
 frames.sort((a,b)=>b-a)
 const tail=frames.slice(0,Math.ceil(frames.length*.01))
 return {fps:frames.length*1000/(last-start),low:1000*tail.length/tail.reduce((a,b)=>a+b),max:frames[0],pos,end:e.getActiveFocusPosition(),size:[innerWidth,innerHeight],focus:document.hasFocus()}
 })
 data.spawn=await sample();save();await shot(name+'-spawn')
 await touch('touchStart',92,315);await wait(100);await touch('touchMove',92,255);await wait(1800);await touch('touchEnd')
 data.walk=await run(()=>window.__guanglvEngine.getActiveFocusPosition());save()
 const find=async selector=>run('()=>{const b=document.querySelector('+JSON.stringify(selector)+'); if(!b)return null;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}')
 for(let i=1;i<=3;i++){
 await tap(...await find('.walk-toggle'))
 if(i===1)await shot(name+'-menu')
 const p=await find('.walk-sheet button:nth-of-type('+i+')')
 if(!p||p[1]>=stats[3])throw Error('按钮不在可点击范围')
 await tap(...p);await wait(1200)
 data['shop'+i]=await run(()=>[window.__guanglvEngine.getActiveFocusPosition(),window.__guanglvM5.getStoreSnapshot().telemetry.nearbyInteractable])
 if(!data['shop'+i][1])throw Error('未进入摊位范围')
 save();await shot(name+'-shop'+i)
 if(i===1){data.market=await sample();save()}
 const interact=await find('button[class*="from-amber-400"]')
 if(!interact)throw Error('未找到互动按钮')
 await tap(...interact);await wait(900)
 data['interaction'+i]=await run(()=>{const h=window.__guanglvM5.getStoreSnapshot();return [h.activeMiniGame&&h.activeMiniGame.gameId,h.economy.stamps.map(s=>s.stampId)]})
 save();await shot(name+'-interaction'+i)
 if(i<3){await run(()=>{window.__guanglvM5.closeAll()});await wait(800)}
 }
 await run(()=>{window.__guanglvEngine.teleportOnFoot([26.3,.2,39],Math.PI)})
 await wait(1200)
 const ride=await run(()=>{const b=Array.from(document.querySelectorAll('button')).find(x=>x.innerText.includes('上车'));if(!b)return null;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})
 if(!ride)throw Error('未找到上车按钮')
 await tap(...ride);await wait(900)
 data.bus=await run(()=>[window.__guanglvEngine.controlMode,window.__guanglvEngine.activeVehicle.kind])
 save();await shot(name+'-bus')
 const gas=await find('[data-testid="mobile-drive-gas"]')||await find('[data-testid="mobile-drive-primary-nitro"]')
 if(gas){
 await touch('touchStart',...gas)
 try{data.drive=await sample()}finally{await touch('touchEnd')}
 save();await shot(name+'-drive')
 }
 
 }
 console.log(await status())
 if(action==='shot'||action==='wide')await shot(name)
}finally{ws.close()}

