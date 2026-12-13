from pathlib import Path
out=Path(__file__).resolve().parent
src=(out/'loop.py').read_text('utf8')
probe="""
 c=t.context.new_cdp_session(t)
 c.send('Profiler.enable')
 c.send('Profiler.start')
 t.evaluate('''()=>{
 const gl=e.renderer.getContext(),events=window.events=[]
 for(const [obj,keys] of [[gl,['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','getProgramInfoLog','getProgramParameter','linkProgram','compileShader','texImage2D','bufferData','getUniformLocation','getActiveUniform','useProgram','getShaderParameter']],[e,['renderActiveWorld']],[e.renderer,['render','compile','renderBufferDirect']]]){
 for(const k of keys){const original=obj[k];if(!original)continue
 obj[k]=function(...args){const start=performance.now();try{return original.apply(this,args)}finally{const ms=performance.now()-start;if(ms>15)events.push([start,k,ms,e.getActiveFocusPosition(),e.renderer.info.programs.length,k==='renderBufferDirect'?[args[3].type,args[3].name,args[4].name,args[4].parent?.name,args[4].parent?.parent?.name]:null])}}
 }}
 new PerformanceObserver(list=>events.push(...list.getEntries().map(r=>[r.startTime,'长任务',r.duration]))).observe({type:'longtask'})
 }''')
"""
finish="""
 profile=c.send('Profiler.stop')['profile']
 events=t.evaluate('()=>events')
 nodes={n['id']:n for n in profile['nodes']}
 parents={child:n['id'] for n in profile['nodes'] for child in n.get('children',[])}
 from collections import Counter
 stats=Counter()
 for sid,dt in zip(profile['samples'],profile['timeDeltas']):
  stack=[]
  while sid:
   f=nodes[sid]['callFrame']
   stack.append([f['functionName'],f['url'].split('/')[-1],f['lineNumber'],f['columnNumber']])
   sid=parents.get(sid)
  stats[str(stack[:7])]+=dt
 (out/'material.json').write_text(json.dumps([events,stats.most_common(30)],ensure_ascii=False,indent=2),encoding='utf8')
"""
exec(src.replace(' for n in range',probe+' for n in range').replace(' b.close()',finish+' b.close()').replace('east.json','material-run.json').replace('east="--east" in sys.argv','east=True').replace("single='--single' in sys.argv","single=True"))

