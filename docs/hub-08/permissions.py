from pathlib import Path
import json
from playwright.sync_api import sync_playwright
out=Path(__file__).resolve().parent
with sync_playwright() as p:
 b=p.chromium.launch(args=['--use-gl=angle','--enable-webgl','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
 results={}
 def open_page(port,mobile=False):
  t=b.new_page(viewport={'width':844 if mobile else 1440,'height':390 if mobile else 900},has_touch=mobile,is_mobile=mobile)
  t.on('pageerror',lambda e:print(e))
  t.goto(f'http://127.0.0.1:{port}/?skipOnboarding=1',wait_until='domcontentloaded')
  t.wait_for_function('()=>window.__guanglvSpatialAudit?.passed',timeout=90000)
  t.wait_for_timeout(2400)
  t.set_default_timeout(8000)
  print(port,t.locator('body').inner_text()[:130])
  return t
 def state(t):return t.evaluate('()=>window.__guanglvEngine.getEnvironmentSnapshot()')
 def server(t):return t.request.get('http://127.0.0.1:3018/api/health').json()
 sel='button[title^="当前时间天气"]'
 a=open_page(5318)
 c=open_page(5308)
 assert c.evaluate('()=>!window.__guanglvEngine && !window.__guanglvM5')
 assert c.locator(sel).is_disabled()
 assert state(a)['serverSynced']
 results['before']=server(a)
 results['original']=c.locator(sel).inner_text().splitlines()[-1]
 assert results['before']['onlineTotal']==2
 a.bring_to_front()
 a.locator(sel).click()
 a.get_by_text('暴雨',exact=False).first.click()
 a.wait_for_timeout(7900)
 results['dev']=state(a)
 print(results['dev'])
 assert results['dev']['weather']=='storm'
 a.screenshot(path=out/'debug.jpg')
 c.bring_to_front()
 results['player']=c.locator(sel).inner_text()
 results['after']=server(c)
 print(results['player'])
 assert results['original'] in results['player'] and '雷阵雨' not in results['player']
 assert results['after']['environment']['weather']==results['before']['environment']['weather'] and results['before']['environment']['nextWeatherAtMs']==results['after']['environment']['nextWeatherAtMs']
 c.screenshot(path=out/'player.jpg')
 c.keyboard.press('p')
 c.get_by_text('焦距',exact=True).wait_for()
 assert not c.get_by_text('天色',exact=True).count() and not c.get_by_text('天气',exact=True).count()
 c.screenshot(path=out/'photo.jpg')
 c.close()
 a.bring_to_front()
 a.get_by_text('恢复同步',exact=True).click()
 a.wait_for_timeout(1000)
 assert state(a)['serverSynced'] and state(a)['weather']==results['after']['environment']['weather']
 a.close()
 for port in (5308,5318):
  t=open_page(port,True)
  t.locator('[aria-label="展开工具菜单"]').click()
  panel=t.locator('aside').filter(has_text='画质档位')
  panel.get_by_text('画质档位',exact=False).first.scroll_into_view_if_needed()
  results[str(port)]=panel.inner_text()
  print(results[str(port)][-230:])
  assert ('暴雨' in results[str(port)])==(port==5318)
  panel.get_by_text('画质档位',exact=False).first.evaluate('(el)=>el.scrollIntoView({block:"start"})')
  t.wait_for_timeout(300)
  t.screenshot(path=out/f'mobile-{port}.jpg')
  t.close()
 (out/'permissions.json').write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
 b.close()
