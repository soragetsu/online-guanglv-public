import {preview} from '../../apps/web-client/node_modules/vite/dist/node/index.js'
import fs from 'node:fs'
const dir='docs/hub-05/'
await preview({root:'apps/web-client',configFile:'apps/web-client/vite.config.ts',build:{outDir:'dist-hub05'},preview:{host:'127.0.0.1',port:5311,strictPort:true},plugins:[{
 name:'hub-phone',configurePreviewServer(server){
 server.middlewares.use((req,res,next)=>{
 res.setHeader('Cache-Control','no-store')
 if(req.url==='/sample'&&req.method==='POST'){
 let s='';req.on('data',x=>{if(s.length<4096)s+=x})
 req.on('end',()=>{try{fs.appendFileSync(dir+'phone.jsonl',JSON.stringify([Date.now(),JSON.parse(s)])+'\n')}catch{res.statusCode=400}res.end()});return
 }
 if(req.url==='/'){res.writeHead(302,{Location:'/?skipOnboarding=1'});return res.end()}
 if(req.url==='/?skipOnboarding=1'){
 res.setHeader('Content-Type','text/html;charset=utf-8')
 return res.end(fs.readFileSync('apps/web-client/dist-hub05/index.html','utf8').replace('</body>','<script src="/phone.js"></script></body>'))
 }
 if(req.url==='/phone.js'){res.setHeader('Content-Type','text/javascript');return res.end(fs.readFileSync(dir+'phone78.js','utf8'))}
 next()
 })
 }
}]})

