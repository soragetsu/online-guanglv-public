"""在 weather-dev 预览中复测四个机位和触屏驾驶。"""
import csv
import json
import math
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

folder = Path(__file__).parent
cameras = json.loads((folder / '../../bsw-re-16/01/layout.json').read_text(encoding='utf8'))['cameras']
cameras['aerial'] = dict(eye=[15, -147, 168], target=[0, 27, 0], focal=21)
url = 'http://127.0.0.1:5711/?world=world-baishawan&skipOnboarding=1&quality=balanced'


def open_game(browser, mobile=False):
    size = (412, 915) if mobile else (1920, 1080)
    page = browser.new_page(viewport=dict(zip(('width', 'height'), size)),
                            device_scale_factor=1, is_mobile=mobile, has_touch=mobile)
    page.on('pageerror', lambda error: print('异常', error))
    page.route('**/api/auth/bootstrap', lambda route: route.abort())
    page.goto(url, wait_until='domcontentloaded')
    page.wait_for_function("window.__guanglvEngine?.worldScene && window.__guanglvEngine?.getCurrentWorldMeta()?.id === 'world-baishawan'", timeout=90000)
    device = page.evaluate("""() => {
      window.engine = window.__guanglvEngine;
      const gl = engine.renderer.getContext();
      engine.updateEnvironment({timeMode:'paused',timeHours:10.5,weatherMode:'manual',weather:'clear'});
      return {browser:navigator.userAgent, gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
        loadMs:performance.now(), viewport:[innerWidth, innerHeight], canvas:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
    }""")
    page.wait_for_timeout(2700)
    print(device)
    return page, device


def measure(page, name, camera=None):
    frames = page.evaluate("""async cam => {
      const pipeline = engine.renderPipeline;
      const info = engine.renderer.info;
      const render = pipeline.render;
      const reset = info.autoReset;
      const frames = [];
      const start = performance.now() + 1200;
      let previous;
      if (cam) {
        const [x,y,h] = cam.eye;
        engine.teleportOnFoot([x, 0.8+h, -y], 0);
        engine.player.root.visible = false;
      }
      return new Promise(resolve => {
        pipeline.render = function(scene, camera, dt) {
          if (cam) {
            const [x,y,h] = cam.eye;
            const [tx,ty,th] = cam.target;
            camera.position.set(x, 0.8+h, -y);
            camera.fov = 360/Math.PI * Math.atan(18/cam.focal/camera.aspect);
            camera.lookAt(tx, 0.8+th, -ty);
            camera.updateProjectionMatrix();
          }
          info.autoReset = false;
          info.reset();
          render.call(this, scene, camera, dt);
          info.autoReset = reset;
          const now = performance.now();
          if (now < start) return;
          if (previous) frames.push([now-previous, info.render.calls, info.render.triangles]);
          previous = now;
          if (now-start >= 5100) {
            pipeline.render = render;
            resolve(frames);
          }
        };
      });
    }""", camera)
    times = sorted((frame[0] for frame in frames), reverse=True)
    worst = times[:math.ceil(len(times)/100)]
    row = dict(scene=name, frames=len(times), fps=round(1000*len(times)/sum(times), 2),
               low=round(1000*len(worst)/sum(worst), 2), longestMs=round(times[0], 2),
               calls=max(f[1] for f in frames), triangles=max(f[2] for f in frames))
    print(row)
    return row


def touch(page):
    page.get_by_text('上车 ·', exact=False).first.tap(timeout=5000)
    gas = page.get_by_test_id('mobile-drive-primary-nitro').bounding_box(timeout=5000)
    cdp = page.context.new_cdp_session(page)
    point = dict(x=gas['x']+gas['width']/2, y=gas['y']+gas['height']/2, id=1)
    start = page.evaluate("engine.vehicle.getPosition()")
    cdp.send('Input.dispatchTouchEvent', dict(type='touchStart', touchPoints=[point]))
    row = measure(page, '竖屏触控')
    cdp.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
    end = page.evaluate("engine.vehicle.getPosition()")
    print(start, end)
    assert math.dist(start, end) > 10
    return row, [start, end]


if __name__ == '__main__':
    prefix = folder / sys.argv[1]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome', args=['--enable-gpu', '--ignore-gpu-blocklist'])
        page, pc = open_game(browser)
        rows = [measure(page, '入口')]
        for key, name in [('bay', '海岸'), ('hotel', '酒店'), ('aerial', '全景')]:
            rows.append(measure(page, name, cameras[key]))
        page.close()
        page, mobile = open_game(browser, True)
        result, trace = touch(page)
        rows.append(result)
        browser.close()
    data = dict(pc=pc, mobile=mobile, touch=trace, results=rows)
    prefix.with_suffix('.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf8')
    with prefix.with_suffix('.csv').open('w', newline='', encoding='utf-8-sig') as stream:
        writer = csv.DictWriter(stream, rows[0].keys(), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
