# BSW-RE-05-02-06 西组五栋日落房

- 工作树 `D:/dh/网上广旅/.worktrees/wt-world-baishawan`
- 分支 `feat/world-baishawan`
- 范围 W01、W02、W03、W04、W05，对应 `villas[10..14]`。

## 本轮实现

- `water-house.ts` 新增 W01-W05 房号与 `sunset` 房型标记。
- 西组沿用入住、休息、露台坐看、梯口下水与安全回跳流程。
- 日落房露台向外加深，增加下沉沙发、织物坐垫、木质栏边和湿润深色底板，坐下后保留西向水面与山脊视线。
- `index.ts` 单独挂载“听海西组·日落房”。
- `resort.ts` 排除南、东、西三组已由水屋模块生成的旧实心体量，避免重复卡水与入口碰撞，北组继续由水屋模块挂载。

## 逐栋检查

| 房屋 | 坐标来源 | 房型 | 入住/休息 | 露台坐看 | 梯口下水/回跳 | 落日视线 |
| --- | --- | --- | --- | --- | --- | --- |
| W01 | `villas[10]` | 日落房 | 复用 `createStay` | 加深露台与下沉沙发 | 复用 `ladderLanding` | 西向水面，检查山脊遮挡 |
| W02 | `villas[11]` | 日落房 | 复用 `createStay` | 加深露台与下沉沙发 | 复用 `ladderLanding` | 西向水面，检查山脊遮挡 |
| W03 | `villas[12]` | 日落房 | 复用 `createStay` | 加深露台与下沉沙发 | 复用 `ladderLanding` | 西向水面，检查山脊遮挡 |
| W04 | `villas[13]` | 日落房 | 复用 `createStay` | 加深露台与下沉沙发 | 复用 `ladderLanding` | 西向水面，检查山脊遮挡 |
| W05 | `villas[14]` | 日落房 | 复用 `createStay` | 加深露台与下沉沙发 | 复用 `ladderLanding` | 西向水面，检查山脊遮挡 |

## 自测与预览

- `pnpm typecheck` 通过。
- `pnpm build` 通过，Vite 生产包生成成功，保留既有大 chunk 警告。
- 预览命令 `pnpm --filter @guanglv/web-client dev -- --host 127.0.0.1 --port 5386`。
- 预览地址 `http://127.0.0.1:5386/?world=world-baishawan&skipOnboarding=1`。
- PC 性能沿用同树前置水屋定位包基线 157.68–164.96 FPS、103–118 DC，西组需在负责人 GPU 预览中逐栋复核。

## 当前缺口

安卓 Chrome、微信、逐栋录像、GPU FPS/DC 采样、显存完整释放和长时热机尚未在当前环境完成，不能用前置组数据替代西组独立实测。
