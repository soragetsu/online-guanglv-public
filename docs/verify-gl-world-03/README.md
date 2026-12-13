# 古龙山第三阶段 · 本地可玩版

2026-12-12，工作树 wt-world-gulongshan，分支 feat/world-gulongshan。独立构建目录 apps/web-client/dist-gl03，沿用本机 3001 房间服务。5299 及公网试玩仍为原版本。

[起漂码头](http://127.0.0.1:5303/?world=world-gulongshan&skipOnboarding=1&stop=launch) · [旧短线](http://127.0.0.1:5303/?world=world-gulongshan&skipOnboarding=1&stop=launch&route=short) · [原方案与路线图](../gl-world-03/README.md)

## 操作与同游

- 码头按 F 登艇，默认 2.4 公里。起步前 125 米内按 2 可切换短线，按 1 回长线。A / D 掌舵，W 划，S 反桨，空格稳船，Shift 冲刺。T 切换观光，V 切视角。
- 天坑、大湖、一线天的停泊区按 F 停泊，再按 F 继续。终点靠稳后重新按 F 上岸，按住旧输入不会自动离艇。手机保留「上岸」大按钮。停泊区不会将人放到没有步道的岸边。
- 同一房间各自登艇，附近有艇时显示数量、最近一艇的方位和距离。按住 Q 或长按同游提示回望。两艇靠近重合时只错开显示。兼容缺少 raft 字段的旧状态，依据水面位置、坐姿等推断，桨动为估算。双人同艇、网络排行和可播放录像尚未交付。
- 13 段共 20 门，水门 500 分、技巧 300 分、分段时间 200 分，每次碰撞扣 10 分。观光与手动分开记录。伏流双廊沿同一里程轴划出两条水路，中央岩脊分隔，并非两套独立曲线。

## 实景索引

下列截图通过定位采集，不计入连续实跑的性能数据。

[桥下回望](final-multi/rear.jpg) · [天坑](final-views/898.jpg) · [地下湖双拱](final-views/1064.jpg) · [双艇并行](final-multi/parallel.jpg) · [同伴停泊](final-multi/lake.jpg) · [瀑厅](final-views/1300.jpg) · [双廊](final-views/1760.jpg) · [竖屏](final-touch/phone.jpg) · [触屏上岸](final-touch/arrive.jpg)

## 验证范围

- 两个独立 Chrome 会话同房，双方均检测到对方的船壳和桨。验证后方提示、回望、并行、停泊和离艇移除。模拟旧包缺字段时水上补艇、陆地坐姿无艇，见 [兼容结果](final-multi/legacy.json)。未连接线上服务。
- 390 × 844 模拟触控完成划桨、换线、停泊再出发和点击上岸。未做微信真机测试。
- [固定步进模拟](physics.jsonl) 覆盖长短两线各六条轨迹。左右分流各过 20 门，各碰撞 3 次，观光 535.1 秒零碰撞。短线可过 11 门。该数据只验证运动与计分。
- [连续性](final-continuity/motion.json) 在 17 处边界以 60、120、144、165 Hz 模拟控制器更新，行进中重复位置为零。该测试不代表设备实测帧率。
- 较早构建的 [短线连续实跑](short/trip.json) 67.19 秒，10/11 门，零碰撞，平均 91.02 FPS，1% Low 55.72 FPS，完整帧最多 119 次绘制。first、long、short、views、multi、touch 均为迭代中记录。

## 复测命令

在本工作树执行。预览使用独立终端，采样目录另起名称以保存原记录。

~~~powershell
pnpm typecheck
pnpm --filter @guanglv/web-client build --outDir dist-gl03
pnpm --filter @guanglv/web-client preview --outDir dist-gl03 --port 5303 --strictPort --host 127.0.0.1
~~~

~~~powershell
$env:GL_PORT='5303'
$env:PYTHONUTF8=1
python scripts/gl_north.py docs/verify-gl-world-03/retest run
python scripts/gl_north_report.py docs/verify-gl-world-03/retest
python scripts/gl_north.py docs/verify-gl-world-03/retest-two multi
python scripts/gl_check.py docs/verify-gl-world-03/retest-four multi 3
python scripts/gl_check.py docs/verify-gl-world-03/retest-switch switch 3
& apps/game-server/node_modules/.bin/tsx.cmd scripts/gl_north_sim.ts
git diff --check
~~~

## 晴天长线实跑

Chrome 158，RTX 4070 Ti，1920 × 1080，DPR 1，Ultra。脚本注入操舵、划桨、冲刺与稳船输入。登艇后连续跑到终点，中途无跳转、无截图。终点另验 F 下船，落点约 (95, -14.05, -159)。[实跑数据](final-run/trip.json) · [逐帧](final-run/frames.json) · [结算](final-run/finish.jpg) · [上岸](final-run/shore.jpg)

|时长|通过|碰撞|得分|平均 FPS|1% Low|P99|最慢帧|完整帧绘制峰值|
|---|---|---|---|---|---|---|---|---|
|247.12 秒|20/20|0|940/1000|91.13|57.60|16.7 ms|32.5 ms|120|

1% Low 按最慢 1% 帧的平均间隔取倒数。主画面、阴影、其他各自峰值 76、20、25，末次读数峰值 1，各项峰值不一定同时出现。主画面超过原分项预算 4 次。按未舍入间隔统计，超过 16.7 / 33.3 / 50 ms 分别为 218 / 0 / 0 帧。时间戳存在浮点边界，显示到 0.1 ms 时部分超限帧恰好显示为 16.7 ms。最慢三帧约在 951、2237、1609 米，分别 32.5、30.9、30.0 ms。里程根据每 100 ms 轨迹插值估算。见 [长帧表](final-run/slow.csv) 和 [局部统计](final-run/sections.csv)。

[总部与古龙山往返五轮](final-switch/switch.json) 共十次旧物理世界均已释放。每次返回古龙山有 108 个几何、93 个纹理、1477 个刚体、1485 个碰撞体，抽查的三类监听器为 1 / 0 / 0。总部纹理从 126 降至 125 后持平。该轮首入古龙山约 8.14 秒，超过 6 秒目标。显存、音源和所有监听器是否完全释放尚未验证。

## 同期对照与多人

两版使用同一份第二阶段 668 米操舵脚本，先旧后新顺序运行。两次均为 10/11 门、零碰撞、成功上岸，均无浏览器错误。

|本地端口|进入耗时|平均 FPS|1% Low|最慢帧|绘制峰值|
|---|---|---|---|---|---|
|[5299 旧版](matched/5299/trip.json)|6.59 秒|90.54|53.76|48.8 ms|116|
|[5303 新版](matched/5303/trip.json)|8.92 秒|91.05|58.04|29.9 ms|116|

单轮配对不能证明有性能提升。旧版同期帧率也明显低于历史的 164.9 FPS，旧版启动前系统 GPU 已有 78% 使用率。无法从一次对照分离其他程序、显示调度和版本改动的影响。未中止或调整其他应用。

[四客户端同房](final-four/multi.json) 使用一台电脑，主端 1080p Ultra，三个同伴端降到 640 × 360 且限帧。主端收到三艘远端艇与桨，一人离开后变为两艘。3 秒抽样平均 99.50 FPS、1% Low 49.34 FPS。这里只核对状态与离艇，远处船可能超出 115 米显示范围。近距离实际同框见双端截图。

## 雨夜与加载优化

[21 点暴雨全线](final-wet/trip.json) · [逐帧](final-wet/frames.json) · [长帧定位](final-wet/slow.csv) · [分段](final-wet/sections.csv) · [终点](final-wet/finish.jpg)

连续 247.09 秒，20/20 门，零碰撞，940 分，F 下船通过。平均 94.01 FPS，1% Low 51.27 FPS，P99 16.8 ms，最长 99.7 ms，绘制峰值 117。超过 16.7 / 33.3 / 50 ms 分别有 285 / 9 / 4 帧。约 117 米一帧 99.7 ms，1989–1991 米三帧 62–66.1 ms。超 33.3 ms 的其余位置在 117、399、957、1966、1988 米。无法仅凭绘制次数推断卡顿原因。

以上长短线、同房、切换为 index-DdDbOJnI.js 构建。随后只调整地形初始化，按行筛去不影响高度的峰与岸线，生成数据的 SHA-256 一致，三轮 Node 测量中位耗时由 959.92 降至 276.99 ms。[原始](relief-before.jsonl) · [优化后](relief-after.jsonl)。该数字只代表地形函数。新预览构建 index-BSgzYU9c.js 通过 pnpm typecheck 和客户端独立构建。主包约 4.24 MB，构建仍提示分块超过 900 kB。

~~~powershell
python scripts/gl_north_compare.py docs/verify-gl-world-03/retest-matched
python scripts/gl_north.py docs/verify-gl-world-03/retest-wet wet
python scripts/gl_north.py docs/verify-gl-world-03/retest-spots spots
python scripts/gl_north_roads.py docs/verify-gl-world-03/retest-roads
& apps/game-server/node_modules/.bin/tsx.cmd scripts/gl_north_relief.ts
~~~

## 局部复查与边界

[里程相册](index.html) 共 39 张，首屏为双艇并行。已在本地浏览器逐张解码验证。另有雨夜 [分汊](rain-repeat/rain117.jpg)、[听雨洞外](rain-repeat/rain399.jpg)、[天坑](rain-repeat/rain957.jpg)、[一线天](rain-repeat/rain1990.jpg)。

- [新版两轮启动](loading.log) 从常规世界入口进入，测到 7.59 秒、6.42 秒。与此前码头启动的入口不同。记录可见着色器编译和纹理上传开销，未达到 6 秒门槛。
- [暴雨重点区各两轮](rain-repeat/spots.json) 重新定位后按 W，通过各中心前后 25 米。117 米窗口最长 16.8 / 100.4 ms，399 米 16.9 / 17.1 ms，957 米 24.4 / 17.2 ms，1990 米 17.0 / 16.6 ms。第二轮首处分汊窗口出现 17 帧超过 33.3 ms，不能据此认定是同一精确位置触发。
- [额外诊断](rain-profile/profile.json) 跟踪 90–151 米世界更新、操控更新、渲染提交与浏览器长任务。和车辆回归并发，第二轮跨帧最长 641.8 ms，前一帧测得世界更新 0.7 ms、渲染提交 3.8 ms，另有单次提交 114.7 ms。提交时间并不等于 GPU 耗时。该组仅供诊断，不和独立全程平均值混用。
- 后续仍需同配置无竞争条件下的多轮实跑、分离 GPU 耗时、首屏优化、微信真机与独立多设备同房、连续实录、徒步接驳与取车、真人可用性、完整资源释放验证。照片回忆页、双座输入合成与可播放回放尚未完成。现有美术由代码生成，未引入新外部素材。

## 复查结论

- [停止车辆回归后单独诊断](rain-solo/profile.json) 启动前 GPU 使用率 97%。相同 90–151 米雨夜段，三轮平均 65.3 / 114.5 / 103.9 FPS，最长间隔 161.8 / 29.2 / 18.0 ms，超过 33.3 ms 分别 39 / 0 / 0 帧。三轮无浏览器长任务记录。第一轮世界更新峰值 3.3 ms，渲染提交峰值 5.3 ms，最长间隔出现在约 99 米。尚不能排除 GPU 或调度等待，无法证明已恢复历史流畅度。复测命令为 python scripts/gl_north.py docs/verify-gl-world-03/retest-profile profile。
- 最新构建五车型长短环双向固定步物理回归 20/20，各次均无页面错误。[大巴](final-roads/bus/physics.json) · [SUV](final-roads/suv/physics.json) · [敞篷车](final-roads/convertible/physics.json) · [出租车](final-roads/taxi/physics.json) · [电动滑板车](final-roads/escooter/physics.json)。[道路检查](final-roads/bus/audit.json) 每轮 11,915 个点，路面类型与高度均通过。非实际自驾帧率测试。
- 最新构建没有重复晴雨全线，以上两次完整实跑均在地形初始化优化前。2026-12-12 负责人确认第三阶段通过，以上实测缺口保留跟踪。见[下一窗口交接](../gl-world-03/next-window.md)。未合并、推送、发布，未触碰公网服务。
