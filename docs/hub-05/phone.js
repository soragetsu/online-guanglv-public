// 仅供真机兼容性诊断，按本项目使用的等半径圆角绘制。
if(!CanvasRenderingContext2D.prototype.roundRect)CanvasRenderingContext2D.prototype.roundRect=function(x,y,w,h,r=0){
 r=Math.min(Array.isArray(r)?r[0]:r,w/2,h/2)
 this.moveTo(x+r,y)
 this.arcTo(x+w,y,x+w,y+h,r)
 this.arcTo(x+w,y+h,x,y+h,r)
 this.arcTo(x,y+h,x,y,r)
 this.arcTo(x,y,x+w,y,r)
 this.closePath()
}
const report=(key,data)=>fetch('/sample',{method:'POST',body:JSON.stringify({key,data})})
report('启动',[navigator.userAgent,innerWidth,innerHeight])
window.addEventListener('error',ev=>report('异常',ev.message))
let touches=0
document.addEventListener('touchstart',()=>touches++)
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function test(){
 while(!window.__guanglvEngine?.getCurrentWorldMeta()||!document.querySelector('.walk-toggle'))await wait(500)
 const e=window.__guanglvEngine,gl=e.renderer.getContext()
 report('就绪',[e.getCurrentWorldMeta().id,e.renderPipeline.getQualityTier(),gl.drawingBufferWidth,gl.drawingBufferHeight])
 await wait(2500)
 for(let i=0;i<6;i++){
 let start=performance.now(),last=start,dt=[]
 while(last-start<10000){await new Promise(requestAnimationFrame);let now=performance.now();dt.push(now-last);last=now}
 dt.sort((a,b)=>b-a)
 const tail=dt.slice(0,Math.ceil(dt.length*.01))
 report('采样',{i,fps:dt.length*1000/(last-start),low:1000*tail.length/tail.reduce((a,b)=>a+b),worst:dt[0],touches,view:[innerWidth,innerHeight],pos:e.getActiveFocusPosition(),menu:document.querySelector('.walk-toggle')?.innerText,visible:document.visibilityState})
 if(i===0||i===2||i===4){
 const btn=document.querySelector('.walk-toggle')
 if(!btn)break
 if(!document.querySelector('.walk-sheet'))btn.click()
 await wait(400)
 const target=document.querySelectorAll('.walk-sheet button')[i/2]
 report('游单',[target?.innerText,target?.getBoundingClientRect().bottom,innerHeight])
 target?.click()
 await wait(1200)
 report('到摊',window.__guanglvM5.getStoreSnapshot().telemetry.nearbyInteractable)
 }
 }
 report('完成',touches)
}
test().catch(err=>report('失败',String(err)))

