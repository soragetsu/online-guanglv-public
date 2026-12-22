# 05-01 · 听海水屋质感精修

2026-12-15 · 🟡 待验收 · [白天直达](http://127.0.0.1:5373/s03.html?world=world-baishawan&skipOnboarding=1) · [夜间直达](http://127.0.0.1:5373/s03.html?world=world-baishawan&skipOnboarding=1&night=1) · [正式入口](http://127.0.0.1:5374/?world=world-baishawan&skipOnboarding=1) · [实走录像](trip.mp4) · [原样段及启动命令](../README.md)

工作树 `D:/dh/网上广旅/.worktrees/wt-world-baishawan`，分支 `feat/world-baishawan`，12398cb 加本地既有成果。沿主环走到中间的 S03，F 入住，右边躺床，中央看鱼，走向海面拉帘。露台左右落座，面向海左侧下梯。F 上梯，X 直接返回。

![四组同机位对照，左为精修前，右为精修后](compare.jpg)

## 对照机位

1920×1080，同一组相机位置与注视点。前三组为晴天 11 时，夜归 19 时 18 分。以下为定位构建直接渲染的净景，录像包含角色和操作界面。

| 机位 | 精修前 | 精修后 | 检查细节 |
| --- | --- | --- | --- |
| 门廊 | [原图](oldentry.jpg) | [本版](newentry.jpg) | 竖木纹、柱脚、叶片与带灯罩的桥灯 |
| 床边 | [原图](oldbed.jpg) | [本版](newbed.jpg) | 木质檐底、椽条、枕被和壁板 |
| 露台 | [原图](oldterrace.jpg) | [本版](newterrace.jpg) | 架空躺椅、软垫、织物搭巾、地板阴影 |
| 夜归 | [原图](oldnight.jpg) | [本版](newnight.jpg) | 山墙窗、门灯墙面光晕 |
| 屋群 | [原图](oldroof.jpg) | [本版](newroof.jpg) | 红褐陶瓦分层、双翘屋脊 |
| 观鱼 | [原图](oldglass.jpg) | [本版](newglass.jpg) | 窗框投影、边缘高光、玻璃下鱼群 |

## 实现范围

- [house-finish.ts](../../../../worlds/world-baishawan/src/house-finish.ts) 用固定种子绘制木纹，按板材朝向投射，整组共享一张 1024×512 纹理。接触阴影按家具底面估算，玻璃按观察方向计算窗框和天空的近似反射。主要目标是让低机位看见窗光，俯视时保留水下细节。
- [water-house.ts](../../../../worlds/world-baishawan/src/water-house.ts) 在南组五栋上拆分瓦面和木檐底，用错缝木板覆盖深色基层，给观鱼窗留洞。S03 加入圆角靠垫、床品、连续褶帘、躺椅和种植带。使用项目已有 Three.js 几何体及自绘纹理。
- [index.ts](../../../../worlds/world-baishawan/src/index.ts)、[activity.ts](../../../../worlds/world-baishawan/src/activity.ts)、[stay.ts](../../../../worlds/world-baishawan/src/stay.ts) 传递同一纹理，世界卸载时释放。局限包括远处山体仍沿用原有地形配色，玻璃仅估算窗景，角色和移动物体没有镜像。

## 验证

pnpm typecheck、pnpm build 及 weather-dev 构建通过。正式包 index-b1NGXdxF.js，定位包 index-DLHijb-M.js，两个代理健康检查正常。构建有大分块提示。对照基线 index-CXh0AZay.js。

- [正式入口](prod.jpg)上车驾驶到 81 km/h。定位包 [45.36 秒实走](trip.mp4) 为 1440×810 H.264，开场定位至主环后依次[开门](open.jpg)、[躺床](bed.jpg)、[观鱼](fish.jpg)、[开帘](curtain.jpg)、[落座](chair.jpg)、[下水](sea.jpg)、[上梯](back.jpg)、[返回主环](return.jpg)，终点距起点约 0.085 米。
- [四处落水轨迹](fall.json) 分别从短桥、平台、梯口、主环持续推杆 1.7 秒，观察 5.9 秒。每处仅回跳一次，松手后脚底稳定在 2.30 米。每个采样点记录毫秒、X、Y、Z。
- [低画质触屏模拟](touch.jpg) 完成[观鱼](touchfish.jpg)、[横屏下梯](touchsea.jpg)、[转竖屏](vertical.jpg)和[返回](touchback.jpg)。安卓真机锁屏，Chrome 和微信真机待测。

[性能原始记录](pc.json) · [中间版本首轮](first.json)。Edge、RTX 4070 Ti、ultra、1920×1080，采样与录像分开。1% Low 以最慢 1% 帧的平均耗时换算。中间版本 index-4UrijGCm.js 走向门廊时 1% Low 43.86，最长帧 31.5 ms。

| 机位 | FPS | 1% Low | 最长帧 ms | DC | 峰值三角面 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 主环 | 164.96 | 160.18 | 6.4 | 103 | 670531 |
| 首次走近 | 163.50 | 93.24 | 18.3 | 103～105 | 673495 |
| 再次走近 | 164.96 | 161.29 | 6.2 | 103～105 | 673495 |
| 室内 | 164.96 | 159.09 | 6.5 | 100 | 669345 |
| 观鱼 | 164.95 | 159.57 | 6.3 | 92 | 765625 |
| 梯边 | 164.96 | 160.55 | 6.3 | 105 | 1410848 |
