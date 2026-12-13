# HUB-07　从骑楼老街到邕江

2026-12-13 · [拖动对比 11 处日夜实景并观看录像](index.html) · [玩家版](http://127.0.0.1:5307/?skipOnboarding=1) · [开发版](http://127.0.0.1:5317/?skipOnboarding=1)

在 D:/dh/网上广旅/.worktrees/wt-hub-remake 的 feat/hub-remake（90d1a99）接力。负责人同意基于 HUB-06、08 提前开始。原 17 份源码改动与两批资料保留，备份在 %TEMP%/hub07-20261213152233，包括 changes.patch、hub-06 和 hub-08。本轮增量未提交，未合并、推送或发布。主工作区只更新总任务书 HUB-07 行。

## 试玩

从出生点向右沿广场步道到骑楼，在老友粉摊回身向南到街口，沿铜饰铺装往西过两处车行路口，沿江向北转至第一座钓鱼码头。广场西侧沿花廊可进入文化园。驾车沿民族大道看白拱，沿南北环线分别看红色双拱和青色斜拉塔。开发版可在天气面板切至晴天 15 时或 21 时。玩家版时间天气只读。

## 变更

- worlds/world-hub-port/src/city-architecture.ts 新增分区静态几何，负责步道、总部雨棚柱饰、文化园门楼与花丛、老街橱窗、商务楼裙房与冠部、西岸栈道、两岸灯柱和三桥结构。建筑按已有模型尺寸校准。橱窗是陈列，未新增可进入的店铺或交互。
- 同目录 index.ts 接入校准、日夜亮度、指路与店招图集。yongjiang-waterfront.ts 仅在中桥生成原白拱，local-landmarks.ts 移除三座旧拱灯带。保留已有道路、物理与动态交互。栈道沿用地面碰撞，灯柱复用护栏占地，没有逐构件新增碰撞体。未引入外部素材。
- docs/hub-07 保存脚本、构建日志、分区实拍、录像和数据。其余工作树改动沿用前两轮。

## 验证口径

pnpm typecheck 和 pnpm build --outDir .vite/hub07-prod 通过，Vite 仍提示分块超过 900 kB。玩家入口 index-CKNvbL61.js，开发入口 index-y3uHBd_C.js。player.py 检查 44 张对照图解码、两段录像元数据及玩家版加载，玩家版未暴露引擎调试对象。

RTX 4070 Ti，Chromium，1920×1080，Ultra，晴天 15 时，独立开发客户端关闭截图与录像。[逐帧记录](performance.json) 按相邻水平坐标累加 361.37 米，42.20 秒，2525 个帧间隔，59.84 FPS。最慢 1% 取 25 帧平均间隔换算 46.60 FPS，最长 133.3 ms 在起步约 x=142.09，其余间隔最大 16.8 ms。持续 60 FPS 未达标。起点定位至老友粉摊后用键盘走跑，途中无传送。录像另录，未用于计时。

[改前](before/cams.json) 和 [改后](after/cams.json) 同机位单人单帧主场景调用，不计阴影和后处理。六机位从 121 / 93 / 78 / 75 / 119 / 122 变为 123 / 97 / 81 / 74 / 121 / 125。自选步道长视距日间 194、夜间 198，仍需优化。午后北桥、中桥、南桥为 44、71、39。截图用固定相机，动态对象会移动。

[道路](roads.json) 三种载具驶出，三桥双向 6/6，广场中轴、东西步道、园区与两码头通过。[碰撞](collision.json) 窗台、柱脚、摊位和敞篷车撞柱 4/4。[游单](routes.json) 三消、合成、品茶、自驾、接驳车往返古龙山 5/5，返城空间违规 0。道路、交互和碰撞测试包含定位及并行客户端。未测手机真机、多轮切换内存释放、全车型撞击或全城天气。

## 重建与复测

工作树根目录执行，沿用已运行的 HUB-08 服务 3018。服务未运行时按 ../hub-08/README.md 启动。两条 preview 命令各用一个终端并分别设置 VITE_API_TARGET。

~~~powershell
pnpm typecheck
pnpm build --outDir .vite/hub07-prod
pnpm --filter @guanglv/web-client exec vite build --mode weather-dev --outDir .vite/hub07-dev
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/hub07-prod --host 127.0.0.1 --port 5307 --strictPort
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/hub07-dev --host 127.0.0.1 --port 5317 --strictPort
~~~

关闭其他 3018 客户端后逐条执行，输出会替换同名数据与录像。改前基线由原 HUB-08 开发版 5318 采集。

~~~powershell
python -X utf8 docs/hub-07/cams.py after 5317
python -X utf8 docs/hub-07/walk.py
python -X utf8 docs/hub-07/walk.py --film
python -X utf8 docs/hub-07/roads.py
python -X utf8 docs/hub-07/collision.py
python -X utf8 docs/hub-07/routes.py
python -X utf8 docs/hub-07/player.py
~~~
