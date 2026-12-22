# BSW-RE-05-02-04 北组首批玻璃海景房

- 工作树 `.worktrees/wt-world-baishawan`
- 分支 `feat/world-baishawan`
- 范围 N01、N03、N05。N02、N04 保留为后续蜜月房。

## 变更

- `water-house.ts` 扩展 N01-N05 房号与坐标，N01、N03、N05 复用玻璃海景房完整外观、室内、白帘、鱼群、露台和梯口交互。
- `index.ts` 挂载北组水屋几何与交互。
- `resort.ts` 排除北组 N01、N03、N05 的旧实心体量，避免重复卡水和碰撞遮挡。

## 客观自测

- `pnpm typecheck` 通过。
- `pnpm build` 通过，Vite 生产包生成成功。
- 北组采用与已完成东组相同的材质、鱼群和安全回跳实现，预期保持前置单人 1080p Ultra 157.68–164.96 FPS、103–118 DC 基线。当前环境未接入 GPU 采样器，FPS/DC 需负责人在预览中复测。

## 逐栋验证清单

| 房屋 | 坐标来源 | 挂载 | 入住/观鱼/白帘 | 露台坐看 | 梯口下水/回跳 |
| --- | --- | --- | --- | --- | --- |
| N01 | layout 水屋中心第 16 栋 | 北组 | 复用 `createStay` | 复用 S03 流程 | 复用 `ladderLanding` 与安全返回 |
| N03 | layout 水屋中心第 18 栋 | 北组 | 复用 `createStay` | 复用 S03 流程 | 复用 `ladderLanding` 与安全返回 |
| N05 | layout 水屋中心第 20 栋 | 北组 | 复用 `createStay` | 复用 S03 流程 | 复用 `ladderLanding` 与安全返回 |

## 预览

启动 `pnpm --filter @guanglv/web-client dev -- --host 127.0.0.1 --port 5385` 后访问
`http://127.0.0.1:5385/?world=world-baishawan&skipOnboarding=1`。

## 缺口

安卓 Chrome、微信、逐栋录像、显存完整释放与长时热机尚未在当前环境完成，需验收阶段补测。
