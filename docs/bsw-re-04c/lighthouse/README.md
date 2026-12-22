# 04C-02 返工小样 · 收一筐盐，做一幅白沙湾

2026-12-14 · ✅ 已验收 · .worktrees/wt-world-baishawan · feat/world-baishawan · 基线 12398cb 加本地成果

## 21:35 二次返修验收

负责人回复“通过”。[盐晶灯塔成品](../relief/lighthouse.png) · [锁鼠标实录 22.4 秒](../relief/lock.mp4) · [入口](../relief/entry.jpg) · [起耙](../relief/first.jpg) · [推耙](../relief/moving.jpg) · [出画](../relief/done.jpg)

按 F 进入，锁鼠标移动木耙，按住左键向前推，松开后抬耙。入槽后自动对准余盐。Enter 保存、R 再收、X 离开。提示移至田外，手机单指推划。深色底板上的盐晶按厚度、散粒和侧光绘制。涉及 BayControls.tsx、bay.css、SaltPrint.tsx、salt-relief.ts、salt-crystals.ts、salt-worker.ts、salt-game.ts、activity.ts。

typecheck 和 build 通过。定位包 index-CU7MVKAi.js，正式包 index-ZKHuaoFC.js。电脑实录保留到出画，导出 PNG 已落盘。安卓测试中断，复核时手机已锁屏，留存[竖屏](../relief/phone-portrait.jpg)、[横屏](../relief/phone-landscape.jpg)和[停耙采样](../relief/phone.json) 48.36 FPS、48 DC、最长帧 65.63 ms。新版真机连续推耙性能、保存及微信待复测。

## 20:49 首次返工记录

