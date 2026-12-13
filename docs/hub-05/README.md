> 以下为精修前的诊断记录。当前交付见 [完整报告](final/README.md) 与 [实景图册](final/index.html)。

# HUB-05 主世界回归与性能排查

2026-12-13 · .worktrees/wt-hub-remake · feat/hub-remake · 仅测试与诊断。原任务书截至 HUB-04，本次将 HUB-05 暂定为整体验证和定位问题。未改变前序验收状态。

## 北环首次停顿

使用工作树已有 5310 构建 index-DweF_p-Z.js，Chromium 无头，RTX 4070 Ti，1920×1080 Ultra，晴天 11 时，同一会话连续驾驶三轮，每轮 60 秒。

| 环线 | 平均 FPS | 1% Low | 最长帧 | 距离 |
|---|---:|---:|---:|---:|
| 首次 | 59.00 | 22.44 | 949.8 ms | 702.91 m |
| 第二轮 | 60.00 | 59.52 | 16.8 ms | 713.37 m |
| 第三轮 | 60.00 | 59.52 | 16.8 ms | 713.34 m |

[原始帧统计](loop.json) · [首圈画面](ring1.jpg) · [CPU 采样](profile.json) · [材质计时](material.json)

首圈约 9 秒，北环 x≈51.9、z=-148。独立采样中 getProgramInfoLog 累计约 805 ms。另一次插桩中，qilou-architectural-trims_chunk_0:-1 两次 MeshStandardMaterial 绘制分别耗时 489 和 372.3 ms，内含 447 和 367.8 ms 程序日志等待，合计约占 884.6 ms 渲染的 92%。这是着色器首次使用时的同步等待，不能把日志本身当成编译慢的根因。来源见 packages/engine-core/src/prefabs/qilou-visuals.ts，未改动公共模块。

## 路线与资源

[交互和十次切换](routes.json) · [六机位与空间检查](data.json) · [总部](cam01.jpg) · [檐下](arcade.jpg) · [摊前](stall.jpg)

- 三摊互动、接驳车试驾、过门架、古龙山返城后游单 5/5，往返仍在驾驶，前后空间违规 0。各段通过测试接口定位后模拟按键，小游戏仅验证入口。另跑街区、园区、码头步行。模拟 5 辆车跨段 75 次，最大单步 0.625 米。
- 额外往返五次，每次落地约 1.1 秒后采样。旧物理世界 10/10 已执行释放且引用清空。古龙山刚体/碰撞体 1532/1542，主城 712/713。古龙山几何/纹理 108/88，主城依次 291/108、291/108、298/120、291/119、291/119。需要固定返城相机和异步加载完成时点复核，尚不能证明显存零泄漏。
- M6 单遍直绘，六机位依次 121、103、76、75、119、123 次，均 ≤125。补充夜景檐下 129、摊前 243。摊前镜头朝向城内，需复查墙后不可见的总部、车辆和游船等远景绘制。

## 小米 M2101K9C 真机

Android 12，Chrome 78.0.3904.96，USB。原构建入口报 Unexpected token '?'，独立 Chrome 78 目标构建又遇到 Canvas 2D roundRect 缺失。仅在测试页加入等半径圆角兼容函数后进入 mobile-60。默认构建仍白屏。

[总部真机单帧](gpu-hub.jpg) · [老友粉摊真机单帧](gpu-stall.jpg) · [按钮传送落点](phone-shops.json) · [真机记录](phone.jsonl)

Chrome 未正常前台刷新，原始画布 727×1。测试脚本临时按窗口高度调整画布并调用实际渲染管线，输出 727×1411 两张画面。通过 DOM 点击游单三摊，落点与目标一致。尚无有效前台帧率、横屏触控、实机驾驶或微信结果。

## 复测方法

在工作树根目录运行，先启动后端和预览，再按顺序运行脚本，每次将覆盖对应数据。性能对照请独立运行。

~~~powershell
pnpm typecheck
pnpm build
pnpm start:server
pnpm --filter @guanglv/web-client exec vite preview --host 127.0.0.1 --port 5310 --strictPort
python -X utf8 docs/hub-05/loop.py
pwsh -File docs/hub-05/run.ps1
python -X utf8 docs/hub-05/material.py
python -X utf8 docs/hub-05/view.py
~~~

手机诊断在单独终端运行。只对测试页启用兼容函数，保持手机 Chrome 在前台。手机打开 http://127.0.0.1:5311/ 后自动采样。结束时停止该服务并撤销本次 USB 映射。

~~~powershell
pnpm --filter @guanglv/web-client exec vite build --target chrome78 --outDir dist-hub05
$adb="$env:TEMP\gl-phone-05\platform-tools\adb.exe"
& $adb reverse --no-rebind tcp:5311 tcp:5311
node docs/hub-05/phone.mjs
& $adb reverse --remove tcp:5311
~~~

## 对照与修复建议

[北环预绘对照](view.json) 使用相同渲染管线在驾驶前朝北环东侧绘制一帧，程序数由 110 到 112，耗时 945.6 ms。随后独立跑前 19 秒，225.72 米，60.00 FPS、1% Low 59.52、最长 16.8 ms。说明提前使用能转移等待，尚未降低总开销。只调整视锥标记没有新增程序，直接调用底层渲染器还引入了额外变体。warm、direct、pipeline 探索运行与其他任务有重叠，不纳入性能基线。

本轮 pnpm typecheck 九项通过，独立兼容构建通过，大分块警告仍在。桌面使用原有构建，未重跑全仓 build。

建议确认后在同一工作树先处理两项。第一，在主世界挂载时对骑楼装饰对应的两种程序做异步预编译，检查真实管线的阴影、灯光与材质组合，避免把近一秒阻塞搬到进城。第二，在网页端评估兼容目标并补齐圆角和布局降级，验收以手机原始入口正常显示、前台横竖屏操作及实测帧率为准。若需要引擎公共预编译接口，先明确本树唯一负责范围。再针对摊前遮挡开展分区剔除，保持近景完整。使用三次独立冷启动各 60 秒、本轮六机位及两个夜景机位复测，目标平均至少 60 FPS、各机位不超过 125 次、无可复现首过长帧，同时对比进城等待和十次切换资源。

