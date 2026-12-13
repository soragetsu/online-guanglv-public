from pathlib import Path
out=Path(__file__).resolve().parent
src=(out/'loop.py').read_text('utf8')
warm="""
 record('warm',t.evaluate('''()=>{
 const items=[],g=e.renderer,start=performance.now(),before=g.info.programs.length
 e.worldScene.traverse(o=>{if(o.isMesh&&o.name.includes('qilou-architectural-trims')){
 items.push([o,o.frustumCulled]);o.frustumCulled=false}})
 try{e.renderActiveWorld(.016)}finally{for(const [o,flag] of items)o.frustumCulled=flag}
 return {count:items.length,ms:performance.now()-start,before,after:g.info.programs.length}
 }'''))
 t.wait_for_timeout(1200)
"""
exec(src.replace(' for n in range',warm+' for n in range').replace('single.json','warm.json').replace("single='--single' in sys.argv","single=True").replace("'single' if single","'warm' if single"))
