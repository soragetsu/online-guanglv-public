import {preview} from '../apps/web-client/node_modules/vite/dist/node/index.js'
import fs from 'node:fs'
const dir='docs/verify-gl-world-05/wechat/'
const rows=fs.readFileSync('docs/gl-world-04/alignment.csv','utf8').trim().split(/\r?\n/).slice(1).map(line=>{
 const [s,x,z,y]=line.split(',').map(Number)
 return [x,y,z,s]
})
if(rows.length!==57||rows.flat().some(x=>!Number.isFinite(x)))throw Error('步道采样点异常')
fs.mkdirSync(dir+'runs',{recursive:true})
await preview({root:'apps/web-client',configFile:'apps/web-client/vite.config.ts',build:{outDir:'dist-gl05'},preview:{host:'127.0.0.1',port:5307,strictPort:true},plugins:[{
 name:'gl-phone',configurePreviewServer(server){
 server.middlewares.use((req,res,next)=>{
 res.setHeader('Cache-Control','no-store')
 const id=req.url.match(/^\/sample\/(\d{13}-[a-z0-9]{1,8})$/)?.[1]
 if(id&&req.method==='POST'){
 let s='';req.on('data',x=>{if(s.length<4096)s+=x})
 req.on('end',()=>{try{fs.appendFileSync(dir+'runs/'+id+'.jsonl',JSON.stringify([Date.now(),JSON.parse(s)])+'\n')}catch{res.statusCode=400;return res.end('记录失败')}res.end('ok')});return
 }
 if(req.url==='/'){
 console.log('入口',new Date(),req.headers['user-agent']?.match(/MicroMessenger\/[^ ]+/)?.[0])
 res.setHeader('Content-Type','text/html;charset=utf-8')
 return res.end('<meta name="viewport" content="width=device-width"><h2>古龙山 · 微信真机测试</h2>请保持亮屏，即将自动上艇，关闭页面停止。<script>setInterval(()=>fetch("/ready").then(r=>r.text()).then(t=>{if(t==="yes")location.replace("/?world=world-gulongshan&skipOnboarding=1&stop=launch")}),2000)</script>')
 }
 if(req.url==='/ready')return res.end(fs.existsSync(dir+'test.js')?'yes':'no')
 if(req.url.startsWith('/?world=')){
 res.setHeader('Content-Type','text/html;charset=utf-8')
 return res.end(fs.readFileSync('apps/web-client/dist-gl05/index.html','utf8').replace('<head>','<head><script src="/test.js"></script>'))
 }
 if(req.url==='/test.js'){res.setHeader('Content-Type','text/javascript');return res.end('const trail='+JSON.stringify(rows)+';\n'+fs.readFileSync(dir+'test.js','utf8'))}
 next()
 })
 }
}]})
