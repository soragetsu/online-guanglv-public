# BSW-RE-02 全域水体 · 🟡 待验收

2026-12-14 · .worktrees/wt-world-baishawan · feat/world-baishawan · 12398cb 及前期本地成果

[沙洲南侧](http://127.0.0.1:5351/shore.html?world=world-baishawan&skipOnboarding=1&view=bar) · [北侧](http://127.0.0.1:5351/shore.html?world=world-baishawan&skipOnboarding=1&view=north) · [日落](http://127.0.0.1:5351/shore.html?world=world-baishawan&skipOnboarding=1&view=gold) · [夜景](http://127.0.0.1:5351/shore.html?world=world-baishawan&skipOnboarding=1&view=night) · [黑礁](http://127.0.0.1:5351/shore.html?world=world-baishawan&skipOnboarding=1&view=reef) · [潟湖](http://127.0.0.1:5351/shore.html?world=world-baishawan&skipOnboarding=1&view=bay) · [礁石岛](http://127.0.0.1:5351/shore.html?world=world-baishawan&skipOnboarding=1&view=island) · [主滩](http://127.0.0.1:5351/shore.html?world=world-baishawan&skipOnboarding=1&view=line) · [南滩](http://127.0.0.1:5351/shore.html?world=world-baishawan&skipOnboarding=1&view=south) · [生产构建入口](http://127.0.0.1:5352/?world=world-baishawan&skipOnboarding=1)

[九机位净景](overview.jpg) · [四岛航拍](islands.jpg) · [连续踏浪录像](waves.mp4) · [南滩涉水](splash.jpg) · [出艇](boat.jpg) · [盐池](float.jpg) · [正式入口上车](prod.jpg)

录像从沙洲脊线走向南侧浅水，转向落日，切到夜景，1280×720、30 FPS、16.8 秒。四岛用游戏独立取景相机，按蜜月岛、日出岛、礁石岛、椰林岛顺序。代表建筑、沙洲岸上景观和岛屿仍处于分阶段建设中。

## 实现

- sea.ts、surf.ts、terrain.ts 将样段水光扩至全域。共用海床网格节点，绘制至水下 2.2 米，主滩加密。沙洲侧向错峰，潟湖最大削浪 80%，黑礁碎浪，深湾长涌。艇体采样按渲染三角面插值。
- beach.ts 按相机附近 32 米方格复用贝壳、砾石、海草和鱼群实例，桌面 5×5 格，手机 3×3 格。coast.ts 和 index.ts 接入桥柱折射与焦散。tracks.ts 按实际水深、地面高度处理浅水脚印、退水淡化与水花。
- 沿用样段折射近似和共享天气。游泳扰动按 RE-08 联调。开工前 16 个源码及资源文件已逐字节核对，备份目录 D:/dh/备份/BSW-RE-02-full-20261214-1621。

## 实测

pnpm typecheck、pnpm build 通过，Vite 有超过 900 kB 分块提示。生产包 index-D3vwClDf.js 从入口上车加速到 80 km/h，调试入口关闭。性能使用 weather-dev 的 index-BkgzmNqO.js，晴天固定时间，逐帧重置完整渲染计数，录像另跑。测试期间本地服务有其他在线连接。

- [PC 数据](pc.json)　RTX 4070 Ti，Edge，1920×1080 ultra。九个静态机位各 3.3 秒，出艇 3.2 秒，共 164.95～164.96 FPS，1% Low 最低 157.48，80～110 DC。南滩实走触发 36 枚水花，登艇、离艇、盐池仰漂及退出通过。
- [手机数据](phone.json)　M2101K9C，Android 12，Chrome 78，mobile-60，786×1526。每处 5.1 秒，60.97～60.98 FPS，1% Low 最低 60.40，34～43 DC。[沙洲](phone-bar.jpg) · [岬角](phone-reef.jpg) · [潟湖](phone-bay.jpg) · [礁石岛](phone-island.jpg) · [夜景](phone-night.jpg) · [南滩](phone-south.jpg)
- [起步画面](start.jpg) · [驾驶与切换记录](checks.json)　安卓重载保留缓存，触控上车后持续油门 5.1 秒，727×1411，44.89 FPS、1% Low 26.10，25～53 DC，一帧 49.18 ms。后段控速 6 秒，58.47 FPS、1% Low 30.47，25～26 DC。起步仍有波动。微信及长时显存未测。
- PC 另跑 844×390 mobile-60 模拟，四个直达点通过，潟湖出现一帧 36.3 ms。南滩深水救援从 X 48 返回 X 1.005、Z 320。主城往返三轮，六次旧场景清空、旧物理释放，白沙湾每次 2903 刚体、2906 碰撞体，几何/纹理 79/87、80/86、80/86，主城均为 284/106。

## 本机重启

在工作树使用 3040 后端（pnpm dev:server，PORT=3040），两个独立终端分别运行以下预览。取景页与构建目录在本机临时目录内。

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3040'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/fullqa5351" --host 127.0.0.1 --port 5351 --strictPort
```

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3040'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/fullprod5352" --host 127.0.0.1 --port 5352 --strictPort
```
