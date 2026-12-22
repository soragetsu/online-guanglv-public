# BSW-RE-04B · 第二阶段实机样段 · 🟡 待验收

2026-12-14 · `.worktrees/wt-world-baishawan` · `feat/world-baishawan` · 12398cb 加前阶段本地成果

[西门步行](http://127.0.0.1:5358/spa.html?world=world-baishawan&skipOnboarding=1&view=door) · [前台直达](http://127.0.0.1:5358/spa.html?world=world-baishawan&skipOnboarding=1&view=desk) · [池边直达](http://127.0.0.1:5358/spa.html?world=world-baishawan&skipOnboarding=1&view=float) · [正式构建](http://127.0.0.1:5359/?world=world-baishawan&skipOnboarding=1) · [连续录像 56 秒](visit.mp4) · [审定稿](README.md)

![电脑实机与设计对照](compare.jpg)

## 试玩

从西门按 W 向东。到前台选领取手环，停下来可看接待特写。沿走廊前往亮青灯的柜子，开柜后自动换装。走到圆形地漏停留 3 秒，花洒自动停水，提前走开也可继续。到池边点扶栏入池，用 A/D 转向、W/S 划水，或拖动左下摇杆。起身面向西，原路回柜换装，再到前台还环。直接出门也会还环并恢复衣着。

自由参观可在前台右转去工坊和茶室，或直接到池边点换装入池。穿原装经过花洒不会出水。接待和开柜特写可点继续游览跳过。

[递环](staff.jpg) · [换装](change.jpg) · [冲淋](rinse.jpg) · [入池](entry.jpg) · [起身](back.jpg) · [女角色换装](female.jpg) · [女角色仰漂](female-pool.jpg)

![安卓实测](android.jpg)

## 自测

`pnpm typecheck`、`pnpm build --outDir "$env:TEMP/re04bprod5359"` 通过。[正式包上车驾驶](prod.jpg) index-VJ9J27kf.js。以下测量使用 weather-dev 定位包 index-DOCtkIqs.js，晴天，预热后完整帧逐帧计数。1% Low 取最慢 1% 帧时均值的倒数。计时和录像分开。

[电脑数据](pc.json) · RTX 4070 Ti，Edge 159，ultra，5360 连接 3041，零远端角色。11 时，五个静态点各 4.2 秒，向东入馆连续按 W 7.9 秒。

| 机位 | 画布 | FPS | 1% Low | 最长帧 ms | DC 峰值 |
|---|---|---:|---:|---:|---:|
| [大堂](lobby-view.jpg) | 1920×1080 | 164.96 | 161.29 | 6.20 | 130 |
| [衣柜](locker-view.jpg) | 1920×1080 | 164.96 | 160.92 | 6.30 | 127 |
| [池厅](hall-view.jpg) | 1920×1080 | 164.96 | 160.18 | 6.30 | 127 |
| [扶手](rail-view.jpg) | 1920×1080 | 164.96 | 160.92 | 6.30 | 113 |
| [仰漂](floating.jpg) | 1920×1080 | 164.96 | 161.29 | 6.20 | 95 |
| [入馆移动](walk-in.jpg) | 1920×1080 | 161.79 | 82.23 | 12.20 | 125 |

[安卓数据](phone.json) · M2101K9C，Android 12，Chrome 78，mobile-60，竖屏，12 时，各 4.6 秒。USB 定位到各点，真机触控领环、开柜、入池、起身、换回，复测自由参观后直接换装入池。两次离馆均确认临时套装移除、活动接管清空。首轮竖屏更衣镜头裁掉人物，拉远后已复测。

| 机位 | 画布 | FPS | 1% Low | 最长帧 ms | DC 峰值 |
|---|---|---:|---:|---:|---:|
| [前台](phone-desk.jpg) | 727×1411 | 60.98 | 60.64 | 16.50 | 65 |
| [池边](phone-pool.jpg) | 766×1487 | 60.54 | 36.52 | 32.85 | 48 |
| [仰漂](phone-float.jpg) | 786×1526 | 60.96 | 60.68 | 16.49 | 48 |

- [第一轮电脑](first-pc.json) 同后端观测到两个远端角色，前台峰值 182 DC，入馆移动 133.86 FPS。[首轮安卓](first-phone.json) 前台 1% Low 26.12 FPS。首轮使用 index-MDQyObF8.js。
- PC 从门外连续实走至离馆，视频含加载和操作。另以固定输入步进测试[主线](walk.json) 14/14、135.35 米，[两翼](garden.json) 26/26、224.70 米，[道路支线](branch.json) 7/7、437.02 米。触屏模拟 844×390 自由参观、工坊进退、池边直入，390×844 领环、跳过特写、冲淋中途走开、入池起身和离馆恢复均通过。
- [主城往返两轮](cycles.txt) 仰漂中切出，旧物理实例释放、场景子节点归零。白沙湾两轮 3270 刚体、3273 碰撞体，几何/纹理为 105/113 和 113/112。主城两轮均 294/109。显存完全释放、微信和持续热机未验证。

## 范围与复现

- 世界目录 `worlds/world-baishawan/src/` 下 `spa.ts` 负责接待员、柜门和感应花洒，`activity.ts` 负责选择、特写、进退和仰漂，`pool.ts` 负责倒影与涟漪，`spa-wardrobe.ts` 临时绑定服饰，`spa-audio.ts` 合成水下起伏声，`index.ts` 等待资源就绪。客户端 `apps/web-client/src/BayControls.tsx` 和 `bay.css` 增加双选项。
- 复用项目已有 CC0 角色与衣服部件。男款为短裤背心，女款为运动上衣和长裤。换装只在本人客户端显示。接待用文字和动作，冲淋区使用开放式感应花洒。扶栏为动作近似，手指未精确锁定栏杆。水面倒影和灯光采用着色器近似，材质细节仍比概念图简化。两翼精修及纪念章归下一阶段。
- 后端在工作树设 `$env:PORT='3040'` 后运行 `pnpm dev:server`。另开终端设 `$env:VITE_API_TARGET='http://127.0.0.1:3040'`，运行 `pnpm --filter @guanglv/web-client exec vite preview --host 127.0.0.1 --port 5358 --outDir "$env:TEMP/re04bqa5358" --strictPort`。5358 使用本机临时构建及 spa.html 定位页。正式包预览改用 5359 和 re04bprod5359。
