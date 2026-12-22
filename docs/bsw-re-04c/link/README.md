# BSW-RE-04C-04 · 白沙湾的一粒盐联动验收

2026-12-15 01:58（UTC+8）｜ ✅ 负责人已验收 ｜ [04C 方案](../README.md) ｜ [连续录像 4 分 39.76 秒](trip.mp4) ｜ [1440×960 成品](trip.png)

功能树 `D:/dh/网上广旅/.worktrees/wt-world-baishawan`，分支 `feat/world-baishawan`，12398cb 加本地 03 验收成果。主区同步总任务书。pnpm typecheck、pnpm build 通过。正式包 index-Bq2LxISv.js，定位包 index-caFQqAy0.js。两个入口均为 HTTP 200，后端和两个代理的 /api/health 均返回正常。[正式包上车驾驶至 81 km/h](prod.jpg)。

## 试玩

[海滩取水](http://127.0.0.1:5371/link.html?world=world-baishawan&skipOnboarding=1&view=tap) · [码头](http://127.0.0.1:5371/link.html?world=world-baishawan&skipOnboarding=1&view=pier) · [西门](http://127.0.0.1:5371/link.html?world=world-baishawan&skipOnboarding=1&view=door) · [池边](http://127.0.0.1:5371/link.html?world=world-baishawan&skipOnboarding=1&view=pool) · [个人田](http://127.0.0.1:5371/link.html?world=world-baishawan&skipOnboarding=1&view=yard) · [工坊](http://127.0.0.1:5371/link.html?world=world-baishawan&skipOnboarding=1&view=art) · [正式入口](http://127.0.0.1:5372/?world=world-baishawan&skipOnboarding=1)

同一浏览器里依次打开 5371 各点。海滩按 E 舀水、带水去盐田、进个人田，F 倒水，1 开半闸，水深 4～8 厘米时 F 关闸。X 离开。去码头登艇，W 加速、A/D 转向，靠岸后下水看报，按提示轻划找平，点拍照、按快门、P 返回并起身。成熟后在个人田从下往上推耙，2 寄存。工坊 F 进入，选航迹和对应批次，装帧选小报头版、读报照，Enter 下载。旧稿可先点「换用今天的新行程」。5372 与 5371 各用各的本机存档。

## 四条路线

- **联动**　[主滩取水](tap.jpg) → [关闸](dry.jpg) → [骑艇](jet6.jpg) → [沙洲回弯](jet13.jpg) → [读报快门](photo.jpg) → [收净](raked.jpg) → [航迹](route.jpg) → [成品入册](linked.jpg)。同一页录制，地点间用测试定位，主滩到田用游戏内带水入口，海上按路点驱动游戏摇杆。航迹为一段 4011.79 米，简化后 63 个点，见[成品核对](trip.json)。晴天实际 180.137 秒结晶，五趟收净 3000 克。画稿与批次 44LAF 的 3072 格耙纹、快门照片及选中航迹一致。重进再导出 PNG 逐字节一致。[采样](ride.json) · [净景](sea.jpg)
- **西门短线**　[门口](door.jpg) 按 W 直走至池边，入水轻划两次右手，[读报成功](reading.jpg)。黄鸭挑战中打开摄影再返回，计时恢复，结束后[原地重试](again.jpg)。起身时泳装移除、角色可见、活动音频关闭，相机倍率 1，按 W [步行离馆](outside.jpg)。[状态](short.json)
- **工坊短线**　初访[样盐馆藏](museum.png)盖海星，离开后定位到主滩，实走 32.16 米，回工坊保留旧稿，换用今天的新行程后可见[足迹与原印](footprint.png)。另拍读报照并刷新，导出[头版](walkpaper.png)逐字节一致。[记录](walk.json)
- **雨天恢复**　主滩取水，雨中连续两次结晶进度均为 1.992%，[拉棚](rain.jpg)后恢复。回主城前 4.56%，[重入](back.jpg)为 16.48%，同一批次 T2PK4，转晴后成熟。[推耙](basket.jpg)寄存 755 克，再发一次送达命令，筐内 0 克，工坊只列一批，回执及耙纹一致。[回执](once.jpg) · [时间线](rain.json)

工坊短线、雨天恢复在定位包 index-CDh7C_w0.js 完成。该包联动录像里出现过一次入册失败，下载与草稿成功。最终包加入相册线程启动确认后重录联动，另跑西门、四次回城、写入异常、横竖屏和性能。首次真人反馈待收集。

## 保存和恢复

[SaltPrint.tsx](../../../apps/web-client/src/SaltPrint.tsx)、[salt-album.ts](../../../apps/web-client/src/salt-album.ts)、[salt-album-worker.ts](../../../apps/web-client/src/salt-album-worker.ts) 共用摄影相册的 localPhotos 和最近十二张限制。主线程负责 PNG 下载，后台线程将 Blob 转成相册格式，执行同一玩家相册的读改写事务。脚本启动失败时在当前页保存，已交付后台后若写入失败，由玩家发起重试。

- 阻断线程脚本后成功入册 1 张。模拟后台拒写后仍为 1 张，[画稿与重试入口](retained.jpg)保留，恢复后[手动重试](retry.jpg)共 2 张。三次下载均为 1440×960。[故障注入记录](fallback.json)
- 触控模拟 [390×844](vertical.jpg) 倒盐、[844×390](wide.jpg) 细刷，横屏[保存](saved.jpg)并切回竖屏，重进保留两笔。安卓 M2101K9C 已连接，复查时锁屏且屏幕关闭，本轮安卓 Chrome、微信和长时热机待测。
- [四轮主城往返](cycles.json) 分别从看报、晒盐、作画、骑艇中切走。8 次切换旧物理已释放、触发器清空、旧场景子项 0。重进后盐田仍在晒、灯塔笔触仍在。回城载具模式下活动已清除，泳装已卸，盐池和盐田音频上下文关闭。四次回城均为 796 刚体、797 碰撞体、293 几何、109 纹理，渲染目标 29、WebGL 帧缓冲 37、渲染缓冲 5、纹理 113、缓冲 1046，顶点数组 535/541/536/536。按创建和显式删除计数，未量出驱动显存逐字节释放。

## PC 计时

Edge 159，RTX 4070 Ti，1920×1080 ultra，世界已加载，单人无录像。每帧重置 renderer.info，1% Low 取最慢 1% 帧时均值的倒数。目标平均 60 FPS、1% Low 50，常规 130 DC、复杂全景 160 DC。[最终数据](pc.json)

| 机位 | FPS | 1% Low | 最长帧 ms | DC |
| --- | ---: | ---: | ---: | ---: |
| 工坊外 | 164.95 | 161.29 | 6.2 | 128 |
| 静置画板 | 164.40 | 121.95 | 18.2 | 107 |
| 连续作画 | 164.74 | 143.88 | 12.2 | 107 |
| 首次保存 | 150.90 | 17.19 | 115.2 | 107 |
| 第 2～5 次保存 | 164.64～164.96 | 139.21～160.86 | 12.1 | 107 |
| 静漂 | 164.46 | 125.90 | 18.2 | 102 |
| 连续划水 | 164.96 | 160.97 | 6.3 | 96～106 |
| 天井全景 | 164.43 | 125.45 | 12.4 | 152 |
| 个人田开半闸 | 158.53 | 33.78 | 169.9 | 74～76 |
| 骑艇加速 | 164.96 | 157.82 | 7.3 | 89～94 |

五次保存均已查到相册记录。首次保存和开半闸的 1% Low 低于目标。[03 对照](baseline5369.json)中 d 表示跳过下载，a 表示禁用相册。[中间包](test.json)首次保存 133.3 ms，骑艇有一次 230.3 ms 长帧，最终单次骑艇未复现。[下载对照](isolate.json)前两次仅写相册，最长帧 6.3、6.7 ms，第三次首次调用下载，最长帧 115.4 ms，第四次下载 6.4 ms。首次下载发生长帧的具体浏览器内部原因待查。

## 独立启动

功能树根目录开三个 PowerShell 终端。当前已生成两份构建，定位页只在本机验收包内。

```powershell
$env:PORT='3066'
pnpm dev:server
```

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3066'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite-link.local --host 127.0.0.1 --port 5371 --strictPort
```

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3066'
pnpm --filter @guanglv/web-client exec vite preview --host 127.0.0.1 --port 5372 --strictPort
```

重建正式包用 `pnpm build`。重建定位包后用下方脚本恢复定位页。

```powershell
pnpm --filter @guanglv/web-client exec vite build --mode weather-dev --outDir .vite-link.local
@'
from pathlib import Path
root=Path('apps/web-client/.vite-link.local')
script="""<script>
const spot = new URLSearchParams(location.search).get('view');
const points = { art: [-147,5.1,432,3.14], pool: [-122,5.1,420,-1.57], pier: [105,2.6,558,1.15], demo: [-133.2,5.05,445,0], yard: [-140,5.1,445,0], tap: [18.15,1.55,420,-1.57], door: [-179,5.1,420,-Math.PI/2] };
const timer = setInterval(() => {
  const engine = window.__guanglvEngine;
  if (!engine || !engine.getCurrentWorldMeta() || engine.getCurrentWorldMeta().id !== 'world-baishawan' || engine.transitions.isBusy()) return;
  clearInterval(timer);
  const [x,y,z,yaw] = points[spot] || points.tap;
  engine.teleportOnFoot([x,y,z],yaw);
  engine.input.alignCameraTo(yaw,.21);
  engine.updateEnvironment({ timeMode:'paused', timeHours:11, weatherMode:'manual', weather:'clear' });
},200);
</script>"""
(root/'link.html').write_text((root/'index.html').read_text(encoding='utf8').replace('</body>',script+'</body>'),encoding='utf8')
'@ | python -X utf8 -
```
