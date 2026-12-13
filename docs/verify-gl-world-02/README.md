# 靖西双峡 · 全域重制实机记录

GL-WORLD-02　｜　2026-12-12　｜　.worktrees/wt-world-gulongshan　｜　feat/world-gulongshan

[浏览实机画册](index.html)　[正向驾驶视频](drive.mp4)　[反向驾驶视频](reverse.mp4)　[漫步小镇](http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1)　[直达漂流](http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1&stop=launch)　[通灵入口](http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1&stop=tongling)

## 建议先走这条线

从镇口向右，沿米粉店、酸嘢铺前的檐街走到东侧停车区。靠近 SUV 或中巴按 F。沿广场南边绕到游客中心背面，从西侧岔口选择通灵低路或上桥主线。出桥后可以右转回镇，从河湾岔口去码头，也可继续向北开到观瀑台，沿东岭穿山，经过茶亭和山腰回头弯，回到镇东。西南口为回港方向。建议在停车院低速掉头。

从镇东沿河低路开到底，下车沿木桥走向桥下。想看双汊和艇，去桥面的外挑台。想看通灵红门前的浅溪，沿西侧低路到竹林中的长椅。两条水系及两枚旅游章保留独立入口。地形、路网、街道为压缩的游戏空间，不能作为实际旅游导航。

[实走记录](walk/walk.json)覆盖镇口、檐街、[桥下台](walk/underbridge.jpg)、[码头](walk/dock.jpg)、F 登艇、指令上岸、接驳回停车场及 F 上车。回港另从返程门前定位 SUV，按 W 升速驶入切换区，成功抵达[总部](walk/hub.jpg)。

## 场景变化

| 区域 | 改前 | 当前 |
|---|---|---|
| 直接进入 | [车位之间](../gl-world-02/entry.jpg) | [镇口门楼](town/street.jpg) |
| 镇东 | [广场](../gl-world-02/square.jpg) | [白天檐街](town/town0.jpg) · [夜间店面](dusk/town2.jpg) |
| 通灵路 | [直线行道树](../gl-world-02/bus.jpg) | [竹溪](town/town6.jpg) |
| 上桥 | [西侧折坡](../gl-world-02/ramp.jpg) | [连续引桥](views/v2.jpg) |
| 东侧路网 | [直行观瀑路](../gl-world-02/east.jpg) | [穿山短隧](views/v6.jpg) · [盘山弯](views/v8.jpg) |
| 低岸 | [原东桥头](../gl-world-02/rim.jpg) | [近桥步道](town/town5.jpg) · [半山茶亭](town/town4.jpg) |

## 车辆与几何验证

五段新路在道路中心及左右各 3 米抽检，沿程间距约 1.4 米。按当前路面高程上方 1 米发射地面射线，容差 2.1 厘米，并检查 querySurface。共 [3,582 个样本](pass-bus/audit.json)，异常 0。再按约 0.7 米间距、中心线和左右 1.65、3 米五条线加密至 [11,915 点](audit/audit.json)，容差收紧至 2 厘米，全部通过，最大偏差 1.58 厘米出现在东岭。未把其他停车场、路肩和所有旧路统计进该数字。

| 路段 | 水平弧长 | 最大纵坡 |
|---|---:|---:|
| 西引桥 | 152.52 米 | 5.31% |
| 东引桥 | 158.00 米 | 6.82% |
| 河湾联络路 | 237.13 米 | 平 |
| 东岭 | 1,074.77 米 | 7.83% |
| 东桥回镇弯 | 39.91 米 | 平 |

两侧原引桥坡度约 17.67%。东桥在第一轮完成后又加入低位回镇弯，为了接入平路，东侧竖曲线向桥面方向调整，最大坡度从中间版 5.96% 变为 6.82%。路线有共线段，表中长度不直接相加作为单次行程。

[中巴](pass-bus/physics.json)、[SUV](pass-suv/physics.json)、[敞篷车](pass-convertible/physics.json)、[出租车](fleet-taxi/physics.json)、[电驴](fleet-escooter/physics.json) 分别跑长环正反向、短环正反向，共 20 组通过。使用项目车辆和物理世界，每步 1/60 秒，分别在起点定位，沿途由测试控制器输入方向、油门与刹车。连续 240 步无里程进展判为失败。敞篷车、出租车用现有车型临时加入本地测试，未写入正式停车场。固定步长测试不计入帧率。

