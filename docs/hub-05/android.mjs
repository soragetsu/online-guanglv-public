import fs from 'node:fs'
const port=process.argv[2],list=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()
const page=list.find(p=>p.url.startsWith('http://127.0.0.1:5311/'))
if(!page)throw Error('未找到真机测试页面')
const ws=new WebSocket(page.webSocketDebuggerUrl)
let id=0
const send=(method,params={})=>ws.send(JSON.stringify({id:++id,method,params}))
ws.onmessage=({data})=>{
 const m=JSON.parse(data)
 if(m.method==='Runtime.exceptionThrown')console.log(m.params.exceptionDetails.exception?.description?.slice(0,300),m.params.exceptionDetails.url)
 if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')console.log(m.params.args.map(a=>a.description||a.value).join(' ').slice(0,400));if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')console.log(m.params.entry.text.slice(0,180));if(m.result?.result){
 const val=m.result.result.value
 if(typeof val==='string'&&val.startsWith('data:image/jpeg')){fs.writeFileSync('docs/hub-05/'+process.argv[3]+'.jpg',Buffer.from(val.split(',')[1],'base64'));ws.close()}
 else console.log(val||m.result.result.description)
}
 if(m.result?.data)fs.writeFileSync('docs/hub-05/'+process.argv[3]+'.jpg',Buffer.from(m.result.data,'base64'))
 if(m.error)console.log(m.error)
}
ws.onopen=()=>{
 send('Runtime.enable');send('Log.enable')
 send('Page.bringToFront')
 if(process.argv[3]==='reload')send('Page.reload',{ignoreCache:true})
 else if(process.argv[3]==='shops'){
 send('Runtime.evaluate',{awaitPromise:true,expression:"("+async function(){
 const wait=()=>new Promise(r=>setTimeout(r,450)),results=[]
 const e=window.__guanglvEngine
 for(let i=0;i<3;i++){
 if(!document.querySelector('.walk-sheet'))document.querySelector('.walk-toggle').click()
 await wait()
 const btn=document.querySelectorAll('.walk-sheet button')[i],name=btn.innerText
 btn.click()
 await wait()
 results.push([name,e.getActiveFocusPosition()])
 }
 return JSON.stringify(results)
 }+")()"})
 setTimeout(()=>ws.close(),12000)
 return
}
else if(process.argv[3].startsWith('gpu')){
 send('Runtime.evaluate',{expression:"("+function(stall){
 const e=window.__guanglvEngine,g=e.renderer,box=e.container,old=box.style.height
 try{
 if(box.clientHeight<2)box.style.height=innerHeight+'px'
 e.triggerResize()
 const a=e.camera
 if(stall){a.position.set(143.6,1.9,8.8);a.lookAt(139.5,1.9,8)}else{a.position.set(0,3,50);a.lookAt(0,4,0)};a.updateMatrixWorld(true)
 e.renderActiveWorld(.016)
 return g.domElement.toDataURL('image/jpeg',.9)
 }finally{box.style.height=old;e.triggerResize()}
 }+")("+(process.argv[3]==="gpu-stall")+")"})
 setTimeout(()=>ws.close(),30000).unref()
 return
}
else {
 send('Runtime.evaluate',{expression:"JSON.stringify([document.visibilityState,innerWidth,innerHeight,document.body.innerText.slice(0,160),typeof window.__guanglvEngine,Array.from(document.querySelectorAll('canvas')).map(c=>[c.width,c.height,c.clientWidth,c.clientHeight]),document.hasFocus(),performance.now()])"})
 send('Page.captureScreenshot',{format:'jpeg',quality:85})
 }
 setTimeout(()=>ws.close(),3500)
}





