"""在高潮、低潮和外海软界实测入水后转身返滩。"""
import json
from measure import sync_playwright, open_game, folder

with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',args=['--enable-gpu','--ignore-gpu-blocklist'])
    page,device=open_game(browser)
    results=[]
    def sample():
        return page.evaluate("""()=>({position:engine.player.root.position.toArray(),text:document.querySelector('.bay-guide')?.innerText,swimming:engine.isWorldActivityActive()})""")
    for hour, offshore in [(7.5,12),(13.5,12),(10.5,157)]:
        page.evaluate("""([hour,y])=>{
            engine.updateEnvironment({timeMode:'paused',timeHours:hour,weatherMode:'manual',weather:'clear'});
            engine.teleportOnFoot([0,-.9,-y],0);
            engine.input.alignCameraTo(0);
        }""",[hour,offshore])
        page.wait_for_timeout(950)
        start=sample()
        print('入水',hour,start)
        page.keyboard.down('w')
        page.wait_for_timeout(1600)
        edge=sample()
        print('转向',edge)
        page.evaluate("engine.input.alignCameraTo(Math.PI)")
        page.wait_for_function("engine.player.root.position.z>2",timeout=90000)
        page.keyboard.up('w')
        page.wait_for_timeout(500)
        end=sample()
        print('返滩',end)
        results.append(dict(hour=hour,start=start,edge=edge,end=end))
    browser.close()
(folder/'tide.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
assert all(row['start']['swimming'] and not row['end']['swimming'] and row['end']['position'][2]>2 for row in results)
assert -158<results[-1]['edge']['position'][2]<-157