通过条件是到达路线末端，无卡死和页面错误。轨迹跟踪未限制车辆必须在车道中心，短环中巴最大参考点偏离 8.64 米，因此这项结果不能证明每种驾驶方式均无剐蹭、越线或离地。视频和实机另行检查。

## 性能口径

Chrome 158、RTX 4070 Ti、1920×1080、Ultra。复用 scripts/gl_check.py 的完整帧计数，覆盖主视图、阴影、后处理等通道。平均帧率按总帧数除以时间，1% Low 取最慢 1% 帧间隔均值的倒数。长帧按 16.7、33.3、50 毫秒三个阈值计数。连续行车视频为 1280×720 录制副本，视频编码时的帧率单独存储，不用来评估单机性能。

| 中巴行车 | 实际轨迹 m | 秒 | 平均 FPS | 1% Low | P99 ms | 最长 ms | 超过 16.7 / 33.3 / 50 ms | 峰值调用 |
|---|---:|---:|---:|---:|---:|---:|---|---:|
| [正向](drive.json) | 1,686.26 | 185.10 | 164.76 | 103.52 | 8.8 | 59.2 | 7 / 2 / 1 | 112 |
| [反向](reverse.json) | 1,684.14 | 185.01 | 164.78 | 104.15 | 8.8 | 44.7 | 7 / 1 / 0 | 109 |
| [雨夜](wet.json) | 1,689.08 | 185.14 | 164.90 | 109.82 | 8.7 | 23.8 | 4 / 0 / 0 | 116 |

正向最慢帧出现在 145.07 秒回镇下坡 (126,112)，第二处 44.6 ms 在 160.07 秒停车院附近 (28,59)。反向最慢帧在起步 12.57 秒的 (-27,81)。[早期复跑](loop3.json)的东岭 (326,80) 两次超过 43 ms 在后三次没有原位重现。正向和雨夜都在西侧起步约 3.5 秒及东岭约 95 秒各有一次 17–29 ms 波动。单靠这些数据无法区分渲染、物理或系统调度，不能承诺零长帧。[正向视频录制期间](video.json)平均 160.60、1% Low 73.13，最长 91.9 ms。

[12 个机位各 30 秒](profile/profile.json)，平均 164.91–164.97 FPS，1% Low 122.71–129.80，最长 18.2 ms，峰值 116 次。镇口为 88 次，原车位为 108 次，桥上为 89 次。以上行车、机位和四端测试完成后，给后街补了窗格和檐口，沿用已有合批与图集，未改变碰撞。最终[停车院](facade/parking.jpg)和[檐街](facade/market.jpg)各补测 30 秒，1% Low 为 129.29、128.27，调用峰值仍为 108、116 次。[反向录屏](backfilm.json)平均 162.11、1% Low 76.35，最长 47.6 ms。两段视频均为无声实录。

| 漂流全程 | 平均 FPS | 1% Low | 最长 ms | 峰值调用 |
|---|---:|---:|---:|---:|
| 上一阶段交接 | 164.87 | 133.48 | 21.4 | 117 |
| [第一轮](ride/trip.json) | 164.76 | 128.67 | 42.5 | 116 |
| [第二轮](raftsecond/trip.json) | 164.45 | 109.93 | 36.6 | 117 |
| [第三轮](rideprobe/trip.json) | 164.95 | 145.89 | 8.7 | 116 |

三轮复用原始 ride 测试，从第 11 米按测试指令启航，约 67.08 秒抵达终点，每轮通过 10/11 门，零碰撞。第二轮低帧相对交接下降 17.6%，超过调查线。第三轮用原脚本串行重跑，[逐帧数据](rideprobe/frames.json)显示 P99 为 6.7 ms、超过 16.7 ms 为零。三轮低帧中位数 128.67，相对交接下降 3.6%。前两轮没有逐帧坐标，无法锁定波动根因。

[正反向、雨夜和录屏逐帧原始数据](frames.zip)内每个文件依次为统计、轨迹和渲染记录。渲染记录每行依次是浏览器时间戳（毫秒）、完整帧调用、主相机调用、阴影调用、其余调用及渲染器末次读数。单独的行车摘要文件中 longFrames 依次是相对秒数、毫秒帧时、调用数及最近的采样坐标 X、Y、Z。机位为驻足观景，行车为真实物理模拟下的自动驾驶。

## 回归及边界

- 最终构建、类型检查、差异检查通过。Vite 提示存在大于 900 kB 的分块。通灵入口用拍照模式拍摄桫椤，触发发现事件。

