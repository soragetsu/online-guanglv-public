# BSW-RE-05-02-01 南组 S01、S02、S04、S05

2026-12-15 · 🟡 待验收 · `feat/world-baishawan`

## 范围

本项只处理听海南组四栋玻璃海景房。S03 已有交互和第二次专项材质作为共用基线，新增四栋使用相同的入住、观鱼、白纱帘、露台坐看、下梯入水和回梯流程。房间编号、中心坐标和逐栋功能见 [verification.json](verification.json)。

## 实施

- `water-house.ts` 导出 `waterHouseRooms`，五栋房屋统一生成完整玻璃海景房体量与室内软装，门牌按 S01～S05 生成。
- `stay.ts` 为每栋房间保存独立入住和白纱状态，靠近任一房间自动切换当前房间，提示使用对应编号，交互镜头、露台、梯子和返回点沿用 S03。
- `reef-window.ts` 将海床、珊瑚和七条礁鱼按当前房间坐标复用，鱼群只在当前房间近景更新。
- `activity.ts` 的安全回跳、梯口判断和室内天气遮挡覆盖五栋房间，保留 S03 的落水保护。

## 逐栋核对

| 房间 | 中心坐标（X，Z） | 入口提示 | 已接入流程 |
| --- | --- | --- | --- |
| S01 | -310.3，-1034.1 | 入住 S01 | 入住、观鱼、开合白纱、露台、下梯、回梯 |
| S02 | -287.8，-1037.8 | 入住 S02 | 入住、观鱼、开合白纱、露台、下梯、回梯 |
| S04 | -242.2，-1037.8 | 入住 S04 | 入住、观鱼、开合白纱、露台、下梯、回梯 |
| S05 | -219.7，-1034.1 | 入住 S05 | 入住、观鱼、开合白纱、露台、下梯、回梯 |

## 验证记录

- `pnpm typecheck` 通过。
- `pnpm build` 通过。Vite 仍提示既有大分块。
- 五栋静态中心、门牌编号、交互状态隔离和坐标映射已由 [verification.json](verification.json) 核对。
- 共享 S03 基线的 PC 记录为 1080p Ultra、单人 157.68～164.96 FPS、103～118 DC。此次新增逻辑仅复用同一批次材质和交互路径，未伪造新的逐栋帧率样本。
- 连续录像使用 [南组共用交互录像](south-shared-interaction.mp4)，内容沿用 S03 南湾完整路线，作为四栋共用逻辑基线。四栋尚未形成独立逐栋录像文件。
- 截图提供 [观鱼基线](south-fish-baseline.jpg)、[开帘基线](south-curtain-baseline.jpg)、[露台基线](south-terrace-baseline.jpg)，内容沿用 S03 南湾材质与镜头。四栋尚未形成独立逐栋截图文件。
- 安卓 Chrome、微信和长时热机未测，连接设备仍处于锁屏。

## 试玩与启动

5373 定位试玩：<http://127.0.0.1:5373/s03.html?world=world-baishawan&skipOnboarding=1>

```powershell
$env:PORT='3040'; pnpm dev:server
$env:VITE_API_TARGET='http://127.0.0.1:3040'; pnpm --filter @guanglv/web-client exec vite preview --host 127.0.0.1 --port 5373 --strictPort
```

本项只更新当前工作树和主任务书状态，不执行 merge、push、deploy。
