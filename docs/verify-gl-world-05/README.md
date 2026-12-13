# 古龙山与通灵双峡第五阶段实测

2026-12-13 · `wt-world-gulongshan` · `feat/world-gulongshan` · [实机巡检页](index.html)

## 复现

从当前工作树根目录启动本地服务。若已有本树的 3001 服务，复用该进程。另开终端构建并启动独立预览。

```powershell
pnpm dev:server
```

```powershell
pnpm typecheck
pnpm --filter @guanglv/web-client exec vite build --outDir dist-gl05
pnpm --filter @guanglv/web-client exec vite preview --outDir dist-gl05 --port 5305 --strictPort --host 127.0.0.1
```

[漫游](http://127.0.0.1:5305/?world=world-gulongshan&skipOnboarding=1) · [红门](http://127.0.0.1:5305/?world=world-gulongshan&skipOnboarding=1&stop=tongling) · [巨瀑](http://127.0.0.1:5305/?world=world-gulongshan&skipOnboarding=1&stop=falls) · [起漂](http://127.0.0.1:5305/?world=world-gulongshan&skipOnboarding=1&stop=launch)

```powershell
pnpm --filter @guanglv/game-server exec tsx ../../scripts/gl_tongling_clearance.ts
python scripts/gl_acceptance.py docs/verify-gl-world-05/recheck 5305 startup scan gate walk wetreverse run short spots loop shuttle photos touch group roads switch final
```

脚本支持只选部分测试，输出目录需留出本次结果的位置。浏览器为本机 Chrome 158 / RTX 4070 Ti。性能数据取 1920×1080 Ultra，按完整帧统计主视图、阴影与后处理。1% Low 使用最慢 1% 帧时均值的倒数。定点采样、固定物理步进和连续游览分别记录。

## 改动与证据

- `scenic-roads.ts` 合并六块台地和导游身体的绘制，保留六块碰撞，帽子跟随头部动作。缓存路牌位置，修正摄影提示。分帧准备路牌与场景增强后的地表贴图。
- `tongling-fall.ts`、`tongling-caves.ts` 衔接九级落差与暗河，补充末端泡沫、湿岩和岩台支撑。[近景](steps.jpg) · [侧视](steps2.jpg) · [几何抽检](clearance.txt) 显示所查岩壁、洞、溪床等侵入步道 0 米段。
- [四处接驳](check/shuttle/links.json)、[桫椤实拍](check/photos/fern.jpg)、[两章复游与原车取回](check/loop/loop.json)通过。自动化复游跳转至终点验证发章，另跑完整漂流。首次穿山及观瀑各发 120 广旅币，重复各发 0。停车后从上岸区接驳返回并重新骑上原电驴。红门摄影未误判桫椤。
- [四端会合](group/group.json)每端均见 3 名同伴，一人退出后主端见 2 名。手机尺寸模拟 390×844，触控完成划桨、长短线切换与上岸，停泊使用 F 键。五车型固定步进长短环正反各 1 次，共 20 组通过，记录在 `roads/<车型>/physics.json`。

## 性能记录

构建分开记录。首轮包含路牌预热，之后补齐九叠岩体，最终增加地表贴图预热。首轮照片、道路、奖励等功能结果不当作最终构建的全量复测。

| 构建与连续路线 | 平均 FPS | 1% Low | 最长帧 ms | 峰值绘制 | 结果 |
|---|---:|---:|---:|---:|---|
| [首轮晴天入谷](walk/trip.json) |164.26|96.99|20.0|97|57 点，接驳返回|
| [补岩后雨夜出谷](wetreverse/trip.json) |145.28|67.28|83.0|98|57 点，红门前约 36 米出现长帧|
| [补岩后长漂](run/trip.json) |154.73|81.27|26.8|109|20/20 门，零碰撞|
| [补岩后短漂](short/trip.json) |164.58|114.62|23.4|112|10/11 门，零碰撞，另有物理回归并行|
| [最终晴天入谷](solo/walk/trip.json) |147.86|61.11|23.0|95|57 点，接驳返回|
| [最终雨夜出谷](retest/wetreverse/trip.json) |143.43|60.47|71.7|98|57 点，红门前最后 82 米最长 9.0 ms|

### 红门、折梯与漂流长帧

- [旧版局部诊断](reference/gate0.json)在 X −153.99 首次显示公路时，草地与广场的绘制调用分别占 87.0 和 77.8 ms，包含纹理上传和可能的驱动等待。带诊断的首轮最长 175.8 ms，第二轮 14.6 ms。[最终版相同诊断](retest/gate.txt)两轮最长 16.1、14.3 ms。完整逆行最后 82 米最长 9.0 ms。局部诊断带额外计时开销，不能等同整程性能。
- 最终版逆行约 330 米出现一次 71.7 ms 帧间隔，当帧 77 次绘制，无对应浏览器长任务。[折梯局部复跑](extra/stairs.txt)三次最长 11.0、9.8、9.0 ms。原因未定，保留异常记录。
- [雨夜长漂风险点](solo/spots.txt)在 117、399、957、1990 米各测两轮，最长 17.1 ms，未见超过 33.3 ms 的帧。[通灵定点扫描](solo/scan/scan.json)正反共 112 个样本，峰值 94 次绘制，定点结果不代表全程最大值。
- [最终版五轮往返](retest/switch/switch.json)旧物理世界 10/10 释放，古龙山每次回到 100 个几何体、86 张纹理、1532 个刚体与 1542 个碰撞体。渲染器计数不能证明驱动显存全部回落。

### 启动与限制

使用新开 Chrome 后按 W 移动超过 5 厘米的时间，同一浏览器再次导航为暖启动。浏览器冷启不清除操作系统或驱动缓存。[通灵红门](solo/startup/startup.json)冷 5.79 / 5.84 / 5.90 秒，暖 3.61 / 3.53 / 3.70 秒。[默认入口](extra/arrival/startup.json)冷 5.41 / 5.46 / 5.37 秒，暖 3.51 / 3.34 / 3.32 秒。[第一轮核心机位测试](solo/final.txt)默认入口到就绪 6.72 秒，超过 6 秒，保留失败结果。此前车辆物理与加载并行时亦出现超时。

未完成微信真机、跨设备联机、五人盲测、独立瀑布声向、驱动显存审计。尚需在同一构建补齐晴雨正反走跑各三轮、十机位长采样、全程雨夜漂流和中巴起步长帧复查。未合并或发布。

[核心机位复测](extra/final.txt)通过，默认入口到就绪 5.265 秒，八个指定机位完整帧峰值最高 97 次。全仓类型检查、独立生产构建与 git diff --check 通过，Vite 提示主包约 4.24 MB。