- [同机四端](multisolo/multi.json)见到三艘远端艇及桨，一人离艇后变为两艘。主端 3 秒短测 160.95 / 62.99 FPS、峰值 103 次，另三端为低画质小窗口。首次与其他测试并跑时超时，独立复测成功。

- [模拟 60、120、144 Hz](continuity/continuity.json) 的七处交界均通过，持续前进时船位重复帧为零。[五种操舵轨迹](physics/physics.json)均抵达终点。原有船体与跟拍插值修复、漂流检查脚本保留。
- [降雨洞外](rain/open.jpg)和[洞内](rain/covered.jpg)检查，遮雨切换正常。[390×844 触屏模拟](mobile/phoneRaft.jpg)操作通过，无横向溢出。未使用微信真机。
- [总部往返五轮](switch/switch.json)共十次旧物理世界均为 disposed。返回古龙山时几何体 108、纹理 82、刚体 1,477、碰撞体 1,485，五次相同。登记的喇叭、画质和环境监听数量稳定。这些数据不覆盖独立驱动显存、浏览器全部音源和长期运行堆快照。
- 尚缺两章重复发放检查、逐车型专项急刹和坡起检查、外部玩家盲测、微信真机、四台独立设备、实地路线审定。部分小店为可逛外廊与摊面，尚无室内经营和交易。竹溪为小型景观水面。天气沿用现有引擎，局部檐下避雨和个别陡坡植被仍可精修。保留现有通灵步道及水路，2.4 公里漂流、挑战回放、双人同艇、通灵和瀑布深度重建属于后续工作。
- 新增景观和贴图均为程序生成，复用项目已有材质、车辆及音频。未新增运行依赖，未改公共包、主干业务代码及线上环境。

## 修改文件

| 位置 | 用途 |
|---|---|
| worlds/world-gulongshan/src/ridge-road.ts | 道路中心线、纵断面、桥隧、护栏、碰撞、空间查询 |
| 同目录 landscape.ts、karst.ts | 台地、路床、峰林外轮廓、岩层雾效、按空间分组的风动植被、索引合批 |
| habitat.ts、riverside-town.ts | 竹溪、植被、飞鸟蝴蝶、檐街建筑、招牌图集、夜景、茶亭 |
| scenic-roads.ts、west-drive.ts、river-camp.ts | 旧道路接入、低位支路、桥下步道、服务设施、标识、坐席 |
| index.ts、expedition.ts、canyon-spline.ts | 世界挂载和释放、出生点、音区、路面判定、路边岩石避让、河谷可见性 |
| scripts/gl_drive.py | 路面抽检、连续驾驶、机位采样、固定步长车辆验证及录制 |

## 复测

在当前工作树执行 `pnpm typecheck`、`pnpm build`。两个终端分别执行 `pnpm dev:server` 与 `pnpm --filter @guanglv/web-client preview --port 5299 --strictPort --host 127.0.0.1`。使用本机 Chrome、Python Playwright 与 Pillow。已有 5299 预览时只需重新构建并刷新。

```powershell
python scripts/gl_drive.py "$env:TEMP/gl-audit" audit
python scripts/gl_drive.py "$env:TEMP/gl-facade" facade
python scripts/gl_drive.py "$env:TEMP/gl-run" drive bus
python scripts/gl_drive.py "$env:TEMP/gl-back" reverse bus
python scripts/gl_drive.py "$env:TEMP/gl-storm" wet bus
python scripts/gl_drive.py "$env:TEMP/gl-film" video bus
python scripts/gl_drive.py "$env:TEMP/gl-backfilm" backfilm bus
python scripts/gl_drive.py "$env:TEMP/gl-walk" walk
python scripts/gl_drive.py "$env:TEMP/gl-probe" rideprobe
python scripts/gl_drive.py "$env:TEMP/gl-cams" profile
foreach ($kind in 'bus','suv','convertible','taxi','escooter') {
  python scripts/gl_drive.py "$env:TEMP/gl-$kind" physics $kind
}
foreach ($mode in 'continuity','physics','ride','mobile','rain','fern','multi','switch') {
  python scripts/gl_check.py "$env:TEMP/gl-check-$mode" $mode 3
}
```

正式性能采样串行执行。旧版 gl_check.py 的 shore、routes 等旧路坐标测试不再对应重制后的道路，改用 gl_drive.py。业务侧仅在 URL 有 roadAudit 参数时附加检测用路网引用。
