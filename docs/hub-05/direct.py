from pathlib import Path
out=Path(__file__).resolve().parent
src=(out/'loop.py').read_text('utf8')
warm="""
 record('warm',t.evaluate('''()=>{
 const items=[],g=e.renderer,start=performance.now(),before=g.info.programs.length
 e.worldScene.traverse(o=>{if(o.isMesh&&o.name.includes('qilou-architectural-trims')){
 for(let a=o;a;a=a.parent){if(!items.some(x=>x[0]===a))items.push([a,a.frustumCulled,a.visible]);a.visible=true;a.frustumCulled=false}}})
 try{g.render(e.worldScene,e.camera)}finally{for(const [o,flag,v] of items){o.frustumCulled=flag;o.visible=v}}
 return {count:items.length,ms:performance.now()-start,before,after:g.info.programs.length}
 }'''))
 t.wait_for_timeout(1200)
"""
exec(src.replace(' for n in range',warm+' for n in range').replace('single.json','direct.json').replace("single='--single' in sys.argv","single=True").replace("'single' if single","'direct' if single"))

