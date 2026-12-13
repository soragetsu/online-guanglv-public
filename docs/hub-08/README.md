# HUB-08　邕城晴雨样段

2026-12-13 · [同机位对照与录像](index.html) · [玩家版](http://127.0.0.1:5308/?skipOnboarding=1) · [开发版](http://127.0.0.1:5318/?skipOnboarding=1)

## 接力边界

工作树 D:/dh/网上广旅/.worktrees/wt-hub-remake，分支 feat/hub-remake，基线 90d1a99。沿用 HUB-06 六个已改源码文件及 docs/hub-06 的未提交成果，备份位于 %TEMP%/hub08-20261213150507，包含 hub06.patch 和 hub-06 目录。本次只在该树开发，主树只更新总任务书。未提交、合并、推送或发布。HUB-08 全城阶段留待 HUB-07 之后。

- packages/shared-protocol/src/environment.ts 复用天气阶段与抽样函数，未调整网络消息格式。apps/game-server/src/environment-service.ts 控制联机周期，index.ts 移除直接改全局状态的 POST /api/admin/environment。开发者改用本地调试。
- apps/web-client 的 vite.config.ts 和 src/App.tsx 区分构建，packages/ui-hud/src/components 的 HudOverlay、MobileMenuDrawer、PostcardOverlay 控制入口，正式版不暴露引擎与 M5 调试对象。后续 HUD 和手机任务要继续按回调是否存在判断权限。
- packages/engine-core/src 的 visual/environment-cycle.ts 管理离线调度、调试权限、阴雨光照及湿度，procedural-textures.ts 调整天空，visual/weather-fx.ts 合批雨丝和水花，按世界坐标遮挡，铺装使用视角相关的天光反射近似，不包含实时建筑镜像。
- worlds/world-hub-port/src/index.ts 在原 HUB-06 改动之上补充样段铺装高度和材质接入。遮雨读取五间骑楼样铺的 userData.arcade，水花读取 userData.rainSurfaces。仅针对广场至骑楼走廊标定，其他区域沿用默认水花高度。未做全城、多屋顶、桥下和其他世界的遮雨验收。没有引入外部素材。

## 试玩与重建

在工作树根目录执行。服务已运行时直接打开上方链接，原 5310 保持 HUB-06。开发版点击顶部天气图标，拖到 15:00，依次选晴朗、细雨和暴雨，每次等待约 10 秒。按恢复同步回到服务器周期。玩家版天气只读，P 键摄影仍可用。

~~~powershell
pnpm typecheck
pnpm build --outDir .vite/hub08-prod
pnpm --filter @guanglv/web-client exec vite build --mode weather-dev --outDir .vite/hub08-dev
# 单独终端启动服务器
$env:HOST='127.0.0.1'
$env:PORT='3018'
$env:GUANGLV_DATA_DIR="$env:TEMP\hub08-server"
pnpm start:server
# 以下两条预览命令各开一个终端，每个终端都先设置 VITE_API_TARGET
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/hub08-prod --host 127.0.0.1 --port 5308 --strictPort
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/hub08-dev --host 127.0.0.1 --port 5318 --strictPort
~~~

类型检查与两种构建通过，Vite 提示部分分块大于 900 kB。玩家版 index-D59ebLUH.js，开发版 index-CKC2rgEq.js。复测时关闭接入 3018 的其他页面，按下面顺序运行，会覆盖本目录同名记录。使用 Node 24 和 Python Playwright Chromium。

~~~powershell
node docs/hub-08/sim.mjs
pnpm --filter @guanglv/game-server exec tsx ../../docs/hub-08/service.ts
foreach ($test in 'cams','film','permissions','timing') {
  python -X utf8 "docs/hub-08/$test.py"
  if ($LASTEXITCODE) { throw $test }
}
~~~

## 随机天气

晴天 15–30 分钟，多云 8–15 分钟，雾 5–10 分钟，小雨 3–6 分钟，雷雨 2–4 分钟。按现实时间调度，在线用户共用服务端状态。只有多云可以转雨，雨后转晴，淡出结束后至少 30 分钟才可再次降雨。清晨提高出雾概率，午后提高降雨中雷雨的比例。新服务进程从晴天开始，重进同一服务器不会重抽。无服务器的独立会话使用相同规则，未跨离线重启保存。

[固定种子模拟](sim.jsonl) 每组 20 万阶段，按目标天气持续时长统计，含过渡段，不能理解成每小时固定配额。模拟服务端 5 秒轮询，晴 60.057%、多云 24.962%、雾 8.142%、细雨 5.855%、雷雨 0.984%，最短无雨 1803 秒。离线秒级模型最短 1800 秒。[实际调度器加速检查](service.jsonl) 另测服务端 2 万次和离线 1000 次阶段切换，检查雨前多云、最短间隔与服务端重复读取。非连续数万小时实机运行。

## 机位与性能

[采样明细](cams.json) 使用 RTX 4070 Ti、Chromium、1920×1080 Ultra。15 时，单客户端。固定相机将角色定位到相机附近，保证雨落在机位周围，可能与 HUB-06 的固定出生点统计不同。按单帧主场景统计，不累加阴影与后处理。动态行人和车辆可能影响结果。

| 天气 | 六个标准机位绘制次数 | 广场 / 街口 / 檐下 |
| --- | --- | --- |
| 晴天 | 121 / 93 / 78 / 75 / 119 / 122 | 117 / 86 / 83 |
| 细雨 | 122 / 94 / 84 / 74 / 120 / 125 | 118 / 87 / 84 |
| 雷雨 | 122 / 95 / 77 / 74 / 122 / 125 | 119 / 85 / 82 |

空间违规 0。晴天降雨层 0 次，雨天 1 次。雨丝和水花分开绘制时试驾广场曾为 126 次，合批后为 125 次。

[双客户端记录](permissions.json) 两个独立浏览器上下文同服，开发端手动雷雨，玩家仍为晴朗，下一次天气时间戳未改变，开发端恢复同步通过。玩家版顶部只读、全局引擎与 M5 调试入口关闭、按 P 可进入摄影且无天色和天气选项。844×390 触控模拟核验两版抽屉，未做手机真机测试。

[55.68 秒连续实录](film.webm) 从出生点以 W 步行、引擎输入转向，未传送。抵达老友粉摊，走出檐口后返回，F 触发八桂风物叠层三消。录像和性能分开采集。独立步行使用 requestAnimationFrame 帧间隔，1% Low 为最慢 1% 帧平均耗时换算。

[最终独立步行](timing.json) 细雨 33.95 秒，平均 59.59 FPS、1% Low 35.85 FPS、最长 133.4 ms。平均 60 和 1% Low 50 目标未达，未将样段结果外推到全城或多人。
