"""沿通灵步道采样正反机位，按完整帧记录各场景的绘制贡献。"""
import ast,csv,json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
hook=next(ast.literal_eval(n.value) for n in ast.parse(Path('scripts/gl_check.py').read_text('utf8')).body if isinstance(n,ast.Assign) and getattr(n.targets[0],'id','')=='hook')
rows=[[float(r[k]) for k in ['x_m','y_m','z_m','s_m']] for r in csv.DictReader(open('docs/gl-world-04/alignment.csv'))]
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True,args=['--ignore-gpu-blocklist','--enable-webgl','--use-gl=angle'])
 p=b.new_page(viewport=dict(width=1920,height=1080)); errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(f'http://127.0.0.1:{sys.argv[2]}/?world=world-gulongshan&skipOnboarding=1&stop=tongling')
 p.wait_for_function('window.__guanglvM5?.getStoreSnapshot().isReady&&window.__guanglvEngine?.currentWorld?.tongling')
 print(p.evaluate(hook),flush=True);p.wait_for_timeout(1300)
 data=p.evaluate('''async rows=>{let result=[];for(let dir of [1,-1]){
 for(let i=0;i<rows.length-1;i++){
 let [x,y,z,s]=rows[i], [u,v,w]=rows[i+1],a=Math.atan2(x-u,z-w);
 e.teleportOnFoot([x,y+.2,z],a);e.input.alignCameraTo(a,.14);
 for(let k=0;k<10;k++)await new Promise(requestAnimationFrame);
 result.push({dir,s,frame:framesGL.at(-1),counts:distribution});
 }rows.reverse()}return result}''',rows)
 (out/'scan.json').write_text(json.dumps(data,ensure_ascii=False,indent=1),encoding='utf8')
 for r in sorted(data,key=lambda r:-r['frame'][1])[:2]:print(r)
 assert len(data)==112 and not errors,errors
 assert max(item['frame'][1] for item in data)<=125
