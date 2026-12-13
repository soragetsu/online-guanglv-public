from pathlib import Path
out=Path(__file__).resolve().parent
src=(out/'loop.py').read_text('utf8')
warm="""
 record('warm',t.evaluate('''()=>{
 const items=[],g=e.renderer,start=performance.now(),before=g.info.programs.length
 const a=e.camera,pos=a.position.clone(),q=a.quaternion.clone()
 a.position.set(45,4,-148);a.lookAt(65,2,-147);a.updateMatrixWorld(true)
 try{e.renderActiveWorld(.016)}finally{a.position.copy(pos);a.quaternion.copy(q);a.updateMatrixWorld(true)}
 return {ms:performance.now()-start,before,after:g.info.programs.length}
 }'''))
 t.wait_for_timeout(1200)
"""
exec(src.replace("60000)","19000)").replace(' for n in range',warm+' for n in range').replace('single.json','view.json').replace("single='--single' in sys.argv","single=True").replace("'single' if single","'view' if single"))

