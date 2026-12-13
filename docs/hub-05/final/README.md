# HUB-05 全城精修与验收

2026-12-13 · feat/hub-remake · .worktrees/wt-hub-remake · [前台横屏实测](phone-grid.jpg) · [试玩](http://127.0.0.1:5310/?skipOnboarding=1)

## 真机

小米 M2101K9C，Android 12，Chrome 78，默认正式构建 index-BUdI4NhW.js。USB 映射本地预览，直接启动手机 Chrome，通过游戏全屏按钮锁定横屏。采样前检查浏览器前台、页面可见性、焦点及画布。视口 873×393，开始采样时画布 1615×727，动态 DPR。三段各 10 秒，帧率按 requestAnimationFrame 间隔统计，1% Low 为最慢 1% 帧平均间隔的倒数。见 [原始数据](mobile.json)。

| 场景 | FPS | 1% Low | 最长帧 |
|---|---:|---:|---:|
| 出生点 | 58.05 | 22.83 | 82.1 ms |
| 老友粉摊 | 56.44 | 28.09 | 49.2 ms |
| 接驳车行驶 | 55.71 | 28.08 | 49.3 ms |

通过 Chrome 调试接口向真机页面派发触摸事件，摇杆前进约 19.2 米，游单三个按钮均到正确目标。点击互动进入两款小游戏，用测试接口关闭，[首次六堡茶盖章](mobile-prior.json)，最终复测保留已有印章。用测试接口定位至接驳车旁，触摸上车并行驶 53.53 米。未测试小游戏通关、排行榜、微信或多机型。

- [步行](mobile-spawn.jpg) · [游单](mobile-menu.jpg) · [三消](mobile-interaction1.jpg) · [水果](mobile-interaction2.jpg) · [茶摊](mobile-interaction3.jpg) · [接驳车](mobile-drive.jpg)
- Chrome 78 的默认构建已支持本次流程。主入口增加画布单半径圆角兼容，Vite 降低语法目标、展开 CSS 级联层，旧浏览器补齐摇杆定位和交互色。游单展开后位于摇杆触摸区上方。手机测试结束已关测试页，撤销本次建立的端口映射，保留原有 5306。

## 北环首次经过

以下三轮为水面最终修正前的 index-KgoJqoiW.js，RTX 4070 Ti，Chromium 无头，ANGLE D3D11，1920×1080，Ultra。三轮各启动新浏览器，晴天 11 时，车辆在北环定位后沿总部环线驾驶 60 秒，四个转角，每轮约 713 米。

| 数据 | 平均 FPS | 1% Low | 最大间隔 |
|---|---:|---:|---:|
| [优化前第一次](../loop.json) | 59.00 | 22.44 | 949.8 ms |
| [第一次](cold1.json) | 59.89 | 49.92 | 66.7 ms |
| [第二次](cold2.json) | 59.89 | 49.92 | 66.7 ms |
| [第三次](cold3.json) | 59.89 | 49.95 | 66.5 ms |

[水面修正后最终构建复测](single.json) 同样跑满 60 秒，713.38 米，59.89 FPS，1% Low 49.93，最长 66.7 ms。主城启动和返城复用与目标色彩空间一致的渲染管线预编译。约 8.2 秒、x≈52、z=-148 仍出现两次短帧率下降。虽然最大帧间隔缩短约 93%，平均值仍低于 60 FPS，不能判定完全消除首过顿挫。

## 绘制、天气和回归

- [单人](solo.json) 依照 M6 关闭阴影、重置统计、单次直绘。总部 121、骑楼 85、江边 76、营地 75、文旅园 119、试驾 123。夜间檐下 73、摊前 90，优化前为 129 和 243。不同角色、视角会影响结果。
- [多客户端同时运行](multi.json) 时试驾 134 次，其中一个远端玩家占 11 次，超过建议的 125 次。该轮摊前 112 次。未验证多人满载。
- [环境与碰撞](climate.json) 在最终版本覆盖晴天、多云、雾、小雨、雷雨、晴夜。调整主城独占水面效果后重新核查最终渲染管线，见 [夜景对照](river-check.jpg)。柜台、柱脚、东侧摊位均能阻挡步行，走廊向前通行 9.13 米。未逐一穷举全城碰撞体。
- [三桥与出库](bridges.json) 和 [跨世界](routes.json) 在水面最终修正前完成。三辆车出库，三桥双向 6/6，总部中轴、东西向、文旅园、双码头通行。接驳车过门架后使用旅行接口返城，仍处于驾驶状态，游单 5/5，往返空间违规均为 0。采用分段测试，非单次连续通关。
- 额外十次切换旧物理世界释放 10/10。主城 789 刚体、790 碰撞体，古龙山 1532 刚体、1542 碰撞体。主城五次纹理计数 109、119、119、119、130，几何体 298、291、291、291、291。多客户端与加载时点影响统计，未能验证显存完全释放。
- pnpm typecheck 九项通过，pnpm build 通过，Vite 提示部分块大于 900 kB。未合并、推送或发布。

## 工作树范围

- packages/engine-core/src/visual/scene-visual-enhancer.ts 的增强水面仅在材质提供气候参数时启用主城夜色和天气分支。

- apps/web-client 下的 vite.config.ts、src/main.tsx、canvas-compat.ts、index.css、CityWalk.css 处理旧安卓构建和触控布局。
- packages/engine-core/src/engine.ts 仅调整主城预编译选择。packages/ui-hud/src/components/VirtualJoystick.tsx 保留现代浏览器安全边距，旧浏览器回落到像素值。
- worlds/world-hub-port/src 下的 index.ts、yongjiang-waterfront.ts 让路面与石材随湿度变色，广场、花灯、江岸饰灯随夜色和云量变化，江水按夜色、云量、雨量调整高光与桥灯倒影。
- qilou-district.ts 分开处理柱脚与柱身碰撞，按实物拆分柜台与雨篷碰撞。arcade-occlusion.ts 对街区内低机位执行实墙遮挡判断，绘制后恢复可见性。未新增外部素材。

## 复测

在工作树根目录执行，后端、预览分别运行。真机脚本需要已授权的 Android USB 调试、Chrome 和 Node 24。复测会覆盖同名结果，建议先复制本目录。冷启动性能测试单独运行。

~~~powershell
pnpm typecheck
pnpm build
pnpm start:server
pnpm --filter @guanglv/web-client exec vite preview --host 127.0.0.1 --port 5310 --strictPort
pwsh -File docs/hub-05/final/mobile.ps1
pwsh -File docs/hub-05/final/cold.ps1
python -X utf8 docs/hub-05/final/audit.py
python -X utf8 docs/hub-05/final/climate.py
python -X utf8 docs/hub-05/final/bridges.py
python -X utf8 docs/hub-05/final/routes.py
~~~


