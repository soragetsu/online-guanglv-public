# BSW-RE-04 · 盐疗康乐中心

2026-12-14 · 🟡 待验收 · .worktrees/wt-world-baishawan · feat/world-baishawan · 12398cb 加 RE-03 验收版。开工备份 D:/dh/备份/BSW-RE-04-20261214-1701.zip，290 项压缩包读取校验通过。

[西门直达](http://127.0.0.1:5355/spa.html?world=world-baishawan&skipOnboarding=1&view=door) · [正式构建](http://127.0.0.1:5356/?world=world-baishawan&skipOnboarding=1) · [入馆至离馆连续录像](visit.mp4) · [审定图与实机对照](compare.jpg) · [保存结果](saved.jpg) · [导出的 1440×960 盐画](print.png)

西门向东，按 W 沿地面金线走，在提示处点接待、更衣寄存、冲淋，继续到池边点入盐池。A/D 转向，W/S 划水，触屏用左下摇杆。起身后面朝西，沿金线回到大堂，在接待台对面向南转入盐画工坊。扫动显影、保存，回工坊后从西门离馆。更衣与冲淋可跳过。普通构建从南侧出生，沿滨海道向北过桥，看到盐疗馆后向西沿落客道绕到正门。

对照图左列为 RE-00 设计稿，右列为本轮 3D 场景自由相机，依次为屋盖、正门、池厅。主体宽约 64 米、南北长 92 米，门前弧墙、低翼和三角采光口按审定图重建。室内分区为游线设计。更衣用寄存提示，冲淋和仰漂沿用角色原装扮。茶室落座、温盐床躺卧，日晒场和洞穴提供解说机位。声音使用现有水声、洞穴声区和操作提示音。

[接待](desk.jpg) · [寄存](locker.jpg) · [冲淋](wash.jpg) · [听泉](garden.jpg) · [盐晶洞](crystal.jpg) · [温盐床](bed.jpg) · [茶室](tea.jpg) · [无边池](terrace.jpg) · [日晒场](pan.jpg) · [离馆](exit.jpg)

## 运行与测量

工作树运行 pnpm typecheck 和 pnpm build 通过。后端复用 3040。前端设置 VITE_API_TARGET=http://127.0.0.1:3040 后运行 pnpm --filter @guanglv/web-client exec vite preview --host 127.0.0.1 --port 5356 --strictPort。5355 为 weather-dev 独立构建，临时目录 %TEMP%/re04qa5355，另带 spa.html 定位页。两项预览均保留在本机。

单客户端 Edge 159，RTX 4070 Ti，ultra，1920×1080。晴天，白天 12 时、夜间 21 时。载入后定位并预热，静态各 4.2 秒，另测从门外持续按 W 8.3 秒。完整渲染帧逐帧清零，1% Low 取最慢 1% 平均帧时倒数。截图、录像与计时分开。[PC 原始数据](pc.json)

| 入口 | 玩家视角 | 净景 | FPS | 1% Low | 最长帧 ms | DC 峰值 |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| [正门](http://127.0.0.1:5355/spa.html?world=world-baishawan&skipOnboarding=1&view=door) | [画面](door.jpg) | [净景](door-clean.jpg) | 164.96 | 161.29 | 6.20 | 121 |
| [大堂](http://127.0.0.1:5355/spa.html?world=world-baishawan&skipOnboarding=1&view=hall) | [画面](hall.jpg) | [净景](hall-clean.jpg) | 164.72 | 141.70 | 12.10 | 119 |
| [池厅](http://127.0.0.1:5355/spa.html?world=world-baishawan&skipOnboarding=1&view=pool) | [画面](pool.jpg) | [净景](pool-clean.jpg) | 164.48 | 126.81 | 12.10 | 137 |
| [仰漂](http://127.0.0.1:5355/spa.html?world=world-baishawan&skipOnboarding=1&view=float) | [画面](float.jpg) | [净景](float-clean.jpg) | 164.95 | 161.29 | 6.20 | 106 |
| [水庭](http://127.0.0.1:5355/spa.html?world=world-baishawan&skipOnboarding=1&view=court) | [画面](court.jpg) | [净景](court-clean.jpg) | 163.29 | 82.26 | 12.30 | 132 |
| [工坊](http://127.0.0.1:5355/spa.html?world=world-baishawan&skipOnboarding=1&view=art) | [画面](art.jpg) | [净景](art-clean.jpg) | 164.95 | 160.55 | 6.30 | 125 |
| [露台](http://127.0.0.1:5355/spa.html?world=world-baishawan&skipOnboarding=1&view=deck) | [画面](deck.jpg) | [净景](deck-clean.jpg) | 164.72 | 141.41 | 12.10 | 107 |
| [夜间](http://127.0.0.1:5355/spa.html?world=world-baishawan&skipOnboarding=1&view=night) | [画面](night.jpg) | [净景](night-clean.jpg) | 164.96 | 160.18 | 6.30 | 112 |
| [入馆移动](http://127.0.0.1:5355/spa.html?world=world-baishawan&skipOnboarding=1&view=door) | [画面](moving.jpg) | [净景](moving-clean.jpg) | 163.39 | 84.90 | 12.20 | 120 |

安卓 M2101K9C，Android 12，Chrome 78，mobile-60，动态画布依次为 679×1319、632×1228、672×1304，竖屏。重载后逐点预热，各 4.6 秒。经 USB 调试定位到门前、池边和工坊，触屏执行入池、起身、扫盐、保存和回工坊。修复旧版 Chrome 摇杆盖住起身按钮和盐层偏移。保存提示已收入本机相册，回工坊后活动接管为空。[安卓原始数据](phone.json) · [起身](phone-exit.jpg) · [显影](phone-art.jpg) · [保存](phone-saved.jpg)

| 机位 | FPS | 1% Low | 最长帧 ms | DC 峰值 |
| --- | ---: | ---: | ---: | ---: |
| [正门](phone-door.jpg) | 45.12 | 26.08 | 49.24 | 56 |
| [池边](phone-hall.jpg) | 56.17 | 26.10 | 49.26 | 50 |
| [仰漂](phone-float.jpg) | 60.94 | 60.51 | 16.59 | 50 |

[馆内主线](walk.json)、[两翼环游](garden.json)、[山路至海岸支线](branch.json)使用实际角色物理、30 Hz 固定步进、加速跑、关闭绘制测通行。长度和时间仅计移动。首次路线碰到沙发、茶桌和工坊桌后调整绕行点，复测以文件为准。

改动集中在 worlds/world-baishawan/src 下的 spa.ts、resort.ts、pool.ts、activity.ts、terrain.ts、coast.ts、scenery.ts、index.ts，以及 apps/web-client/src 下的 BayControls.tsx、SaltPrint.tsx、bay.css。模型、材质和标牌使用程序生成。

## 补充核验

- 主线往返 14/14，135.32 米，12.97 秒。两翼环游 26/26，224.54 米，21.67 秒。山路接海岸支线 7/7，437.30 米，41.13 秒。路线为施工中分批测量。最终版另从西门连续按键入馆，全流程录屏 51.24 秒，含加载、操作和离馆。
- 正式包 [上车驾驶](prod.jpg) 使用 index-B1qO_kUv.js，定位与性能使用 index-DT-iM14_.js。两轮从主城入湾，仰漂中调用世界切换回主城。四次旧物理世界均已释放，场景子节点归零。白沙湾两轮均为 3244 刚体、3247 碰撞体，几何/纹理计数从 98/98 到 99/108，主城两次均为 284/106。[切换记录](cycles.txt)
- 池厅 137、水庭 132 DC 高于常规目标 130。安卓正门与池边 1% Low 约 26 FPS。微信、持续热机、高速驶入、艇上反打、渲染目标和显存全释放仍未验证。暖光和天窗按美术近似表现，露台无边池为观景位，主厅盐池提供仰漂。

- PC 横屏模拟 844×390，实测登艇开动、靠岸后定位至大堂并步行至工坊，[航迹](landscape-0.jpg)、[足迹](landscape-1.jpg)、[馆藏](landscape-2.jpg)可循环切换，退出后恢复步行。实机竖屏与 PC 完整录像验证足迹扫盐和保存。
