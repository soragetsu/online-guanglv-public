# 通灵大峡谷 · 第四阶段开发与验证

2026-12-13　｜　原工作树 `D:\dh\网上广旅\.worktrees\wt-world-gulongshan`　｜　`feat/world-gulongshan`　｜　GL-WORLD-04

[5304 红门](http://127.0.0.1:5304/?world=world-gulongshan&skipOnboarding=1&stop=tongling)　·　[直达巨瀑](http://127.0.0.1:5304/?world=world-gulongshan&skipOnboarding=1&stop=falls)　·　[实机画册](index.html)　·　[改造前](../gl-world-04/current.html)　·　[方案与地形剖面](../gl-world-04/README.md)

## 试玩顺序

从停车区过斑马线。门前按 F 可快捷观瀑，想走完整路线就直接穿过花门。沿古石垒往下走，过洞中折梯和桫椤林，在吊桥听水声。石隙走到宽台停下，面向西边看瀑顶。沿溪继续走，不用在平台按 F。经过潭岸绕到水幕后，朝东看水帘间的绿谷。顺着九叠小瀑进暗河，在末厅选择取原车或回通灵红门。也可沿原路逆行。WASD 移动，Shift 加速，P 摄影，Enter 快门。

- 1,481.15 米由 [57 个三维控制点](../gl-world-04/alignment.csv) 连成，起点位于停车院，最深步面 −89 米，末厅 −81 米。地标、快捷接驳和观瀑章位置同步西移。
- 主瀑唇 +100.6 米，潭面 −88 米，扫掠截面水股与细丝、水脚波环、雾、局部虹彩、湿衣和九叠瀑随时间变化。光照与植被为程序化表现。游戏化路线不作为实地开放或通行说明。
- 鸟瞰图和里程以设计稿坐标为准。游戏中以折线连续放样，石阶和铺板共用连续步面碰撞。三条检测线取中心与左右各 52% 半幅，沿轴向每 0.5 米取样，检查高度 0.4 / 0.8 / 1.2 / 1.6 米、半径 0.33 米。几何诊断无法替代实机镜头和物理验证。

## 核心改动

| 本树 worlds/world-gulongshan/src | 内容 |
|---|---|
| tongling-route.ts | 桩表、步道放样、三角碰撞面、护栏、吊桥、末厅与就近恢复定位 |
| tongling-caves.ts | 崖壁、天隙、岩屏、溪床、暗河洞口、钟乳石、光束、镜头阻挡 |
| tongling-forest.ts | 桫椤羽片、板根、攀藤、林下叶簇与植被批次 |
| tongling-fall.ts | 水股截面、流动着色、潭水冲击、溪流、九叠、雾滴和虹彩 |
| tongling-valley.ts | 分区裁剪、明暗与雨线、图鉴、观瀑、长椅、声区和接驳 |
| index.ts、meta.ts | 高程、越界恢复、观瀑直达、传送及地标 |
| scenic-roads.ts、landscape.ts、karst.ts | 西界与地形开口、远峰外退、镇口指路 |

未新增外部素材，无公共包和服务端新增修改。工作树中已有第三阶段未提交代码保留。技术验证使用本地 Chrome 自动化，均在独立输出目录完成。

## 复现

在已有本机后端可用、5304 空闲时执行以下命令。不要重复启动已有的预览，不覆盖 5299、5303 的目录。测试请另选未占用的输出目录。

```powershell
pnpm typecheck
pnpm --filter @guanglv/web-client exec vite build --outDir dist-gl04
pnpm --filter @guanglv/web-client exec vite preview --outDir dist-gl04 --port 5304 --strictPort --host 127.0.0.1
```

另一终端在本树执行

```powershell
$env:PYTHONUTF8='1'
$env:GL_PORT='5304'
$dest='docs/verify-gl-world-04/again'
& apps/game-server/node_modules/.bin/tsx.cmd scripts/gl_tongling_clearance.ts
foreach($mode in 'views','night','walk','reverse','wet','wetreverse','photos','friends','group','shuttle','sample'){
  python scripts/gl_tongling.py "$dest/$mode" $mode
}
python scripts/gl_tongling_roads.py "$dest/roads"
python scripts/gl_north.py "$dest/river" run
python scripts/gl_north.py "$dest/storm-river" wet
python scripts/gl_check.py "$dest/switch" switch 1
```

## 测试口径

1920×1080，DPR 1，Ultra，Chrome 158 无头模式，RTX 4070 Ti，ANGLE D3D11。沿用 gl_check.py 的主场景、阴影和其他渲染通道完整帧计数。平均 FPS 用总帧数除以区间时长，1% Low 取最慢 1% 帧间隔均值的倒数。连续路线在采样区间外截图，定点画册用定位与转向拍摄。首入计时到客户端 ready 和通灵实例存在，未覆盖真人首次输入延迟。逆行只将起点定位到末厅，连续 Shift+W 并按桩点调整镜头，检查瞬时跳变及末端到达。



## 证据目录与构建差异

- [晴天 20 组位置](final/views.json) 与 [暴雨夜 10 组位置](dusk/views.json) 来自最终样段构建 `index-bGdcsPix.js`，画册可切换。取景地点按编号定位，不能替代连续行走。晴天在第 29 个索引即 783 米触发观瀑事件，此前未触发。
- [快捷接驳](shuttle/links.json) 覆盖红门至观瀑台、观瀑台回门前、漂流终点接驳点至红门、末厅回红门。该组测试定位到交互点后按 F。首轮完整步行也在末厅按 F 返回。
- [桫椤摄影](photo/fern.jpg) 在第 15 号桩使用 P 进入摄影、Enter 快门，确认收录事件。沿线对照 [摄影测试脚本](../../scripts/gl_tongling.py)。
- [双人观瀑](pair2/deck.jpg)、[瀑后机位](pair2/window.jpg) 两端检查远端可见状态及三维位置。水帘遮挡可能让同伴不入镜，未把位置同步当作隔帘合影成功。[四人合影](group/four.jpg) 与 [同步记录](group/group.json) 在一台电脑上开四个独立客户端，主端 1080p，三个同伴 640×360 低帧率。四端各见三人，一人离开后主端剩两人。另跑 [漂流双端](boats/other.jpg)、[回望](boats/rear.jpg)、[停泊](boats/lake.jpg) 与 [旧字段兼容断言](boats/legacy.json)。
- [暴雨夜长漂](rafting/trip.json) 在第四阶段中间构建上完整运行，2,400 米、20/20 门、0 碰撞、940 分、[F 上岸](rafting/shore.jpg)。按最近 100 ms 里程样本关联 [原始帧](rafting/frames.json)，90–151 米最长 7.7 ms，950–1,010 米最长 29.4 ms，1,970–2,010 米最长 16.2 ms。最长一帧约 976 米，与第三阶段同机基线同在天坑到湖面的过渡附近，仍须定位。其余超过 16.7 ms 的帧约 424、508、2,247 米。
- [第一轮正向](first/trip.json) 在约 882 米附近有 80.4 ms 长帧，[第二轮逆向](reverse/trip.json) 在约 26 米附近有 91.9 ms 长帧，均为相邻控制点近似。后续补了浏览器长任务观测，晴天正向与暴雨夜正向没有复现同等量级长帧。未做独立 GPU 计时，不能断言原因。
- 晴天正向 `index-C_AAnd6T.js` 已含西部地形和碰撞修正、植被分区及潭面波环。暴雨夜正向为较早一轮，后续增加雨夜栏灯和瀑流细分，当前画册以最后构建为准。中间目录 v1、v2、scenes、day、night 为迭代对照，不属于最终画册。

## 1080p 连续实测 · 2026-12-13

下表按构建分列。帧时间单位为毫秒，三档超时按 >16.7 / >33.3 / >50 分别累计。绘制列依次为完整帧、主场景、阴影、其他的独立峰值。首入以秒计。

|测试与证据|首入|平均 FPS|1% Low|P99|最长|超时帧|绘制峰值|
|---|---:|---:|---:|---:|---:|---|---|
|[晴正初版](first/trip.json)|3.94|164.41|104.72|8.7|80.4|2 / 1 / 1|92 / 49 / 18 / 25|
|[晴逆第二版](reverse/trip.json)|4.36|164.85|107.50|8.6|91.9|1 / 1 / 1|102 / 59 / 18 / 25|
|[暴雨夜正向中间版](storm/trip.json)|4.38|164.09|89.34|9.0|23.8|4 / 0 / 0|94 / 51 / 18 / 25|
|[晴正中间版](sun/trip.json)|3.89|164.10|91.28|8.8|31.0|6 / 0 / 0|98 / 55 / 18 / 25|
|[暴雨夜逆向最终样段](rainback/trip.json)|3.97|164.85|108.33|8.6|87.7|2 / 1 / 1|103 / 60 / 18 / 25|
|[暴雨夜长漂中间版](rafting/trip.json)|—|164.67|123.98|6.9|29.4|4 / 0 / 0|115 / 77 / 14 / 25|

五次徒步都记录到 57 个控制点，未记录异常跳变和页面错误。各轮首入是单页观测值，多端联测曾出现 6.56 和 6.75 秒。不能据此认定首入稳定在 6 秒内。

### 自驾及切换

[中巴](roads/bus/physics.json)、[SUV](roads/suv/physics.json)、[敞篷车](roads/convertible/physics.json)、[出租车](roads/taxi/physics.json)、[电动车](roads/escooter/physics.json) 各跑长短环正反向，共 20 组固定步进，全部到达，错误列表为空。每份[路面审计](roads/bus/audit.json)均为同一组 11,915 个采样点，异常列表为空。下面另外记录中巴实时连续长环。

|负载与证据|轨迹米数约|平均 FPS|1% Low|最长 ms|超时帧|完整帧绘制峰值|
|---|---:|---:|---:|---:|---|---:|
|[与其他测试并发](drive/drive.json)|1686|159.96|51.52|526.3|54 / 10 / 7|118|
|[单独复跑](isolated/drive.json)|1686|164.79|103.74|82.1|6 / 2 / 1|116|

两次长环都到达终点。并发组在路径索引 552、1214 附近出现 526.3、433.1 ms 停顿。单独复跑同一索引前后各 1.5 秒的最长帧为 9.1、9.8 ms，另在起步段索引 11、13 附近出现 82.1、37.3 ms。尚未分离并发负载、着色器和资源上传各自的影响。

[五轮往返港口](switch/switch.json) 共十次，旧物理实例 disposed 均为 true，错误列表为空。古龙山每次几何 105、纹理 83、刚体 1532、碰撞体 1542，港口几何 328、纹理首轮 127 后四轮 126、刚体与碰撞体各 511，三类监听计数均为 1 / 0 / 0。该抽样没有覆盖全程游览后的 GPU 资源归属。

### 红门卡顿定位

用控制点到达时间线性插值，晴逆和雨夜逆行分别约在 36.2、36.1 米，处于 49.324 → 26 米区间。雨夜 87.7 ms 帧与 84 ms 浏览器长任务重叠。初版正向另一处约为 866 米。

- [诊断脚本](upload/probe.py) 从 107.645 米逆向走回停车区，使用 Chrome CPU 采样。可在工作树根目录执行 `python docs/verify-gl-world-04/upload/probe.py docs/verify-gl-world-04/again-gate reverse`。仅用于定位，调试器启动处约 151 ms 的尖峰不能计入正常路线。
- [局部逆向](gate/trip.json) 入口段另有 61.8 ms 长帧，同期 [CPU 采样](gate/profile.json) 集中在 texSubImage2D 和着色器程序查询。再加逐次绘制计时，[热点记录](upload/slow.json) 显示在 X −153.98、Z −28.54，gulongshan-scenic-roads-hub 的 1024² 贴图 MeshStandardMaterial 单次提交耗时 53.7 ms。优先核查 scenic-roads.ts 的 createGrassMeadowTexture，尚未用材质标识唯一确认。该时间包括可能的驱动等待。
- 下一轮在独立预览中对这张贴图做提前上传与缩小尺寸两组对照。分别跑完整逆向、冷进和起步段，检查是否把停顿转移到首次加载。并行保留约 866 米和长漂约 976 米的帧记录。

## 交付边界

- 已通过全仓 pnpm typecheck、独立 Vite 构建、git diff --check 和[步道净空抽检](clearance.txt)，侵入米段为 0。构建有大包提示，主包约 4.24 MB。保留 5303 原预览及第三阶段工作树改动。
- 这是全线可玩预览。声场沿用世界距离声区，补充垂直衰减与石屏遮挡，未实现独立声向、洞内混响总线。植被和岩石仍有低多边形轮廓，九叠瀑层间过渡、瀑后同伴可见性需要继续打磨。
- 尚缺最终同一构建的晴雨正反慢行与跑步各三轮、十处各 30 秒和四人稳态、冷暖首入三轮、完整 GPU 时间和显存审计。需复核观瀑遮挡、摄影负例、接驳取原车、原八机位、长短漂及两汊、触控和跨设备联机。微信真机、五人盲测、连续镜头录像未完成。性能门槛仍有未通过项，保留进行中。

2026-12-13 追加 [观瀑座椅专项修复及实测](seat-gate.md)，仅此项经负责人确认扩展至公共座椅系统，前文数据保留为修复前记录。

### 徒步导览牌专项 · 2026-12-13 · 🟡 待验收

5304 更新五块导览牌的背板、立柱与朝向，听瀑吊桥牌移到上桥前。世界类型检查及独立构建通过，1080p 沿入谷方向逐处定位检查，无页面错误。车辆逻辑未改。

[天隙折梯](signs/8.jpg) · [听瀑吊桥](signs/22.jpg) · [鸳鸯潭](signs/30.jpg) · [水帘洞](signs/37.jpg) · [盘龙洞](signs/44.jpg)

2026-12-13 经负责人确认，已完成 [车辆负海拔通行修复及双向骑行回归](vehicle/README.md)，本树专项扩展 vehicle.ts、physics.ts，保留通灵红门通行。
