from pathlib import Path
s=Path("scripts/gl_tongling.py").read_text(encoding="utf8")
s=s.replace('rows.reverse()', 'rows=rows[:5][::-1]').replace('[-149,-80.8,-113]', '[-221,0.2,-28]').replace("  result=ev(", """  ev('''()=>{let r=e.renderer,old=r.renderBufferDirect;window.slow=[];r.renderBufferDirect=function(...args){let start=performance.now(),result=old.apply(this,args),dt=performance.now()-start;if(dt>2){let names=[],o=args[4];while(o){names.push(o.name||o.type);o=o.parent}let m=args[3];slow.push([start,dt,names,m.name,m.type,m.map?.image?.width,m.map?.image?.height,e.player.getPosition()])}return result}}''')
  session=p.context.new_cdp_session(p)
  session.send('Profiler.enable')
  session.send('Profiler.start')
  result=ev(""").replace("  p.keyboard.up('w')","""  (out/'slow.json').write_text(json.dumps(ev('slow'),ensure_ascii=False))
  profile=session.send('Profiler.stop')['profile']
  (out/'profile.json').write_text(json.dumps(profile))
  p.keyboard.up('w')""").replace('len(tr)==57','len(tr)==5')
exec(s)
