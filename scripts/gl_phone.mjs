const target=(await (await fetch('http://127.0.0.1:9535/json/list')).json()).find(t=>t.url.startsWith('http://127.0.0.1:5305/')||t.url.startsWith('http://127.0.0.1:5306/'))
const ws=new WebSocket(target.webSocketDebuggerUrl)
await new Promise(r=>ws.onopen=r)
let id=0
function call(method,params={}){return new Promise(resolve=>{ws.onmessage=e=>{let m=JSON.parse(e.data);if(m.id===id)resolve(m.result??m.error);else if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')console.log(m.params.args.map(x=>x.description||x.value).join(' ').slice(0,450));else if(m.method==='Runtime.exceptionThrown')console.log(m.params.exceptionDetails.exception?.description?.slice(0,180))};ws.send(JSON.stringify({id:++id,method,params}))})}
const ev=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})).result?.value
await call('Runtime.enable')
const action=process.argv[2]
if(['falls','launch'].includes(action))await call('Page.navigate',{url:'http://127.0.0.1:5306/?world=world-gulongshan&skipOnboarding=1&stop='+action+'&rev=2'})
else{
console.log(await ev(`(async()=>{
const e=window.__guanglvEngine,r=e.renderer
if('${action}'==='raft')e.sendWorldCommand('rafting-start',{mode:'fun'})
await new Promise(resolve=>setTimeout(resolve,1500))
const start=performance.now(),pos=e.getLocalPosePacket().position,dt=[]
let prev=start
while(performance.now()-start<10000){await new Promise(requestAnimationFrame);const now=performance.now();dt.push(now-prev);prev=now}
dt.sort((a,b)=>b-a)
return {action:'${action}',pos,end:e.getLocalPosePacket().position,quality:e.renderPipeline.getQualityTier(),width:r.domElement.width,height:r.domElement.height,fps:dt.length*1000/(prev-start),peak:dt[0],p99:dt[Math.floor(dt.length*.01)],frames:dt.length,screen:document.body.innerText.slice(-180)}
})()`))
}
if(['pier','raft','pool'].includes(action)){
 const img=await call('Page.captureScreenshot',{format:'jpeg',quality:76})
 if(img.data)(await import('node:fs')).writeFileSync('docs/verify-gl-world-05/mi11/'+action+'.jpg',Buffer.from(img.data,'base64'))
}
ws.close()


