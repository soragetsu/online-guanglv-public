from pathlib import Path
from playwright.sync_api import sync_playwright

# 仅在独立测试库运行。一个真实渲染端，另一个页面运行同版本联机客户端。
origin = 'http://127.0.0.1:5327'
output = Path(__file__).parent
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(args=[
        '--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist',
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    ])
    page = browser.new_page(viewport={'width': 1920, 'height': 1080})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(origin + '/?skipOnboarding=1', wait_until='domcontentloaded')
    page.wait_for_selector('.bg-compass', timeout=60000)
    page.evaluate("""() => {
        window.engine = window.__guanglvEngine;
        engine.updateEnvironment({ timeMode:'paused', timeHours:15, weatherMode:'manual', weather:'clear' });
    }""")
    page.wait_for_function('engine.remotePlayers.localSessionId')
    clients = browser.new_page()
    clients.goto(origin + '/api/health')
    page.bring_to_front()
    clients.evaluate("""async () => {
        const { MultiplayerClient } = await import('/src/services/multiplayer-client.ts');
        window.peers = [];
        window.updates = 0;
        window.ready = 0;
        window.pose = (i, tick) => ({
            position: [-8 + i % 6 * 3 + Math.sin(tick / 12), .18, 31 + Math.floor(i / 6) * 4],
            mode: 'on-foot', anim: tick ? 'walk' : 'idle', vehicleKind: null, yaw: 0, speedKmh: tick ? 4 : 0
        });
        for (let i = 0; i < 12; i++) {
            const response = await fetch('/api/auth/bootstrap', { method:'POST', headers:{'Content-Type':'application/json'}, body:'{}' });
            const session = await response.json();
            const peer = new MultiplayerClient({
                onSnapshot: () => ready++,
                onPlayerUpdated: () => updates++,
            });
            peers.push(peer);
            peer.connect(session.token, 'world-hub-port', pose(i, 0));
        }
    }""")
    clients.wait_for_function('ready === 12')
    count = 'engine.remotePlayers.getRemotePlayersCount()'
    page.wait_for_function(count + ' === 12')
    page.wait_for_timeout(4200)
    page.screenshot(path=output / 'multi.jpg', quality=88)
    clients.evaluate("""() => {
        window.tick = 0;
        updates = 0;
        window.timer = setInterval(() => {
            tick++;
            peers.forEach((peer, i) => peer.sendPose(pose(i, tick)));
        }, 84);
    }""")
    print(page.evaluate("""() => new Promise(resolve => {
        const intervals = [];
        let last, start;
        function sample(now) {
            if (!start) start = now;
            if (last) intervals.push(now - last);
            last = now;
            if (now - start < 60000) return requestAnimationFrame(sample);
            intervals.sort((a,b) => b-a);
            const fps = a => a.length * 1000 / a.reduce((x,y) => x+y);
            resolve([fps(intervals), fps(intervals.slice(0, Math.ceil(intervals.length / 100))),
                     intervals[0], engine.remotePlayers.getRemotePlayersCount()]);
        }
        requestAnimationFrame(sample);
    })"""), flush=True)
    print(clients.evaluate("() => { clearInterval(timer); return [tick, updates] }"))
    page.wait_for_timeout(300)
    expected = clients.evaluate('Math.round(Math.sin(tick / 12) * 100) / 100')
    actual = page.evaluate('Array.from(engine.remotePlayers.entries.values(), entry => entry.targetPos.x)')
    assert len(actual) == 12 and all(abs(x - (-8 + i // 2 * 3 + expected)) < .011 for i, x in enumerate(sorted(actual)))
    clients.evaluate("peers[0].switchWorld('world-gulongshan', pose(0, 0))")
    page.wait_for_function(count + ' === 11')
    clients.evaluate("peers[0].switchWorld('world-hub-port', pose(0, 0))")
    page.wait_for_function(count + ' === 12')
    clients.evaluate('peers.forEach(peer => peer.dispose())')
    page.wait_for_function(count + ' === 0')
    assert not errors, errors
    print('位置校验、切换房间与离线清理通过')
    browser.close()
