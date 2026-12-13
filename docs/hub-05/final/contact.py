from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,base64
out=Path(__file__).resolve().parent
pics=sys.argv[2:]
with sync_playwright() as p:
 b=p.chromium.launch()
 t=b.new_page(viewport={'width':960,'height':220*((len(pics)+1)//2)})

 t.set_content('<style>*{margin:0}body{background:#101e28}img{width:480px;height:220px;object-fit:contain;display:inline-block;vertical-align:top}</style>'+''.join('<img src="'+'data:image/jpeg;base64,'+base64.b64encode((out/(n+'.jpg')).read_bytes()).decode()+'">' for n in pics))
 t.screenshot(path=out/(sys.argv[1]+'.jpg'),quality=86)
 b.close()
