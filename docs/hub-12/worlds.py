from playwright.sync_api import sync_playwright

# 开发版独立端口，运行前确保同一后端没有其他玩家。
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(args=['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'])
    page = browser.new_page(viewport={'width': 1920, 'height': 1080})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto('http://127.0.0.1:5327/?skipOnboarding=1', wait_until='domcontentloaded')
    page.wait_for_selector('.bg-compass', timeout=60000)
    page.evaluate("""() => {
        window.engine = window.__guanglvEngine;
        window.clearDay = () => engine.updateEnvironment({
            timeMode: 'paused', timeHours: 15, weatherMode: 'manual', weather: 'clear'
        });
        clearDay();
        window.oldScenes = [];
        window.expected = 0;
        window.released = 0;
        window.sent = 0;
        window.ticks = 0;
        const send = WebSocket.prototype.send;
        WebSocket.prototype.send = function(data) {
            if (typeof data === 'string' && JSON.parse(data).type === 'pose') sent++;
            return send.call(this, data);
        };
        for (const npc of engine.currentWorld.npcCrowd.npcs) {
            npc.root.traverse(object => {
                if (!object.isBone) return;
                const update = object.updateMatrixWorld;
                object.updateMatrixWorld = function(force) {
                    ticks++;
                    update.call(this, force);
                };
            });
        }
    }""")
    page.wait_for_function("engine.remotePlayers.localSessionId && engine.player.isRestingOnGround()")
    page.evaluate("() => { sent = 0; ticks = 0 }")
    page.wait_for_timeout(10000)
    print('静止位置包、骨骼更新、休眠状态', page.evaluate('[sent, ticks, engine.player.isRestingOnGround()]'))
    page.keyboard.press('Space', delay=250)
    assert page.evaluate('engine.player.getPosition()[1] > 0.8')
    page.wait_for_function('engine.player.isRestingOnGround()')
    page.keyboard.down('w')
    page.wait_for_timeout(1500)
    page.keyboard.up('w')
    assert page.evaluate('engine.player.getPosition()[2] < 46')
    page.evaluate('engine.teleportOnFoot([0, 0, 50], -.22)')
    session = page.context.new_cdp_session(page)
    for destination in ['world-gulongshan', 'world-hub-port'] * 6:
        assert page.evaluate("""destination => {
            oldScenes.push(new WeakRef(engine.worldScene));
            window.previous = engine.worldPhysics;
            engine.worldScene.traverse(object => {
                // 烟尘和胎印由引擎跨场景复用。
                if (!object.isInstancedMesh || object.parent?.name === 'vehicle-dynamics-fx-layer') return;
                expected++;
                function countRelease() {
                    released++;
                    object.removeEventListener('dispose', countRelease);
                }
                object.addEventListener('dispose', countRelease);
            });
            return engine.travelTo(destination);
        }""", destination)
        page.wait_for_function(
            "id => engine.getCurrentWorldMeta()?.id === id && !engine.transitions.isBusy()",
            arg=destination, timeout=75000,
        )
        if destination == 'world-hub-port':
            page.evaluate('() => { engine.teleportOnFoot([0, 0, 50], -.22); clearDay() }')
        page.wait_for_timeout(3200)
        session.send('HeapProfiler.collectGarbage')
        result = page.evaluate("""() => ({
            物理释放: previous.disposed && previous.world === null,
            遮蔽场景正确: engine.renderPipeline.n8aoPass.scene === engine.worldScene,
            残留场景: oldScenes.filter(ref => ref.deref()).length,
            实例释放: released, 实例总数: expected,
            刚体: engine.worldPhysics.world.bodies.len(),
            碰撞体: engine.worldPhysics.world.colliders.len(),
            着色程序: engine.renderer.info.programs.length,
            ...engine.renderer.info.memory
        })""")
        result['堆MiB'] = round(session.send('Runtime.getHeapUsage')['usedSize'] / 1048576, 1)
        print(destination, result, flush=True)
        assert result['物理释放'] and result['遮蔽场景正确']
        assert result['实例释放'] == result['实例总数']
    assert not result['残留场景'] and not errors, errors
    browser.close()
