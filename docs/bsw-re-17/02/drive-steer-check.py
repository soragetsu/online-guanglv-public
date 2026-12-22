"""按键经引擎入口驾驶。快测只调游戏时钟，不替换车辆控制或物理。"""
import json
import sys
import math
from measure import folder, open_game, sync_playwright
from shapely.geometry import LineString, Point

layout = json.loads((folder.parents[2]/'worlds/world-baishawan/src/layout.json').read_text(encoding='utf8'))
road = LineString(layout['road'])
short = 'short' in sys.argv
fast = 'fast' in sys.argv
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome', args=['--enable-gpu','--ignore-gpu-blocklist'])
    page, device = open_game(browser)
    page.on('console', lambda msg: print(msg.text[:500]) if 'Shader Error' in msg.text else None)
    keys = page.keyboard
    wait = page.wait_for_timeout
    def press(key):
        keys.down(key)
        page.evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))")
        keys.up(key)
        wait(140)

    kind = next((x for x in sys.argv if x in ['bus','taxi','suv','escooter']), 'convertible')
    if kind != 'convertible':
        page.evaluate("""async kind=>{
          const {position:pos,yaw}=engine.getCurrentWorldMeta().spawnPoint;
          const actor=await engine.currentWorldCtx.spawnVehicle({id:'check-'+kind,kind,name:kind,position:pos,yaw});
          engine.enterVehicle(actor);
        }""", kind)
        wait(350)
    else:
        press('f')
    page.evaluate("([x,y,h])=>engine.vehicle.teleport([x,h+0.65,-y],-0.45)", layout['road'][0])
    print(page.evaluate('[engine.getControlMode(),engine.vehicle.kind]'))
    page.evaluate("""fast=>{
        window.track=[];
        const car=engine.vehicle;
        window.rescues=0;
        const teleport=car.teleport.bind(car);
        car.teleport=(...params)=>{rescues++; return teleport(...params)};
        let time=0;
        const record=()=>{
          if(engine.getCurrentWorldMeta()?.id!=='world-baishawan'||engine.transitions.isBusy()) return;
          if(fast) engine.lastFrameTime=performance.now()-36;
          if(performance.now()-time>55){
            time=performance.now();
            track.push([time,...car.getPosition(),car.getYaw(),car.getForwardSpeed()]);
          }
          requestAnimationFrame(record);
        };
        requestAnimationFrame(record);
    }""", fast)
    keys.down('w')
    trace = []
    previous = None
    stopped = 0
    departures = []
    reverse = []
    for i in range(4200):
        wait(90 if fast else 180)
        data = page.evaluate("""()=>[engine.getCurrentWorldMeta()?.id,engine.transitions.isBusy(),engine.vehicle.getPosition(),
          engine.vehicle.getForwardSpeed(),document.querySelector('.bay-guide')?.innerText,rescues,
          engine.vehicle.getYaw()]""")
        world, busy, pos, speed, message, rescues, yaw = data
        station = road.project(Point(pos[0], -pos[2]))
        here = road.interpolate(station)
        ahead = road.interpolate(min(road.length, station + max(8, abs(speed) * 0.7)))
        desired = math.atan2(-(ahead.x - here.x), ahead.y - here.y)
        difference = (desired - yaw + math.pi) % (2 * math.pi) - math.pi
        keys.up('a')
        keys.up('d')
        if difference > 0.11:
            keys.down('a')
        elif difference < -0.11:
            keys.down('d')
        if busy or world != 'world-baishawan':
            print('过门', data)
            break
        point = Point(pos[0], -pos[2])
        station = road.project(point)
        if i%25 == 0 or message != previous:
            print(i, round(station,1), round(road.distance(point),2), [round(p,2) for p in pos],round(speed,2),round(difference,2), message,rescues)
        if not short and message and message.startswith('按 H') and previous != message:
            press('h')
        previous=message
        stopped = stopped+1 if abs(speed)<.25 else 0
        if stopped > 2:
            if message and ('主滩下车' in message or '下车游览' in message):
                keys.up('w')
                wait(180)
                if not departures and not short:
                    press('h')
                elif departures:
                    press('f')
                    print('落脚',page.evaluate('engine.player.getPosition()'))
                    press('f')
                    assert page.evaluate('engine.getControlMode()') == 'driving'
                    keys.down('s')
                    page.wait_for_function("engine.vehicle.getForwardSpeed() < -1.4",timeout=4000)
                    keys.up('s')
                    wait(65 if fast else 320)
                    moved = page.evaluate('engine.vehicle.getPosition()')
                    reverse.append(round(math.dist(moved, pos), 3))
                    print('倒车',reverse[-1])
                departures.append([round(station,2),pos])
                keys.down('w')
                stopped=0
            elif stopped > 16:
                print('滞留',data)
                break
    keys.up('w')
    trace=page.evaluate('track')
    if busy:
        page.wait_for_function("engine.getCurrentWorldMeta()?.id==='world-hub-port' && !engine.transitions.isBusy()",timeout=65000)
    world=page.evaluate('engine.getCurrentWorldMeta()?.id')
    print('终点',world,departures,len(trace), '倒车',reverse)
    name = ('short' if short else kind)+('-fast' if fast else '')
    rows = [[round(x,3) for x in sample] for sample in trace]
    (folder/(name+'.json')).write_text(json.dumps(dict(world=world,departures=departures,reverse=reverse,rescues=rescues,trace=rows)),encoding='utf8')
    browser.close()
    assert world=='world-hub-port' and len(departures)==(1 if short else 7) and len(reverse)==(0 if short else 6) and all(distance>0.28 for distance in reverse) and rescues==0

