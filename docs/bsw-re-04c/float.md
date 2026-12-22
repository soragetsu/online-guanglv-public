# BSW-RE-04C-01 · 盐海漂漂乐 · ✅ 已验收

2026-12-14 19:20（UTC+8）负责人确认通过，含入水返修。

## 19:17 入水返修

[新版录像](entry.mp4) · [齐胸入水](enter-water.jpg) · [后靠](enter-lean.jpg) · [躺平](enter-float.jpg) · [竖屏模拟](enter-portrait-end.jpg) · [单人数据](entry-perf.json)

activity.ts、BayControls.tsx、bay.css 已更新。入池短转场后，在扶栏内侧屈膝、后靠、浮起，2.15 秒内自动漂移 1.38 米。定位包 index-CUd6NarH.js，正式包 index-FJbMCTpZ.js。类型检查、构建、读报及触屏模拟中断、重入、黄鸭起身通过。1080p ultra 静漂 164.96 FPS、102 DC，连划 164.95 FPS、96–106 DC。手机锁屏，本轮未复测真机。

## 18:49 首版记录

2026-12-14 · .worktrees/wt-world-baishawan · feat/world-baishawan · 12398cb 加本地成果

[池边试玩](http://127.0.0.1:5363/spa.html?world=world-baishawan&skipOnboarding=1&view=float) · [西门步行](http://127.0.0.1:5363/spa.html?world=world-baishawan&skipOnboarding=1&view=door) · [正式包](http://127.0.0.1:5364/?world=world-baishawan&skipOnboarding=1) · [连续录像 34.56 秒](visit.mp4)

![读报](read.jpg)

从西门按 W 直走到扶栏，点「下水漂一会儿」。按 A 或 D 单划转向，同时按前滑，按住 S 再松开回弹。看报时先轻点两次 D，保持 3 秒后翘腿。拍照进入行旅摄影，按 P 返回。黄鸭向一侧滑时轻划另一侧，20 秒内取最长连续保持时间。起身自动回池畔并换回原装。最好成绩按本机浏览器来源保存。

[西门](door.jpg) · [池沿](rail.jpg) · [报角](wet.jpg) · [摄影净景](photo-clean.jpg) · [黄鸭结算](result.jpg) · [起身](exit.jpg)

| 角色 | 侧面 | 正面 | 俯视 |
|---|---|---|---|
| 男 | [侧面](male0.jpg) | [正面](male1.jpg) | [俯视](male2.jpg) |
| 女 | [侧面](female0.jpg) | [正面](female1.jpg) | [俯视](female2.jpg) |

## 实测

pnpm typecheck 与 pnpm build --outDir "$env:TEMP/c4prod" 通过。[正式包驾驶](prod.jpg) index-DrYdjCFG.js。专项定位包 index-czEzqpuq.js 使用 weather-dev，晴天预热后逐帧复位渲染计数，录像分开跑。1% Low 取最慢 1% 帧时均值的倒数。

| 环境 | FPS | 1% Low | 最长帧 ms | DC |
|---|---:|---:|---:|---:|
| 4070 Ti · Edge 159 · 1080p ultra 单人静漂 | 164.96 | 160.32 | 6.3 | 99 |
| 单侧连划 | 164.95 | 160.71 | 6.3 | 93–106 |
| 读报 | 164.95 | 161.29 | 6.2 | 93–95 |
| 黄鸭 | 163.05 | 77.09 | 18.4 | 96 |
| 安卓 12 M2101K9C · Chrome 78 · 静漂 1277×576 | 47.70 | 20.32 | 49.23 | 51 |
| 读报 1127×508 | 45.53 | 20.30 | 49.27 | 58 |
| 黄鸭 1127×508 | 45.59 | 18.27 | 65.74 | 53 |

[电脑](pc.json) · [安卓](phone.json) · [触控](touch.txt) · [竖屏](phone-portrait.jpg) · [横屏](phone-paper.jpg) · [重试](phone-retry.jpg)。安卓双指前滑约 1.34 米，按压至 4.80 米、松开回弹到 5.10 米，触控读报成功，起身恢复。手机每点 4.6 秒，微信、持续热机和冷启动帧率待测。[首轮电脑](pc-first.json) 峰值 162 DC，另查同服有两名远端角色，复测使用独立 3061 后端。[首轮手机](phone-first.json) 黄鸭最长帧 131.33 ms。

[固定输入](input.txt) 30、60、120 Hz 同序列末位移和朝向相同。西门步行直达，静置黄鸭实机最长 6.4 秒，再来一局重置倒计时且保留纪录。摄影停留 2.1 秒挑战显示冻结。男女角色起身后活动与套装移除。[两轮切换](cycles.txt) 旧物理释放、旧场景子项为零，主城两次均为 291 几何、106 纹理。渲染目标与显存完整释放、逐指穿插、首次真人反馈待核实。

## 开发与复现

世界目录 worlds/world-baishawan/src 内 floating.ts 负责固定步进、浮力与挑战，pool-props.ts 负责小报、示范人物、浮标和鸭子，activity.ts 负责姿势、相机、计分和恢复。客户端 apps/web-client/src 的 BayControls.tsx 与 bay.css 负责键盘和多点触控。

在功能树三个 PowerShell 窗口分别运行以下各组。池边直达依赖本机定位包中的 spa.html，正式包从海湾出生点进入。

```powershell
$env:PORT='3061'
pnpm dev:server

$env:VITE_API_TARGET='http://127.0.0.1:3061'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/c4qa" --host 127.0.0.1 --port 5363 --strictPort

$env:VITE_API_TARGET='http://127.0.0.1:3061'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/c4prod" --host 127.0.0.1 --port 5364 --strictPort
```

西门复测脚本误覆盖旧 docs/bsw-00/door.jpg，已用当时保留的 index-DW2SmElJ.js 构建和原 bsw_walk.py 相同机位重拍补回。原图字节未能找回。
