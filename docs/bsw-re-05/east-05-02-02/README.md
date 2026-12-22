# BSW-RE-05-02-02 东组首组三栋水屋

## 范围

本单仅覆盖东组首组玻璃海景房 E01、E03、E05，对应总图水屋中心索引 5、7、9。E02、E04 留给后续蜜月房单。

## 变更

- `water-house.ts` 将 E01、E03、E05 纳入房间注册，复用入住、观鱼、白帘、露台坐看、沿梯下水与回梯恢复。
- 东组首组三栋复用南组燕尾脊、木栈台、陶瓦、门灯、低开销鱼群与海床材质批次。
- `resort.ts` 跳过 E01、E03、E05 的旧实心水屋体量，避免阻塞独立室内与梯口。
- `index.ts` 挂载东组三栋并共享南组木纹纹理，避免重复纹理资源。

## 自测

- `pnpm typecheck` 通过。
- `pnpm build` 通过，Vite 产物生成于 `apps/web-client/dist`。
- 交互路径沿用 `createStay`，房号提示使用 E01/E03/E05，统一安全回跳与天气遮挡逻辑。

## 预览

工作树 `D:/dh/网上广旅/.worktrees/wt-world-baishawan`，分支 `feat/world-baishawan`。可在该树运行 `pnpm --filter @guanglv/web-client dev -- --host 127.0.0.1 --port 5380`，入口 `http://127.0.0.1:5380/?world=world-baishawan&skipOnboarding=1`。

## 当前缺口

未连接安卓 Chrome、微信，未完成逐栋录像、真机热机与显存全释放采样。FPS/DC 需在负责人本地预览机位复核后补入验收记录。
