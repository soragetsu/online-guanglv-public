# BSW-RE-03 · 主沙滩和星月沙洲

2026-12-14 · ✅ 已验收 · `.worktrees/wt-world-baishawan` · `feat/world-baishawan` · 基线 12398cb 与 RE-02 全域验收版。开工备份 `D:/dh/备份/BSW-RE-03-20261214-1641.zip`，240 项读取校验通过。

[正式构建入湾](http://127.0.0.1:5354/?world=world-baishawan&skipOnboarding=1) · [连续踏浪录像](waves.mp4) · [03、04、05 概念与同机位实机](compare.jpg) · [蜜月岛](island.jpg) · [海上回望](return.jpg) · [眼高](eyes.jpg) · [主滩高位](air.jpg)

按 F 上车，沿滨海道过桥，经过盐疗和风情街，向北到星月沙洲指路牌。停车后沿横向木桥向海走，沿弧形沙脊抵达斜椰树和双人秋千，原路可回。下表首列可直接进入指定机位，W 前进，鼠标转向。球场、饮品摊、吊床和秋千本轮提供景观及碰撞，度假互动排在 RE-08。

## PC 实测

Edge 159、RTX 4070 Ti、1920×1080、ultra，晴天。每处静止 4.2 秒，逐帧重置统计完整渲染，取最慢 1% 帧平均时长的倒数。截图与录像单独采集。[原始数据](pc.json) · [交叉口修正前](pc-first.json)

| 直达 | 玩家画面 | 净景 | FPS | 1% Low | 最高 DC |
| --- | --- | --- | ---: | ---: | ---: |
| [排球场](http://127.0.0.1:5353/shore.html?world=world-baishawan&skipOnboarding=1&view=court) | [界面](court.jpg) | [净景](court-clean.jpg) | 163.05 | 82.45 | 122 |
| [椰饮小屋](http://127.0.0.1:5353/shore.html?world=world-baishawan&skipOnboarding=1&view=drink) | [界面](drink.jpg) | [净景](drink-clean.jpg) | 157.10 | 60.71 | 108 |
| [静滩吊床](http://127.0.0.1:5353/shore.html?world=world-baishawan&skipOnboarding=1&view=quiet) | [界面](quiet.jpg) | [净景](quiet-clean.jpg) | 164.96 | 156.25 | 123 |
| [沙脊](http://127.0.0.1:5353/shore.html?world=world-baishawan&skipOnboarding=1&view=bar) | [界面](bar.jpg) | [净景](bar-clean.jpg) | 164.95 | 158.73 | 116 |
| [双人秋千](http://127.0.0.1:5353/shore.html?world=world-baishawan&skipOnboarding=1&view=swing) | [界面](swing.jpg) | [净景](swing-clean.jpg) | 164.96 | 159.82 | 97 |
| [落日](http://127.0.0.1:5353/shore.html?world=world-baishawan&skipOnboarding=1&view=dusk) | [界面](dusk.jpg) | [净景](dusk-clean.jpg) | 164.96 | 156.60 | 132 |
| [夜浪](http://127.0.0.1:5353/shore.html?world=world-baishawan&skipOnboarding=1&view=night) | [界面](night.jpg) | [净景](night-clean.jpg) | 161.62 | 72.02 | 114 |
| [涉水](http://127.0.0.1:5353/shore.html?world=world-baishawan&skipOnboarding=1&view=wade) | [界面](wade.jpg) | [净景](wade-clean.jpg) | 160.67 | 82.26 | 137 |

落日 132 DC、涉水 137 DC 超过常规 130 DC 目标。单机位测试未覆盖长时热机。录像 18.17 秒，从沙脊走入浅水并回望，时间切换为调试取景。

## 路线与潮位

- 游戏引擎输入疾跑和转向，以 30 Hz 固定时间步推进物理，关闭绘制，按距目标 1.4 米内计到达。耗时为模拟时间。沿参考岸线向陆侧平移 3 米，Z 550 至 −1050 米，每 4 米一个点，折线 1640.27 米。[实走 401/401，1639.01 米，153.83 秒](sand.json)。
- [首测岸径](coast.json) 在第 331 个点前卡住。沙洲横桥和岸径共用交会平台，修后 [向北](north.json)、[向南](south.json)、[出海](east.json)、[回岸](west.json) 均通过。[岸径全程复测](coastFinal.json) 497/497，2146.52 米，202.63 秒。
- 岛心单程中线 443.25 米。采用局部体验潮，周期 240 秒，振幅 22 厘米。[高潮](high.jpg) · [低潮](low.jpg) · [横穿两侧浅滩 5/5](wading.json)。交叉口调整前两轮 [往返一](tide1.json)、[往返二](tide2.json) 均 201/201。修后指定起始潮相，记录 X 262 米处潮差与坐标。
- [高潮段](rising.json) 201/201，883.03 米，83.07 秒，最大单步 0.375 米。
- [低潮段](falling.json) 201/201，883.03 米，83.07 秒，最大单步 0.375 米。

## 安卓和切换检查

M2101K9C，Android 12，Chrome 78，mobile-60，竖屏，每个静态机位 5.5 秒。复测 60.92～60.93 FPS，1% Low 最低 60.63，41～62 DC，画布 727×1411 至 786×1526。首轮 50.40～60.20 FPS，最低 1% Low 27.06。微信未测。[首轮](phone-first.json) · [复测](phone.json) · [秋千](phone-swing.jpg) · [沙洲](phone-bar.jpg) · [球场](phone-court.jpg)

[主城往返检查与构建核对](cycles.txt) · [正式构建驾车](prod.jpg)。两轮主城往返中，旧场景子节点归零，旧物理世界已释放。白沙湾两次均为 3030 刚体、3033 碰撞体。渲染几何体计数 83 → 84，纹理 87 → 86，未验证全部显存释放。pnpm typecheck 和 pnpm build 通过。天气调试包用于直接取景，正式包从公路出发。对照图、沿沙滩和横穿浅水数据来自栈道交叉口修正前，修后复测岸径、沙洲、PC 和安卓。

## 文件和预览

`worlds/world-baishawan/src/` 下 beach.ts 和 beach-life.ts 负责分区、植被与设施，terrain.ts、surf.ts 和 sea.ts 负责沙脊、湿沙与潮位，activity.ts、tracks.ts 同步返岸和脚印，coast.ts 处理交叉口。

在功能树中分别开终端运行。已启动的服务可直接使用。后两条引用本机临时构建快照。

```powershell
$env:PORT='3040'
pnpm dev:server
```

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3040'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/re03qa5353" --host 127.0.0.1 --port 5353 --strictPort
```

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3040'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/re03prod5354" --host 127.0.0.1 --port 5354 --strictPort
```
