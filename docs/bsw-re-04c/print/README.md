# BSW-RE-04C-03 · 轨迹盐画

2026-12-14 22:10（UTC+8）· ✅ 已验收 · D:/dh/网上广旅/.worktrees/wt-world-baishawan · feat/world-baishawan · 12398cb 加白沙湾本地成果

[工坊直达](http://127.0.0.1:5369/art.html?world=world-baishawan&skipOnboarding=1&view=art) · [码头](http://127.0.0.1:5369/art.html?world=world-baishawan&skipOnboarding=1&view=pier) · [读报池](http://127.0.0.1:5369/art.html?world=world-baishawan&skipOnboarding=1&view=pool) · [个人田](http://127.0.0.1:5369/art.html?world=world-baishawan&skipOnboarding=1&view=yard) · [正式包](http://127.0.0.1:5370/?world=world-baishawan&skipOnboarding=1)

在同一浏览器标签页打开 5369 各定位点。先从码头登艇，W 加速、A/D 转弯，靠岸。进工坊按 F 或点「轨迹盐画」，选航迹，选段或切换全湾与局部。首次直进可用馆藏和样盐，空板可自由作画。倒盐、细刷和刻字按住拖动，压模可拖动定位，松手落印。去「装帧」选整幅或头版，Enter 保存，X 离开。工坊前 E 仍可收盐画灯塔。

读报池点「看报」和「拍照」，在摄影界面按快门，回工坊选「小报头版 → 读报照」。使用本人最近一次读报快门的原始画面，本机缩略图最长边 960 像素，已选照片随草稿冻结。黄鸭印显示该玩家最佳秒数。编辑时保存一份本机草稿，回访点「换用今天的新行程」更新底稿，保留笔触。两端口的浏览器存储独立。

## 玩家视角与证据

- [连续录像 69.76 秒](trip.mp4) · [读报摄影](shutter.jpg) · [工坊入口](entry.jpg) · [净景](clean.jpg) · [选段](route.jpg) · [压模](paint.jpg) · [装帧](headline.jpg)。录像用测试定位切换池边、码头和工坊。实际操作完成读报、黄鸭、两趟航行、一次落水救援、三种压模、撤销、重做、保存、离开和重进。重进后再次导出的头版与原文件逐字节相同。
- [整幅盐画 PNG](chart.png) · [白沙湾小报 PNG](headline.png) · [自收盐 PNG](raked.png)。均为 1440×960。个人田实际引水，测试时把已关闸的存档时间前移 10 分钟触发离线结晶，推耙寄存 754 克，重复送达后批次与 3072 格耙纹一致。取消下载、重试、刷新重开，隐藏日期后导出的图片逐字节一致。[自收盐工坊](rake.jpg) · [隐藏路线](hidden.jpg)
- [实跑](walk.jpg) · [足迹](walkonly.jpg) · [四段行程](long.jpg) · [采样记录](route.json)。早期定位包 index-C4Xvorhn.js，滨海道 Shift+W 按道路方向连续跑约 1.16 公里，按两米外部采样 572 点。再骑两趟，第一趟触岸救援，短走后回工坊。首段、两条艇迹、末段步行可独立选取。最终包重放同一份实跑记录，核对[叠加](combined.jpg)、[全湾](region.jpg)、[8 米足迹](short.jpg)。跨日、玩家隔离、传送断线、损坏存档和存储配额不足另用模块模拟验证。
- [横屏触控](wide.jpg) · [竖屏触控](vertical.jpg) · [摄影返回](return.jpg) · [世界切换数据](cycles.json)。优化包 index-D7BY1NaA.js，移动视口 390×844 和 844×390，触摸倒盐、换向、细刷和 PNG 导出通过。两轮主城往返，旧物理释放，旧场景子项为 0，回城几何 287、288，纹理 111、111。未核清全部显存与渲染目标释放。安卓设备连接但锁屏，Chrome、微信与热机待测。

## 性能

Edge 159、RTX 4070 Ti、1920×1080 ultra，单人、已加载世界。计时与录像分开。每帧重置渲染计数，1% Low 取最慢 1% 帧时均值的倒数。连续作画按帧发送指针轨迹，含松手显影。正式构建 index-BLxpNc5H.js，定位包 index-D9kJsDL9.js。pnpm typecheck、pnpm build 通过。[正式包驾驶](prod.jpg)通过。定位包测试锁鼠标进工坊、[初访样盐](board.jpg)、禁用相册写入后的重试提示和离开续画。

| 定位包机位 | FPS | 1% Low | 最长帧 ms | DC |
| --- | ---: | ---: | ---: | ---: |
| 工坊外 3.3 秒 | 122.08 | 53.71 | 27.3 | 128 |
| 画板静置 3.55 秒 | 132.03 | 70.22 | 16.3 | 107 |
| 连续作画 4.65 秒 | 122.08 | 63.22 | 17.0 | 107 |
| 点击保存 3.2 秒 | 100.75 | 15.05 | 113.0 | 107 |

[最终数据](final.json) · [首次复测](pc.json) · [优化前](before.json)。后台绘制盐层后作画峰值由 129.7 ms 降至 17 ms。撤销、重做到完整晶粒显示约 453～559 ms。保存的 1% Low 未达到 50，已改用异步 PNG 编码，保存时仍有长帧。

## 改动与启动

世界内 activity.ts、journey.ts、salt-game.ts 接入分段、地图、玩家成绩和盐批次。客户端 App.tsx、BayControls.tsx、SaltPrint.tsx、Workshop.tsx、bay-draft.ts、bay-art.ts、bay.css、salt-relief.ts、salt-worker.ts 接入快门、画板、导出与晶粒绘制。地图北向朝右，岸线、沙洲中心线和路线共用比例，岛屿按常水面半径绘制。活动与草稿在本机保存，保留当日行程，长线按 0.5 米误差简化。

在功能树根目录分开运行以下三个终端。定位包已生成，art.html 只用于本机验收。重新构建后可用下方脚本生成定位页。

```powershell
$env:PORT='3065'
pnpm dev:server
```

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3065'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite-print.local --host 127.0.0.1 --port 5369 --strictPort
```

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3065'
pnpm --filter @guanglv/web-client exec vite preview --host 127.0.0.1 --port 5370 --strictPort
```

```powershell
pnpm --filter @guanglv/web-client exec vite build --mode weather-dev --outDir .vite-print.local
@'
from pathlib import Path
root=Path('apps/web-client/.vite-print.local')
script="""<script>
const spot = new URLSearchParams(location.search).get('view') || 'art';
const points = { art: [-147,5.1,432,3.14], pool: [-122,5.1,420,-1.57], pier: [105,2.6,558,1.15], demo: [-133.2,5.05,445,0], yard: [-140,5.1,445,0] };
const timer = setInterval(() => {
  const engine = window.__guanglvEngine;
  if (engine?.getCurrentWorldMeta()?.id !== 'world-baishawan' || engine.transitions.isBusy()) return;
  clearInterval(timer);
  const [x,y,z,yaw] = points[spot] || points.art;
  engine.teleportOnFoot([x,y,z],yaw);
  engine.input.alignCameraTo(yaw,.21);
  engine.updateEnvironment({ timeMode:'paused', timeHours:11, weatherMode:'manual', weather:'clear' });
},200);
</script>"""
(root/'art.html').write_text((root/'index.html').read_text(encoding='utf8').replace('</body>',script+'</body>'))
'@ | python -X utf8 -
```