[天井试玩](http://127.0.0.1:5367/salt.html?world=world-baishawan&skipOnboarding=1&view=demo) · [主滩入口](http://127.0.0.1:5367/salt.html?world=world-baishawan&skipOnboarding=1&view=tap) · [工坊入口](http://127.0.0.1:5367/salt.html?world=world-baishawan&skipOnboarding=1&view=art) · [电脑录像 28.96 秒](trip.mp4) · [安卓录像 23.01 秒](phone.mp4) · [实际导出 PNG](lighthouse.png)

点「收盐画灯塔」。在白盐上按住，从近处向上方竹筐推。松手后，停在半途的盐垄会保留。最后一趟自动入画，点画面可跳过显影。「保存盐画」下载 1440×960 PNG 并写入本机相册。「再收一田」开始新批次。主滩和工坊保留取水、扫盐成画入口，个人田可单独开闸。按[返修提案](../salt/redesign.md)本次交一幅灯塔，更多画稿、自动引水和经营扩展待小样反馈。

![收盐中，竹筐和画稿同步变化](half.jpg)

[主滩](tap.jpg) · [天井](yard.jpg) · [第一眼](start.jpg) · [盐垄](ridge.jpg) · [画桌](end.jpg) · [安卓起手](phone-start.jpg) · [半途松手](phone-ridge.jpg) · [横屏](phone-landscape.jpg) · [横屏出画](phone-wide.jpg) · [竖屏出画](phone-print.jpg)

## 验证记录

- pnpm typecheck、pnpm build 通过。定位包 index-DAMojn3F.js，正式包 index-CB2W9tkN.js。[正式包入口](http://127.0.0.1:5368/?world=world-baishawan&skipOnboarding=1)由海湾出生，驾驶达到 82 km/h，调试引擎未暴露。[正式包驾驶](prod.jpg)
- 64×48 网格，耙宽 16 格，中心按第 6、19、32、45、58 列推到槽边。0.25、0.65、1.4 秒各测 30、60、120 Hz，九组均在第五趟达到 3000 克，余量零。横扫、四角、斜推、回拉、短推再接、重复送达、离线 180 秒进度 65% 和封顶通过。固定输入序列中田面、耙前、筐中与已送合计最大偏差零。[数值记录](model.json)
- 电脑主滩和工坊都能进成熟田，工坊短推停在第 20 行，448 格盐随存档恢复。摄影往返、离开再入、刷新续推、重复送达、再收一田保留前一批回执与个人田通过。相同批次三次下载含重载后的 SHA-256 一致。模拟另一窗口先写，旧窗口冲突提示并重载。用去掉 ridges 字段的部分收获旧格式继续收净。首版 5365 与新版 5367 分属不同浏览器来源。
- 主城往返两轮，第一轮从半推状态切出，第二轮回到同一条盐垄。复测 04C-01 下水、读报、起身。旧物理释放、旧场景子项清零，回主城几何 283、290，纹理 106、106。显存完全释放待核实。
- 未组织 5 人首次盲玩。5 秒内自行推第一耙、无提示完成、是否放松、主动重玩次数和收获用途理解均待真人反馈。录像由自动化输入操作，未录系统声音。

## 电脑性能

Edge 159、4070 Ti、1920×1080 ultra、独立后端 3063。每个机位 3.35～5.2 秒，渲染帧逐帧重置计数，1% Low 取最慢 1% 帧时均值的倒数。推耙计时按帧输入同一组轨迹，录像另走鼠标操作。单人直达首轮在已进入世界后测，第二轮同页点「再收一田」。

| 机位 | FPS | 1% Low | 最长帧 ms | DC |
|---|---:|---:|---:|---:|
| 成熟田静置 |164.96|160.86|6.3|69～70|
| 第一田推耙 |163.41|86.37|54.6|69～71|
| 第一田出画 |157.20|30.85|72.6|69～71|
| 第二田推耙 |164.96|160.71|6.4|69～71|
| 第二田出画 |164.66|137.61|12.1|69～71|
| 个人田半闸 |158.81|37.06|151.6|76～77|
| 天井步行全景 |164.96|159.57|6.4|153|
| 天井全景，安卓同场 1 人 |164.96|161.29|6.2|191|

第一田出画、原半闸的 1% Low 低于 50。直达入场另有 99 毫秒长帧，原取水操作间还有 323 毫秒长帧。单人天井达到全景 160 DC 上限要求，双端多 38 DC，超预算 31。仅测得同场差异，长帧成因待定位。首轮画稿逐粒绘制改为整块纸纹和批量浪线，复测仍保留上述缺口。

[直达两田](direct.json) · [原开闸与切入工坊](pc.json) · [双端](dual.json) · [优化前电脑](pc-first.json) · [优化前双端](dual-first.json)

## 安卓真机

小米 M2101K9C，Android 12，Chrome 78，mobile-60，已预热，电池温度 42°C。单指竖屏松手、再接、离开重进，横屏快划收净，另跑一轮竖屏保存，看到下载和相册回执。采样 4.6～5.1 秒。竖屏推耙单独计时，横屏静态期间电脑客户端加入。系统微信已安装，安卓未找到能直接打开本地 HTTP 预览的微信入口，微信内和长时热机待测。

| 场景 | 画布 | FPS | 1% Low | 最长帧 ms | DC |
|---|---|---:|---:|---:|---:|
| 竖屏停耙 |648×1258|56.79|30.41|32.91|32|
| 竖屏推耙 |601×1167|51.90|20.30|49.31|32～35|
| 横屏静置 |1177×531|51.59|10.15|197.03|31～41|

[真机计时](phone.json) · [竖屏](phone-portrait.jpg) · [停耙](phone-rest.jpg) · [早期含截图的样本](phone-first.json)。早期 265.89 毫秒峰值包含采样中途截图，两轮测量条件有差异。

## 文件与启动

世界目录 worlds/world-baishawan/src 下 salt-bed.ts、salt-store.ts 负责扫掠、盐垄与存档校验。salt-yard.ts、salt-game.ts、activity.ts、spa-audio.ts 负责盐床、飞盐、相机、入口和声效。客户端 apps/web-client/src 下 BayControls.tsx、bay.css、SaltPrint.tsx 负责手势、画稿、成品和下载。

以下三组 PowerShell 命令分别从功能树启动，使用本次保留的本机临时构建。定位包 salt.html 预置晴天中午机位。正式包经正常世界入口进入。已连接手机可用 adb reverse tcp:5367 tcp:5367 后访问相同地址。

~~~powershell
$env:PORT='3063'
pnpm dev:server

$env:VITE_API_TARGET='http://127.0.0.1:3063'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/bsw-light-qa" --host 127.0.0.1 --port 5367 --strictPort

$env:VITE_API_TARGET='http://127.0.0.1:3063'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/bsw-light-prod" --host 127.0.0.1 --port 5368 --strictPort
~~~
