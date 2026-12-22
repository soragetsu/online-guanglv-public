# 05-01 第二次专项精修 · 南湾、白纱帘、观鱼窗

2026-12-15 · 🟡 待验收 · [主环试玩](http://127.0.0.1:5373/s03.html?world=world-baishawan&skipOnboarding=1) · [正式入口](http://127.0.0.1:5374/?world=world-baishawan&skipOnboarding=1) · [连续录像](trip.mp4) · [启动命令](../README.md)

工作树 `.worktrees/wt-world-baishawan`，分支 `feat/world-baishawan`，基线 12398cb 加白沙湾本地成果。白天从主环直行到 S03，F 入住。走上玻璃按 F 观鱼，X 起身。继续向前按 F 开帘，在露台正面及两侧转身看对岸。

![同机位对照，左为上轮，右为本轮](compare.jpg)

| 视角 | 上轮 | 本轮 |
| --- | --- | --- |
| 露台看南岸 | [原图](beforeshore.jpg) | [原图](aftershore.jpg) |
| 合帘 | [原图](beforeclosed.jpg) | [原图](afterclosed.jpg) |
| 开帘 | [原图](beforeopen.jpg) | [原图](afteropen.jpg) |
| 观鱼 | [原图](beforefish.jpg) | [原图](afterfish.jpg) |
| 室内斜望 | [原图](beforewide.jpg) | [原图](afterwide.jpg) |
| 黄昏 | [原图](beforedusk.jpg) | [原图](afterdusk.jpg) |

## 改动范围

- [lagoon.ts](../../../../worlds/world-baishawan/src/lagoon.ts) 沿实际水陆交界放置椰林、黑礁和灌木，远坡小冠层分批绘制。仅补南组朝向的岸段。全域植物和其他岸段仍按 RE-06 与 RE-07 排期。
- [sheer.ts](../../../../worlds/world-baishawan/src/sheer.ts)、[water-house.ts](../../../../worlds/world-baishawan/src/water-house.ts) 将中间平片和两侧硬褶换成两幅半透明布面，帘头固定，腰部收束，下摆随局部模拟风摆动。全域统一风向留给 RE-09。
- [reef-window.ts](../../../../worlds/world-baishawan/src/reef-window.ts) 放样鱼身、条纹、眼睛和鱼鳍，七条鱼分成两组交错穿行，转向和摆尾分别计算。碎珊瑚、石子、海草和投影采样实际海床。[terrain.ts](../../../../worlds/world-baishawan/src/terrain.ts) 与 [sea.ts](../../../../worlds/world-baishawan/src/sea.ts) 处理沙纹、动态焦散和浅滩色带。
- [index.ts](../../../../worlds/world-baishawan/src/index.ts)、[activity.ts](../../../../worlds/world-baishawan/src/activity.ts)、[stay.ts](../../../../worlds/world-baishawan/src/stay.ts) 接入场景、地面采样与近景更新。[house-finish.ts](../../../../worlds/world-baishawan/src/house-finish.ts) 调整窗光过渡。

## 验证

- 5373 定位包 index-CcG4rLDk.js，5374 正式包 index-BWBAQRLw.js。pnpm typecheck、pnpm build 和 weather-dev 构建通过。Vite 提示大分块。[正式入口自驾](prod.jpg)
- [实机合帘](toggle1.jpg) → [再开帘](toggle2.jpg) → [露台](player.jpg) → [夜景](dark.jpg)。观鱼持续 12 秒，逐帧 1962 个采样，玻璃投影范围内有 5～7 条鱼，鱼身中心最小水平间距 0.439 米。[玩家视角](observe.jpg) · [毫秒、最小间距、窗内数量](spacing.json)
- 录像 1440×810、H.264、60.64 秒。从主环进房、躺下、观鱼、开合帘、露台坐下、下水上梯再步行回桥，终点距起点约 0.10 米。[四处落水复测](fall.json) 各持续推杆 1.7 秒，观察 5.9 秒，短桥、平台、梯口、主环各回跳一次后站稳在 2.30 米。
- Edge 省电画质触屏模拟通过，[观鱼](touchfish.jpg)、[下梯](touchsea.jpg)、[转竖屏](vertical.jpg)和[返回](touchback.jpg)。安卓真机锁屏，Chrome 与微信真机待测。

### 1080p 性能

单人 Edge，RTX 4070 Ti，ultra，1920×1080。定位后静置再步行，逐帧完整管线计数，录像另跑。中间构建 index-CpK6rkO0.js 两次新页面首次靠近最长帧为 212.2 和 218.2 ms。改为复用顶点色材质并局部更新鱼尾后，最终版首次走近最长帧 30.2 ms。以下为短时采样。[初版](first.json) · [初版复现](retry.json) · [最终版](pc.json)

| 机位 | FPS | 1% Low | 最长帧 ms | DC | 峰值三角面 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 主环 | 164.95 | 161.29 | 6.2 | 107 | 864225 |
| 首次走近 | 157.68 | 50.83 | 30.2 | 107～116 | 877964 |
| 再次走近 | 164.51 | 128.62 | 12.2 | 107～116 | 877964 |
| 室内 | 164.95 | 160.92 | 6.3 | 103 | 862269 |
| 观鱼 | 164.95 | 159.57 | 6.4 | 103 | 970094 |
| 梯边 | 164.96 | 160.92 | 6.3 | 118 | 1615321 |
