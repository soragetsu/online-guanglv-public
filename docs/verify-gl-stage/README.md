# 靖西双峡 · 漂流与沿岸重制第一阶段

2026-12-12 · GL-REMAKE-01 · feat/world-gulongshan · 上一版基线 bb16da5

[打开实景画册](index.html)　[从隧道进入](http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1)　[直达码头](http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1&stop=launch)

在当前工作树执行 `pnpm build`，然后在两个终端中分别运行 `pnpm dev:server` 和 `pnpm --filter @guanglv/web-client preview --port 5299 --strictPort --host 127.0.0.1`。

## 先玩两次

到码头按 F 登艇。第一次按 W 划桨，看到分流预告后，在桥前按住 A 向左切。用 A、D 预判水门，让船心从两盏金灯之间通过。穿门增加连击、补充冲刺体力并短暂加速。Shift 冲刺，空格稳船，S 反桨。碰岩会减速并清空连击。V 切换跟拍或坐姿。飞瀑潭可选择再漂一次或上岸。

第二次选择观光，松手走右汊。看到停泊提示按 F，停下来拖动镜头看桥，或在天光湖按 P 拍照。再按 F 或 W 出发。方向键或划桨可以接管观光艇。手机可用屏幕按键。

## 验证记录

测试使用 Chrome 158、RTX 4070 Ti、1920×1080、超高画质。完成 `pnpm typecheck`、`pnpm build` 和 `git diff --check`。Vite 仍报告大分块提示。

| 实测项目 | 结果 |
| --- | --- |
| [全程连续操舵](ride/trip.json) | 67.76 秒，10/11 门，最终连击 9，碰撞 1 次，采样峰值 60 km/h |
| 全程帧间隔 | 平均 110.22 FPS，1% Low 57.04 FPS，最长 32.8 毫秒，完整帧调用峰值 119 |
| [沿岸五机位](shore/shore.json) | 平均 99.51–106.72 FPS，1% Low 最低 53.76 FPS，码头平均值低于 100 的目标 |
| 进入世界至就绪 | 连续航行测试 5.95 秒，沿岸测试 5.50 秒。并行构建时另有 8.97 秒样本 |
| [五条控制器轨迹](physics/physics.json) | 全部合流并抵达终点。松手约 144 秒，左切加划桨约 71 秒，观光约 156 秒，间歇冲刺约 68 秒，停泊后划桨约 89 秒 |
| 沿河公路 | 两侧车道和中线共 201 点向下射线检查及路面查询通过 |
| [触屏模拟](mobile/phoneRaft.png) | 390×844 下方向、划桨、反桨、冲刺、稳船、跟拍和观光切换可用，无横向溢出 |

连续航行由测试脚本给实际控制器输入转向、划桨、冲刺和稳船，使用正常渲染循环，记录完整帧而非仅主相机。已核对[靠岸结算](ride/finish.png)和[上岸步行](ride/walk.png)。固定步长轨迹用于比较路线，不作为帧率数据。移动端为本机浏览器模拟，尚未用微信真机、集显或其他独显复测。天气和手机截图在最后一轮岩壁材质及灯笼位置调整前采集。

复跑命令为 `python scripts/gl_check.py docs/verify-gl-stage/ride ride 3`。将目录尾段和模式均替换成 stage、shore、light、physics、mobile、multi 或 switch 可分项复测。单机性能应串行测量。

## 核心文件

- `worlds/world-gulongshan/src/river-route.ts` 定义 711.56 米中心线、航段、11 道水门和 8 处礁石。首尾留出码头和瀑潭，可玩长度 668.56 米。
- `river-flow.ts`、`rafting-controller.ts` 负责沿程及横向速度、转向惯性、回流、靠泊、穿门、能量、船体姿态和镜头。船在河道范围内运动，水流与浮力是轻量近似，不支持全地图自由行船。
- `canyon-spline.ts`、`expedition.ts`、`riparian.ts` 负责河面、水雾、洞顶、岸林、天光、金灯与夜航。水下折射与反射是着色器近似。音效沿用工程音频系统及桨声、碰撞声，重定了河道和两处溶洞声区。
- `river-camp.ts`、`scenic-roads.ts`、`landscape.ts`、`index.ts` 负责营地、滨河公路、桥、山体和世界挂载。新增资源由代码生成，无外部素材依赖。
- `packages/ui-hud/src/components/RaftingHud.tsx` 负责里程、速度、连击、冲刺和触屏按钮。沿用现有房间、角色、护照和摄影接口。回归脚本为 `scripts/gl_check.py`。

本阶段仅覆盖漂流样段和相连沿岸。新增天光湖及航线属于游戏设计。全域山路、小镇、2.4 公里主航线、挑战回放、通灵重建及双人同艇均属于后续阶段。

## 联机及切换

[本机四个浏览器页面同房](multi/multi.json)时，主窗口同步三艘远艇，一人离艇后剩两艘。主窗口平均 88.61 FPS，1% Low 39.22 FPS，低于 45 的目标。这是共享同一张显卡的并发负载，尚未以四台独立设备复测。

[五轮总部与古龙山往返](switch/switch.json)共十次旧物理世界均已释放。五次回到古龙山时均为 104 个几何体、82 张纹理、474 个刚体和 477 个碰撞体。
