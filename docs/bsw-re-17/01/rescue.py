"""验证越界车辆从海岸软边界回到已测车道。"""
import json
from pathlib import Path
from measure import open_game, sync_playwright

folder = Path(__file__).parent
script = """async scenarios => {

  const results=[];
  const car=engine.vehicle;
  const original=car.teleport.bind(car);
  window.guardMoves=[];
  car.teleport=(...args)=>{guardMoves.push(args[0]);return original(...args);};
  for(const [name,point] of scenarios){
    guardMoves.length=0;
    car.teleport(point,0);
    guardMoves.length=0;
    await new Promise(resolve=>setTimeout(resolve,950));
    const position=car.getPosition();
    results.push({name,position,corrections:guardMoves.length,corrected:guardMoves.some(p=>p[0]!==point[0]||p[2]!==point[2])});
  }
  car.teleport=original;
  return results;
}"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-gpu", "--ignore-gpu-blocklist"])
    page, device = open_game(browser)
    page.keyboard.press("f", delay=70)
    page.wait_for_function("engine.getControlMode()==='driving'", timeout=8000)
    page.wait_for_timeout(350)
    routes = page.evaluate(script, [
        ['越过东侧陆界',[479,5,0]],
        ['驶入西侧外海',[-125,2,-138]]
    ])
    browser.close()

data={"device":device,"rescue":routes}
(folder/"rescue.json").write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf8")
print(json.dumps(data,ensure_ascii=False,indent=2))
assert all(row["corrected"] and row["corrections"] >= 1 for row in routes), "救援未命中海岸边界"
