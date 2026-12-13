from pathlib import Path
import json
from playwright.sync_api import sync_playwright

out = Path(__file__).resolve().parent
with sync_playwright() as p:
    browser = p.chromium.launch(args=['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'])
    page = browser.new_page(viewport={'width': 1920, 'height': 1080})
    page.goto('http://127.0.0.1:5310/?skipOnboarding=1', wait_until='domcontentloaded')
    page.wait_for_function('()=>window.__guanglvSpatialAudit && window.__guanglvEngine?.getCurrentWorldMeta()',timeout=90000)
    # 按每组三色灯珠亮度最高的通道识别亮灯位置，采样一个完整周期。
    result = page.evaluate("""async () => {
      const e=window.__guanglvEngine, lamps=e.worldScene.getObjectByName('hub-traffic-signal-bulbs');
      const states=[], start=performance.now();
      while(performance.now()-start < 25500){
        const a=lamps.instanceColor.array;
        const phase=[];
        for (let i=0; i<a.length; i+=9) {
          const rgb=Array.from(a.slice(i,i+9));
          phase.push('红黄绿'[Math.floor(rgb.indexOf(Math.max(...rgb))/3)]);
        }
        const s=phase.join('');
        if (states.at(-1)!==s) states.push(s);
        await new Promise(r=>setTimeout(r,100));
      }
      return states;
    }""")
    expected = [''.join(ns if axis=='n' else ew for axis in 'nnenneenn')
                for ns,ew in [('红','绿'),('红','黄'),('绿','红'),('黄','红')]]
    print(result, expected)
    (out/'signals.json').write_text(json.dumps(result, ensure_ascii=False),encoding='utf8')
    assert set(result)==set(expected)
    assert all(expected[(expected.index(a)+1)%4]==b for a,b in zip(result,result[1:]))
    browser.close()

