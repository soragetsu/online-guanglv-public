# BSW-RE-04C-02 · 一粒盐的旅行

2026-12-14 · feat/world-baishawan · .worktrees/wt-world-baishawan · 首版退回 · [返工小样与实测](../lighthouse/README.md)

[海边取水](http://127.0.0.1:5365/salt.html?world=world-baishawan&skipOnboarding=1&view=tap) · [个人盐田](http://127.0.0.1:5365/salt.html?world=world-baishawan&skipOnboarding=1&view=salt) · [公共示范格](http://127.0.0.1:5365/salt.html?world=world-baishawan&skipOnboarding=1&view=demo) · [连续录像 36.44 秒](trip.mp4) · [正式包](http://127.0.0.1:5366/?world=world-baishawan&skipOnboarding=1)

![木耙聚盐](ridge.jpg)

从主滩取水后点「带水去盐田」，也可从盐疗馆西门进馆，在接待处向右转，绕过工坊柜台到天井。田边有备用引水槽。倒入一桶水后开半闸或全开，水深 4～8 厘米关闸，超过 8 厘米点「放水」降至 6 厘米。晴天约 180 秒，阴天、雾天和离线按 65% 速度，雨天拉棚后按 45% 速度，无遮棚暂停。

公共示范格可以直接推耙。按住鼠标或单指向青色箭头推，松手抬耙。厚盐垄要多推几次，快速推会从两边漏盐。切换低视角看盐山。推入边槽自动装筐，点「寄存工坊」或按住推车按钮、W 沿固定路线送达。中途离开可回原田取筐。清田重晒会换新批次，田里余盐随之清空。工坊展示最近个人批次和示范批次，耙纹随批次保存，画框创作归 04C-03。

[取水](beach.jpg) · [开闸](gate.jpg) · [过深](deep.jpg) · [遮棚](shade.jpg) · [泛白](white.jpg) · [结晶提醒](ready.jpg) · [盐垄](mountain.jpg) · [装筐](load.jpg) · [推车](road.jpg) · [工坊](workshop.jpg)

## 验证记录

- 同一格主滩海水 7R29IN。半闸再全开，放水到 6 厘米，雨中 3.17 秒进度持平 1.77%，拉棚后增至 2.89%。离开读报时升至 8.00%，刷新前后 25.63% → 27.41%，关闸后 193.58 秒观察到成熟。装筐后刷新、推车中途取回、寄存并重复发送，工坊仅收 104 克，逐格耙纹一致。该长程样本为 index-BA7lPH6Y.js，后续调整了盐垄显示、主滩标牌和回执文案。[天气时间线](weather.json) · [池内](pool.jpg) · [个人收盐](personal.jpg)
- 64×48 网格，每田折合 3000 克。固定序列 500 次推耙和分次重复送达，田中、筐中、已送总量最大绝对偏差 3.64×10⁻¹² 格。晴天 180 秒成熟，阴雾及离线 180 秒为 65%，回拨、重复结算、长时间离线封顶通过。[数值结果](model.json)
- 390×844、844×390 模拟触控。慢推、斜推、快速反复后的耙痕覆盖分别为 336、705、1365 格，横屏后送达 318 克。推车中断、摄影返回、相机缩放及角色恢复通过。[触控记录](salttouch.txt) · [竖屏](portrait.jpg) · [斜推](slash.jpg) · [横屏](wide.jpg) · [摄影](photo.jpg)
- 两轮白沙湾与主城切换，推车中切出，再入取回同一筐，随后回归仰漂读报。旧物理释放、旧场景子项清零，主城两次分别为 286、293 几何和 109、109 纹理。渲染目标和显存全释放未核实。[切换与正式包驾驶](saltcycles.txt) · [正式包截图](prod.jpg)

## 电脑实测

4070 Ti、Edge 159、1080p ultra，独立后端 3062，单人预热后采样 3.3～4.4 秒。按渲染帧复位计数，1% Low 取最慢 1% 帧时均值倒数，录像单独运行。定位包 index-Gc56J_08.js。开闸首轮出现一次 151.6 毫秒长帧，复测未复现，原因待查。天井步行全景 151 DC，超过常规 130 预算，低于复杂全景 160 上限。

| 机位 | FPS | 1% Low | 最长帧 ms | DC |
|---|---:|---:|---:|---:|
| 天井步行全景 |164.95|161.29|6.2|151|
| 半闸进水首轮 |157.61|31.81|151.6|75～76|
| 半闸复测 |164.96|160.92|6.3|75～76|
| 关闸晒盐 |164.96|155.34|7.6|74|
| 示范格静态 |164.96|161.29|6.2|70|
| 连续推耙 |164.96|161.29|6.2|71～72|
| 低看盐垄 |164.96|161.29|6.2|108|
| 推车移动 |164.44|126.81|12.1|66～87|

[原始数据](pc.json) · [进水复测](repeat.json) · [玩家视角](raking.jpg) · [同机位净景](raking-clean.jpg) · [低机位净景](low-clean.jpg)

### 触控修复后复测

定位包 index-V9KrUw0p.js，正式包 index-D5PrNLD9.js。最终单人推耙 164.95 FPS、1% Low 155.56、71～72 DC，推车 164.19 FPS、1% Low 112.18、66～88 DC。天井步行全景 152 DC。半闸再次出现 151.4 毫秒长帧，1% Low 32.80，低于 50 目标。追加计时测得进水最长 78.8 毫秒，长帧记录尚未定位原因。手机测试页仍连接时天井 190 DC，超过全景预算，关闭手机页后复测为 152 DC。远端计数仅在到达天井前采集。

[修复版单人](solo.json) · [长帧记录](timing.json) · [手机页连接时](final.json)

## 安卓真机

小米 M2101K9C，Android 12，Chrome 78，mobile-60。手机已预热，电池温度采样 40°C。每点 4.2～4.7 秒，画布随动态分辨率变化。初版实机慢推、斜推、快速反复推分别留下 392、1008、1608 格刻痕，取回再寄存 322 克。初版长按推车到站后松手误触重铺，已按按下目标过滤点击。修复版 index-V9KrUw0p.js 同机送达 1759 克，松手及刷新后批次 7F1JW、已送数量和耙纹保留。微信、长时热机及首次真人反馈待测。

| 场景 | 画布 | FPS | 1% Low | 最长帧 ms | DC |
|---|---|---:|---:|---:|---:|
| 初版竖屏 |530×1030|57.48|30.39|32.99|36|
| 初版横屏 |1127×508|50.32|16.62|65.62|33|
| 初版低机位 |1127×508|53.60|22.83|49.37|66|
| 修复版连续推耙 |679×1319|41.20|13.54|81.98|38～39|
| 修复版推车 |632×1228|57.13|26.09|49.21|27～39|

[触控数据](phone.json) · [初版回执](android.txt) · [横屏](phone-landscape.jpg) · [竖屏](phone-ridge.jpg) · [动态数据](motion.json) · [批次核对](verify.txt) · [送达松手](phone-sent.jpg) · [刷新](phone-reload.jpg)

## 开发与启动

功能树 worlds/world-baishawan/src 下 salt-bed.ts 管理盐量、耙纹、天气与送达，salt-store.ts 管理本机分玩家存储，salt-yard.ts 搭建场景，salt-game.ts 管理交互与相机。activity.ts、spa.ts、spa-audio.ts 接入游览、天井和声音。apps/web-client/src 下 BayControls.tsx、bay.css、SaltPrint.tsx 接入键鼠、触控和工坊回执。

pnpm typecheck、pnpm build 通过。[正式包驾驶](saltprod.txt) index-D5PrNLD9.js。以下三组命令分别在功能树 PowerShell 执行。当前定位包附有本机 salt.html，晴天中午直达。正式包由海湾出生点进入，两端口各自存档。

```powershell
$env:PORT='3062'
pnpm dev:server

$env:VITE_API_TARGET='http://127.0.0.1:3062'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/saltyqa" --host 127.0.0.1 --port 5365 --strictPort

$env:VITE_API_TARGET='http://127.0.0.1:3062'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/saltyprod" --host 127.0.0.1 --port 5366 --strictPort
```
