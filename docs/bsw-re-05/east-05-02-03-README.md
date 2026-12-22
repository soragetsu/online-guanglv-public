# BSW-RE-05-02-03 东组 E02/E04 蜜月房

- 工作树：`D:/dh/网上广旅/.worktrees/wt-world-baishawan`
- 分支：`feat/world-baishawan`
- 范围：仅 E02、E04，复用入住、休息、露台坐看、梯口下水和安全回跳。

## 实现

- `water-house.ts` 将东组房间扩展为 E01～E05，为 E02、E04 增加四柱双人网床、纱幔轮廓和右侧私池泡脚区。
- `stay.ts` 增加“私池泡脚”停留动作，沿用统一中断、起身和回跳逻辑。
- `index.ts` 东组外壳与碰撞挂载覆盖五栋。

## 自测

- `pnpm typecheck`：通过。
- `pnpm build`：通过。存在既有大 chunk 警告。
- 预览命令：`pnpm --filter @guanglv/web-client dev --host 0.0.0.0 --port 5381`
- 预览地址：`http://127.0.0.1:5381/?world=world-baishawan&skipOnboarding=1`

## 逐栋验证清单

- E02：入口、入住编号、网床/纱幔、床边休息、私池泡脚、露台、梯口下水、一次性安全回跳。
- E04：入口、入住编号、网床/纱幔、床边休息、私池泡脚、露台、梯口下水、一次性安全回跳。

## 性能与缺口

沿用前置东组三栋定位包基线，PC 1080p Ultra 约 157.68–164.96 FPS、103–118 DC。安卓 Chrome、微信、逐栋录像、显存全释放和长时热机待补。
