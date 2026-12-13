# HUB-12 主城性能与稳定性复测

2026-12-13，feat/hub-remake，基线 90d1a99，包含已有的 HUB-06 至 HUB-11 工作树变更。玩家包 index-BRcGOogf.js。Node 24、pnpm、Python Playwright Chromium。仅本地测试。

## 试玩

在工作树根目录启动两个终端。已有 3018 和 5326 服务时可直接[进入主城](http://127.0.0.1:5326/?skipOnboarding=1)。

```powershell
$env:PORT='3018'
$env:HOST='127.0.0.1'
pnpm --filter @guanglv/game-server start
```

```powershell
pnpm typecheck
pnpm --filter @guanglv/web-client exec vite build --outDir .vite/hub12-prod
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/hub12-prod --host 127.0.0.1 --port 5326 --strictPort
```

在单台已授权安卓机上使用已有真机入口。ADB 位置见 [HUB-11](../hub-11/mi11/README.md)。

```powershell
$env:HUB_PORT='5326'
node docs/hub-11/mi11/start.mjs --fullscreen --sample
```

## 开发版隔离复测

另开两个终端。独立数据库用于模拟会话，避免测试角色进入试玩房间。第三个终端依次执行两条 Python 命令，每次测试结束确认 3019 在线数回到 0。

```powershell
$env:PORT='3019'
$env:HOST='127.0.0.1'
$env:GUANGLV_DATA_DIR=Join-Path $env:TEMP 'hub12-3019'
pnpm --filter @guanglv/game-server start
```

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3019'
pnpm --filter @guanglv/web-client exec vite --host 127.0.0.1 --port 5327 --strictPort
```

```powershell
python docs/hub-12/worlds.py
python docs/hub-12/multiplayer.py
```

## 实现与复测口径

- 主城 district-batch、city-architecture 和 local-landmarks 按纵向街段分配装饰构件，复用发光和普通材质。模型、灯串和投影都保留。npc-crowd 跳过隐藏角色骨骼矩阵递归，沿用既有可见距离和市场逻辑。垂直同步下使用浏览器帧回调时间戳，低帧按最慢 1% 的平均帧时折算。
- engine 和 player-avatar 在主城普通步行角色已落地且物理引擎判定休眠时跳过空步进。输入仍先执行。验证静止 3.2 秒步进 0 次，空格后身高位置 y=1.93，落地恢复 y=0.159，W 约 2.4 秒移动 13.8 米。调试定位到车旁后上下车成功，接驳车加速到 39 km/h。[驾驶](drive.jpg)
- multiplayer-client 按服务端精度为静止位置去重，每秒校准。remote-players 仅在必要时重设载具，丢弃离线角色的异步加载结果。漂流姿态继续逐包更新。
- 堆快照定位 N8AO 的 scene 字段持有首次场景。render-pipeline 和 n8ao.d.ts 改用实际字段，原继承设置器为空。style-unifier 释放实例网格自有缓冲，vehicle-effects 在引擎销毁时释放跨世界复用的烟尘与胎印实例。
- 试验过无父刚体和共享静态刚体。主城每 600 步中位耗时分别约 254 和 246 毫秒，原版约 242 毫秒，已撤回实验。类型检查、玩家构建通过，主 JS 约 4.30 MB，仍有大分块警告。

## PC、联机和切换

- 1080p Ultra，晴天 15 时。本轮静止 10 秒的位置包 121 → 10，26 个 NPC 中 6 个可见，骨骼矩阵更新约 97.0 万 → 22.3 万。开发版的 WebSocket、骨骼计数与生产版帧率分开采集。
- [广场](day.jpg) → [导览](map.jpg) → [沿街引路](guide.jpg) → [老友粉摊](arrival.jpg) → [骑楼夜景](street.jpg)。复用 HUB-10 v2 walk.py，端口改 5327。主城 6 个标准机位分别为 114、100、79、74、113、124 DC，空间违规 0。关闭阴影、重置计数后单次绘制。自由出生视角另测 132 DC。约 33 秒的广场至粉摊路线两轮分别 59.73 / 59.85 FPS，1% Low 40.53 / 47.22，最长 100 / 66.7 ms。前两轮数据来自休眠优化前的分区版本。
- [13 会话同房](multi.jpg)。一台 PC、一个渲染端与同机 12 个独立客户端连接，单后端、独立数据库。模拟客户端约 12 Hz 更新位置，核对 12 个目标位置、换房返回和离线后远端数量清零。未覆盖公网延迟和 13 台独立设备。
- 最终开发版往返主城和古龙山 6 轮。每次完成过渡并等 3.2 秒后收集垃圾。旧场景 WeakRef 存活 0/12，物理世界释放 12/12，N8AO 场景匹配 12/12。实例网格释放事件去重后 930/930。每次返城回出生点，刚体 793、碰撞体 794、几何体 284、纹理 107、程序 89。古龙山从第二轮起几何体 104、纹理 84、程序 92。返城 JS 堆 51.9 → 53.1 MiB，峰值 53.8 MiB。渲染器计数和 JS 堆均无法证明驱动层显存完全回收。

- 最终玩家版 1920×1080 按 D、A、W、S 各 10 秒，平均 59.60、60.00、60.00、60.00 FPS，1% Low 35.89、59.52、59.52、59.52，最长 50 ms。[前进](pc-w.jpg)和[返回](pc-s.jpg)
- 最终开发版 13 会话同房持续 60 秒，渲染端平均 59.89 FPS，1% Low 49.95，最长 33.4 ms。模拟端发送 714 轮，合计收到 94,932 次位置更新，包含渲染端的校准包。终点位置、换房返回与清场检查通过。

## 小米 11 Lite

- Chrome 78，USB 连接，玩家版 835×393 CSS 像素全屏。PC 模拟 mobile-60 的出生点单帧统计含阴影，提交三角形 1,036,763 → 658,117。另计关闭阴影的单遍绘制 137 → 130 DC。场景时间、玩家数和设备温度随测试变化，不能据此推算真机帧率增幅。
- [出生点](mi11.jpg)连续采集 30 个 10 秒窗口，每段开始读取电池温度和画布尺寸。平均 47.97 Hz，窗口中位 51.16，最低 28.54，最长帧 278.78 ms。电池温度 40–41°C，画布由 1544×727 经原动态分辨率调到 1127×530。[全部样本](mobile.csv)
- 重载后首段 40.91 Hz。触控摇杆前推 10 秒平均 34.38，1% Low 12.83，最长 98.45 ms。另一次步行至 SUV 并上车，[起步、制动及停止](mi11-drive.jpg)合计 10 秒平均 21.09，1% Low 10.76，最长 114.82 ms。采样为页面帧回调。
- 中间包 index-7ZGXa_dI.js 5 分钟静止平均 49.90，最差窗口 16.40，热机前推 10 秒仅 10.95 Hz。HUB-11 驻车的不同短测分别为 59.39 和 50.87 Hz。最终版仍存在热机长帧，未达到持续 60 FPS，降温效果尚无同条件对照。
