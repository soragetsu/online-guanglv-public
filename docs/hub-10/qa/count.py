from pathlib import Path
src=Path('docs/hub-10/v2/walk.py').read_text('utf8')
src=src[:src.index(' wait(1300)')]+" wait(4000)\n"+src[src.index(" src=(out.parents"):]
src=src.replace("5323","5336").replace("g.render(e.worldScene,a);","""let hist={};const old=g.renderBufferDirect;g.renderBufferDirect=function(...args){let obj=args[4],key=obj.parent.name||obj.name||obj.type;hist[key]=(hist[key]||0)+1;return old.apply(this,args)};g.render(e.worldScene,a);g.renderBufferDirect=old;""").replace("return dc","return [dc,hist]").replace("cams[:6]","[cams[0],cams[5]]")
exec(src)
