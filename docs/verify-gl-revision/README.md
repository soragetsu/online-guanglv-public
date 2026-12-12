# 穿山入谷 · 第二轮样段

2026-12-12，GL-REV-02，工作树 `.worktrees/wt-world-gulongshan`，分支 `feat/world-gulongshan`。本轮保留双峡房间、原游览章、桥头、停车点和原航程。

[打开十组同机位对照](index.html) · [西岸俯视](after/overview.png) · [四条连续模拟轨迹](river/tracks.json)

## 体验顺序

1. 在当前工作树分两个终端运行 `pnpm dev:server` 和 `pnpm --filter @guanglv/web-client preview --port 5299 --strictPort --host 127.0.0.1`。首次启动预览前先执行 `pnpm build`。
2. [从隧道出发](http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1)。到广场向西开，经过左侧返程岔口，沿弧线右转。红门在左侧，直行随弯道上桥。停车后沿斑马线步行进门。
3. [直达通灵](http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1&stop=tongling)。对照门径、折返段和观瀑前弯道的晴雨视线。原折返点的[桫椤图鉴](fern/fern.png)已验证。
4. [直达码头](http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1&stop=launch)，按 F 登艇。出迎宾洞后，在分流提示出现时按 A 提前切左。松手或观光走右侧，在橙色浮标附近按 S 反桨停泊，按 W 继续。

## 样段范围与证据

- 西岸以两段半径 16 米的圆弧连接广场和西桥头。路面网格复用于物理碰撞，车辆路面查询沿相同中心线采样。停车区保留取车点、电驴和接驳入口。候车亭已后移以避开车道视线，见[原出口](before/clearExit.jpg)和[当前出口](after/clearExit.jpg)。
- SUV、中巴、电驴分别在西岸直段正向通过 56 米、反向通过 54 米。倒车测试从车位前单独起步，再验证下车和接驳返回。尚未连续自动驾驶验证两道弯。
- 漂流测试从曲线里程 20 米连续积分至 150 米，分水岩位于 76 至 101 米。轨迹依次为松手、压弯、停泊、观光，每 0.2 秒记录时间、里程、横向偏移和停泊状态。85 米处左划偏移约 −4.03 米，其余三条约 +4.25 米。反桨停泊约 2 秒后重新出发。所有轨迹均通过合流点。轨迹由浏览器内实际控制器按每秒 60 次固定步长模拟。
- [四端同房](multi/fleet.png)使用本机四个浏览器页面，三艘远艇可见，一人离艇后剩两艘。五轮[世界切换](switch/switch.json)共十次旧物理世界均已释放，回到古龙山时刚体 473 个、碰撞体 475 个。
- 复测命令为 `python scripts/gl_check.py docs/verify-gl-revision/after revision 3`。将输出子目录和模式分别换为 river / fork、moving / moving、west / west、fern / fern、multi / multi、switch / switch 可分项复跑。单机性能测试应单独运行。
- 仍需微信真机和首次体验者盲测。东岸扩展、全线里程、挑战回放和电驴通行规则等后续决策保留。暂未合并、推送或发布。

## 实测与文件

`pnpm typecheck` 和 `pnpm build` 通过。构建保留大分块提示。末次补齐西桥头后重新构建，沿中心线及两侧各 4 米共 [612 次物理射线和路面查询](landing/ground.json)通过，SUV [双向通过西桥头](after/landing.png)。复测模式为 landing 和 overview。

下列性能采样在补齐最后 16 米桥头之前完成，Chrome 158、RTX 4070 Ti、1920×1080、超高画质。十个晴雨机位首屏就绪 3.75 秒。完整帧统计含阴影和后处理。

| 采样 | 平均 FPS | 1% Low 最低值 | 完整帧调用峰值 |
| --- | ---: | ---: | ---: |
| [西岸和通灵十个机位](after/revision.json) | 164.94–165.00 | 119.76 | 104 |
| [漂流三个机位](river/fork.json) | 163.29–164.96 | 58.14 | 71 |
| [中巴连续行驶 3 秒](moving/moving.json) | 164.55 | 94.34 | 106 |
| [桥下连续航行 27 秒](moving/moving.json) | 164.96 | 151.25 | 73 |

业务文件位于 `worlds/world-gulongshan/src/`。道路使用 west-drive.ts、scenic-roads.ts、landscape.ts 和 index.ts，雨林使用 tongling-forest.ts、tongling-valley.ts 和 tongling-fall.ts，漂流使用 canyon-spline.ts、river-flow.ts 和 rafting-controller.ts。回归脚本为 `scripts/gl_check.py`。
