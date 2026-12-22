# S03 水屋垂直样板实施回执

日期：2026-12-16（UTC+8）  
工作树：`D:/dh/网上广旅/.worktrees/wt-world-baishawan`  
分支：`feat/world-baishawan`

## 本轮范围

- 将水屋中心重新收拢到与泻湖、环桥一致的白沙湾度假核心坐标。
- 为房屋增加统一的 `yaw`、局部坐标到世界坐标转换和反向转换。
- 修正房屋入口、室内家具、露台和梯口碰撞的朝向。
- 取消门洞常驻阻挡，保留门扇视觉动画。
- 将房间识别从世界轴对齐矩形改为房屋局部坐标判断，并保留节点 ID。
- 修正下水梯、观景座、私池、床位和观鱼镜头的朝向与坐标。
- 修正落水梯口、安全点和室内天气遮挡判断的房屋朝向问题。

## 代码范围

- `worlds/world-baishawan/src/layout.ts`
- `worlds/world-baishawan/src/coast.ts`
- `worlds/world-baishawan/src/water-house.ts`
- `worlds/world-baishawan/src/stay.ts`
- `worlds/world-baishawan/src/activity.ts`
- `worlds/world-baishawan/src/reef-window.ts`

## 客观自测

- `pnpm typecheck`：通过，全部工作区完成。
- `pnpm --filter @guanglv/web-client build`：通过，243 个模块转换完成。
- `git diff --check`：通过。
- 构建仍有既有大分块提示，最大生产块约 4.34 MB，尚未作为本轮优化目标处理。

## 尚待负责人验收

- S03 从主环到门口的前台实走录像。
- 键盘和触屏各完成一次入住、床、观鱼、白帘、露台、下水、回梯和离开。
- 其余 19 栋逐栋路线和性能证据。
- 安卓 Chrome、微信、显存释放和长时热机。
- 灯塔路线及酒店、盐疗、主沙滩的空间重排尚未进入实现。

本回执只代表 S03 垂直样板的坐标和交互基础修复，不代表白沙湾全域重构完成。未合并 `main`，未推送，未部署。

## BSW-RE-12 本轮闭环开发记录

- 认领时间：2026-12-16（UTC+8）
- 工作树：`D:/dh/网上广旅/.worktrees/wt-world-baishawan`
- 分支：`feat/world-baishawan`
- 范围：仅 S03，不复制到其他房屋。
- 本轮实现：S03 下水梯增加 9 级可见踏步的逐级 Rapier 静态碰撞，以及双侧扶手碰撞。梯面净宽 0.76 米，入口门洞保留完整可走开口。
- 已完成工程自测：
  - `pnpm typecheck`：通过。
  - `pnpm build`：通过，243 个模块转换完成。
  - `git diff --check`：通过。
- 预览：`http://127.0.0.1:5380/?world=world-baishawan&skipOnboarding=1`
- 本轮待补体验证：主环到 S03 的无传送实走录像，键盘和触屏完整动作闭环，摄影中断恢复，安卓 Chrome、微信、长时热机、显存释放和控制台 error/warn 记录。

本记录仅代表开发分支自测，任务状态保持 `🟡 待验收` 前的开发阶段，未合并 `main`、未推送、未部署。
