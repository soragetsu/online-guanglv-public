"""用本地回归数据和实机截图生成可离线浏览的双峡验收页。"""
from pathlib import Path
import json
import sys
from html import escape

folder = Path(sys.argv[1])
views = {
    'finalTunnel': '迎宾隧道出口', 'finalBridge': '桥面观景台',
    'finalPier': '起漂近岸', 'finalCave': '首洞交界',
    'finalDark': '暗河回看', 'finalFall': '古龙飞瀑潭',
    'finalForest': '桫椤林径', 'finalPool': '通灵瀑脚',
}
extras = {
    'bridgeRaft': '桥上看艇', 'riverBridge': '船上看桥', 'lookBack': '回湾停泊',
    'fleet': '四人独立艇', 'open': '雨夜明河', 'covered': '雨夜暗河',
    'finalArrival': '停车场', 'finalSquare': '游客广场', 'finalPierEnd': '上岸接驳',
    'fern': '桫椤图鉴', '双峡实拍': '双峡明信片', 'backToHub': '驾车回港',
    '双峡相册': '双峡相册', '双峡券': '体验券', '核销页': '模拟核销',
    '看板': '运营看板', 'phonePier': '竖屏码头', 'phoneRaft': '触控漂流',
}
def read(name):
    return json.loads((folder / (name + '.json')).read_text(encoding='utf8'))

metrics, errors = read('final')
table, rows = [], []
for key, title in views.items():
    result = metrics[key]
    data = [title, result['fps'], result['low'], *result['mean'][1:4], result['mean'][0], result['maximum'][0]]
    table.append('<tr>' + ''.join('<td>'+escape(str(x))+'</td>' for x in data) + '</tr>')
    rows.append('| ' + ' | '.join(map(str,data)) + ' |')
(folder / '八机位.md').write_text('\n'.join(rows),encoding='utf8')

def photos(group):
    parts = []
    for key, title in group.items():
        full = next((key+'.'+ext for ext in ('png','jpg') if (folder/(key+'.'+ext)).exists()),None)
        if not full:
            continue
        small = key+'.jpg' if (folder/(key+'.jpg')).exists() else full
        parts.append(f'<a href="{full}"><img loading="lazy" src="{small}" alt="{title}"><span>{title}</span></a>')
    return '<section>'+''.join(parts)+'</section>'

trails = read('bend')
lines = []
for path, color in zip(trails,['#b5edff','#7deb95','#ffb26c']):
    points=' '.join(f'{130+12*x:.2f},{22+12*(-z-62):.2f}' for _,x,y,z,stop in path)
    lines.append(f'<polyline points="{points}" stroke="{color}" fill="none" stroke-width="3"/>')
    parked=next(((130+12*x,22+12*(-z-62)) for _,x,y,z,stop in path if stop),None)
    if parked:
        lines.append(f'<circle cx="{parked[0]}" cy="{parked[1]}" r="6" fill="none" stroke="{color}" stroke-width="2"/>')

html = """<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>穿山入谷 · 靖西双峡实机记录</title>
<style>
*{box-sizing:border-box}body{background:#f3f4ea;color:#143b33;margin:0;font:16px/1.7 system-ui,"Microsoft Yahei",sans-serif}
main{margin:auto;width:min(1140px,92vw);padding:42px 0}h1{font-size:clamp(35px,6vw,76px);line-height:1.2;letter-spacing:.04em;margin:12px 0 20px}
h2{font-size:27px;margin:54px 0 14px}small{letter-spacing:.18em;color:#307561}p{max-width:72ch}a{color:#126153;text-underline-offset:4px}
nav{display:flex;flex-wrap:wrap;gap:20px;margin:20px 0}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(316px,100%),1fr));gap:16px}
section a{position:relative;display:block;overflow:hidden;border-radius:12px;background:#172d27}
img,video{display:block;width:100%;aspect-ratio:16/9;object-fit:contain}video{border-radius:15px;background:#0a2422}
span{position:absolute;bottom:0;left:0;color:#fff;background:#051e20c9;padding:5px 14px;font-size:14px;border-radius:0 9px 0 0}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;white-space:nowrap;background:white}
th{background:#12493e;color:#fff}th,td{text-align:right;padding:12px;border-bottom:1px solid #dae4de}th:first-child,td:first-child{text-align:left}
article{max-width:100%;overflow:auto;border-radius:10px}svg{display:block;width:min(600px,100%);background:#133d39;border-radius:16px}
</style><main><small>网上广旅　/　2026.12.12　/　本地实测</small><h1>穿山入谷 · 靖西双峡</h1>
<p>沿同一座桥，从桥面走到水面。坐上胶艇穿越两段暗河，上岸后换乘接驳，沿桫椤林的折返栈道走进通灵水幕后。</p>
<nav><a href="http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1">进入本地景区</a><a href="穿山两分钟.mp4">连续两分钟</a><a href="双峡实机.mp4">完整录屏</a><a href="#data">性能数据</a><a href="#photos">游览实拍</a></nav>
<video controls preload="none" poster="fleet.png" src="双峡实机.mp4"></video>
<p>浏览器实录，已静音。驾驶与观景段使用测试定位切换起点，登艇后连续漂至终点。约 00:35 桥面俯看，00:55 船尾跟拍，01:25 过桥，02:25 地下暗河，03:55 飞瀑潭，04:25 通灵徒步。</p>
<h2 id="data">八机位 · 单人实测</h2>
<p>Chrome 158　/　RTX 4070 Ti　/　1920 × 1080　/　DPR 1　/　Ultra　/　晴天 10 时。各测 30 秒。船上定点锁定航程，水面和环境仍在更新。调用数为完整帧分项均值及总峰值。</p>
<article><table><tr><th>机位</th><th>平均 FPS</th><th>1% Low</th><th>主视角</th><th>阴影</th><th>其他通道</th><th>总均值</th><th>总峰值</th></tr>""" + ''.join(table) + """</table></article>
<nav><a href="final.json">本轮原始数据</a><a href="base.json">旧版基线</a><a href="audit.txt">WebGL 计数校验</a><a href="switch.json">五轮切换</a><a href="multi.txt">四端联机</a><a href="mobile.json">桌面触屏模拟</a></nav>""" + photos(views) + """
<h2 id="photos">桥上下、两场雨与一张明信片</h2><p>点图可看原始尺寸。竖屏为桌面浏览器模拟，扫码与核销使用本地模拟账本。</p>""" + photos(extras) + """
<h2>同一回湾的三条轨迹</h2>
<p>俯视世界坐标，向下为河流下游。浅蓝为松手，绿色为压内弯，橙色为右转反桨停泊后再划。空心圈标出停泊点。每条轨迹计算 40 秒，每 0.25 秒记录一次位置。</p>
<svg viewBox="0 0 620 570">""" + ''.join(lines) + """</svg><nav><a href="bend.json">三条轨迹原始记录</a></nav>
<p>本地功能分支 · 游戏化景观与路线，实际开放范围及票券以景区审定为准。</p></main></html>"""
if not (folder / '双峡实机.mp4').exists():
    html = html.replace('双峡实机.mp4','trip.webm')
if not (folder / '穿山两分钟.mp4').exists():
    html = html.replace('<a href="穿山两分钟.mp4">连续两分钟</a>', '')
for name in ('audit.txt','base.json','switch.json','multi.txt','mobile.json','trip.webm'):
    if not (folder / name).exists():
        import re
        html = re.sub('<a href="'+re.escape(name)+'">[^<]*</a>', '', html)
(folder / '双峡实测.html').write_text(html,encoding='utf8')
