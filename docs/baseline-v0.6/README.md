# 《网上广旅》v0.6 M0 术前基线取证档案与原始素材库（Baseline Archive）

> **取证基线版本**：`main @ 3d56a66`（v0.5b 底座）
> **取证时间**：`2026-12-10 01:36`
> **取证环境**：Windows / Chromium Headless WebGL2 (`ANGLE NVIDIA GeForce RTX 4070 Ti D3D11`) / `1920×1080` DPR=1
> **复用用途**：供 **M1 / M2 / M3 / M4 / M5 / M6** 全阶段以完全一致的机位、输入脚本与音频激励做 Before/After 客观证伪对比。

---

## 一、一键复跑命令（后续阶段标准对比入口）

在任意功能工作树中启动前端开发服（示例端口 `5199`）后，直接复跑本脚本并指定新输出目录即可自动产出同机位、同曲线、同频谱的对比包：

```powershell
# 1. 启动待测工作树前端（独立端口，避免冲突）
pnpm --filter @guanglv/web-client dev -- --port 5199 --strictPort --host 127.0.0.1

# 2. 在另一终端一键跑完整体检（将 --out 改为目标阶段目录，如 docs/verify-m1）
python scripts/m0-baseline/run_m0_baseline.py `
  --url "http://127.0.0.1:5199/?skipOnboarding=1" `
  --out "docs/baseline-v0.6"
```

---

## 二、基线“全身 CT”核心客观取证结论

### 2.1 视觉与渲染管线硬伤实证（详见 `render_diagnostics.json` 与 `screenshots/`）

| 诊断指标 | M0 基线实测值 | 根因与问题定性 | M1/M2 目标门槛 |
| :--- | :---: | :--- | :---: |
| **全场景三角面 / 材质占比** | `183,086` 面；**`MeshToonMaterial` 占 87.85%（160,834 面）**；`MeshStandardMaterial` 仅 **6.01%（11,010 面）** | 虽开启 `scene.environment` IBL，但近 88% 几何体使用不吃环境反射/粗糙度的硬阶 Toon 材质，导致建筑/车漆/地面一片塑料平涂感 | 升级风格化 PBR+IBL 混合材质，玻璃/金属/车漆/石材/沥青质感分明 |
| **后处理与环境光遮蔽 (AO)** | `hasPostProcessing = false`，无 AO / Bloom / 色调分级 | 建筑墙脚、车轮与地面交界缺少 Contact AO，物体像“漂浮在纸板上的乐高” | 接入 `postprocessing`（N8AO/SSAO + Selective Bloom + SMAA + ACES/AgX + 高度雾） |
| **阴影有效像素精度** | `2048×2048` 覆盖 `520m × 520m` → **`25.39 cm/px`** | 单像素超过四分之一米，近景人物/车底/柱脚阴影糊成锯齿或消失 | 接入 `three-csm` 级联阴影，近景 30m 精度 **`≤ 3.0 cm/px`** |
| **灰度明度分布（Value Check）** | `cam01` & `cam06` 超过 **93.1%** 像素挤在中间灰段（45–210），暗部 `< 4.7%`；`cam03` 日落高光像素仅 **`0.04%`** | 整体明暗发平、缺乏压暗焦距引导与日落水光高光层次 | 拉开明暗层次，引入暗部冷移/亮部暖移与高光水波反光 |
| **空间空旷度实证** | `cam04`（邕江西岸）仅 `33 DC`、`cam05`（总部西绿地）大块平铺草皮 | 过桥西岸与总部西侧大片纯平空地，远山为简单圆锥，骑楼为直角平盒+2D 纯色贴纸牌 | M2 按“15 秒视距法则”填实 4 大空白区，NPC 扩至 22+ |
| **基准性能与碰撞健康度** | `avg 60.0 FPS`（`1% Low 59.5 FPS`），6 机位 `33–96 DC`，`SpatialAudit = passed`（281 记录 0 冲突） | 性能余量充足（60–96 DC），完全有空间承载 CSM、AO 后处理与场景密度升级 | 保持 PC 1080p ≥ 60 FPS（1% Low ≥ 45）、Core DC ≤ 125 |

> 注：本次纯前端离线启动无后端服务时记录到 2 次 `/api/auth/bootstrap` 500 代理回退（正常切入 offline-fallback，0 PageError、0 资产 404）；M6 联调须与 `game-server` 同启验证全链路 0 报错。

**6 大固化标准机位基线数据**（原图与 Rec.709 灰度图见 `screenshots/`）：

| 机位 ID | 机位说明 | 时段 | Draw Calls | 三角面 | 均值明度 | 动态范围 (P95-P05) | 中间灰占比 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `cam01-hero-hq-plaza` | **英雄机位①** 总部广场正望广旅大楼 | day | 93 | 155,576 | 144.25 | 157.03 | 93.08% |
| `cam02-hero-qilou-street` | **英雄机位②** 三街两巷骑楼老友粉街角 | golden | 66 | 144,381 | 110.41 | 203.10 | 66.40% |
| `cam03-hero-yongjiang-sunset` | **英雄机位③** 邕江日落木码头与观景桥 | sunset | 40 | 98,380 | 79.39 | 123.69 | 76.12% |
| `cam04-overview-westbank-void` | 全景机位④ 邕江西岸空白草地俯瞰 | day | 33 | 97,378 | 140.30 | 171.92 | 83.44% |
| `cam05-overview-hq-west-green` | 全景机位⑤ 总部西侧空绿地俯瞰 | day | 87 | 151,805 | 145.74 | 171.21 | 85.86% |
| `cam06-road-showroom-closeup` | 近景机位⑥ 试驾广场车漆/阴影/招牌近景 | day | 96 | 153,376 | 153.89 | 156.72 | 93.59% |

- 拼图速览：`screenshots/contact_sheet_raw.png`、`screenshots/contact_sheet_grayscale.png`

---

### 2.2 五车型确定性物理回放实证（详见 `physics_replay.csv`、`physics_summary.json`、`physics_comparison.png`）

| 车型 | 沥青极速 (km/h) | 0–60 km/h (s) | 极速急刹距离 (m) | 最小转弯半径 (m) | 草地极速保留率 | 最大俯仰角 (°) | 最大侧倾/压弯角 (°) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `escooter` 小电驴 | 55.80 | N/A | 2.27 | 5.62 | **100.0%** | 2.19° | 10.31° |
| `convertible` 敞篷跑车 | 122.40 | 0.87 | 10.42 | **14.55** | **100.0%** | **2.29°** | **4.30°** |
| `suv` 越野 SUV | 104.40 | 1.17 | 7.71 | 11.28 | **100.0%** | **2.29°** | **4.30°** |
| `taxi` 出租车 | 100.80 | 1.27 | 7.21 | 9.82 | **100.0%** | **2.28°** | **4.30°** |
| `bus` 文旅接驳车 | 86.40 | 2.07 | **5.36** | **7.84** | 95.9% | **2.27°** | **3.99°** |

**实锤暴露的 4 大手感缺陷（供 M3 逐项根治）**：
1. **悬挂动态完全雷同**：跑车/SUV/出租车 3 款车最大侧倾全是 **`4.30°`**、最大俯仰全是 **`2.28°–2.29°`**，连大巴也是 `3.99°/2.27°`，毫无弹簧刚度与车重区分；
2. **反常识物理倒挂**：因所有车共用固定刹车减速度 `38 m/s²` 且未按轴距/车重标定，**重型接驳大巴的转弯半径（`7.84m`）竟比跑车（`14.55m`）和 SUV（`11.28m`）小近一半，急刹距离（`5.36m`）也比跑车短一半**！
3. **草地/非铺装路面 0 区分**：跑车冲草地保留率 **`100.0%`**，与 SUV 完全一致；
4. **无变速箱换挡与漂移物理**：0–60 km/h 全在 `0.87–2.07s` 匀速直线加速，无档位回落、无可控侧滑漂移。

---

### 2.3 五车型实时引擎音频 FFT 与响度实证（详见 `audio/audio_diagnostics.json`、`audio/fft_spectrograms.png`、`audio/*.wav`）

| 车型 | 集成响度 (LUFS) | RMS (dBFS) | 峰值 (dBFS) | 主频峰 (Hz) | 频谱质心 (Hz) | 频谱平坦度 (Flatness) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `escooter` 小电驴 | **-28.79** | -28.29 | -19.69 | 632.8 | 611.5 | 0.00011 |
| `convertible` 跑车 | **-29.16** | -28.16 | -19.05 | 140.6 | 331.2 | 0.00005 |
| `suv` 越野 SUV | **-29.77** | -28.43 | -18.80 | **93.8** | **264.1** | 0.00017 |
| `taxi` 出租车 | **-29.91** | -28.54 | -18.82 | **93.8** | **260.3** | 0.00013 |
| `bus` 文旅接驳车 | **-30.77** | -29.31 | -20.08 | **93.8** | **248.0** | 0.00022 |

**实锤暴露的 4 大声效缺陷（供 M4 逐项根治）**：
1. **SUV / 出租车 / 接驳车三车声纹几乎重合**：主峰全部死锁 **`93.8 Hz`**，质心挤在 `248–264 Hz`，盲听根本无法分辨；
2. **毫无换挡频率跌落与进排气空气感**：频谱图呈单调斜线（“蚊子/警报器扫频”），`Spectral Flatness` 低至 `0.00005–0.00022`（纯数学锯齿/正弦振荡器特征）；
3. **整体响度过低（偏低 ~14 dB）**：实测 `-28.8 ~ -30.8 LUFS`，远低于游戏标准 `-14 ~ -16 LUFS`，极易被 BGM 淹没；
4. **完全缺失胎噪、风噪、胎叫、点火包络、气刹放气、换挡回火与隧道混响**。

---

## 三、原始一手视觉参考与 SPDX 合规资产清单（供 M1–M5 直接调用）

> **版权红线**：本清单全部外部代码与素材均经过 SPDX 许可证核验，**仅限 CC0 / MIT / Apache-2.0 / ISC**，严禁引入任何 GPL 协议源码（如 `Hextris`、`Clumsy Bird` 已明确排除）。

### 3.1 项目内已有官方真景与品牌一手素材（非外部抓取）
- **广旅总部实景航拍原片与高清图**：`apps/web-client/public/assets/media/guanglv-hq-aerial.jpg`、`guanglv-hq-aerial-clip.mp4`（供 M1 提取真实南宁晴昼天空色温、玻璃幕墙反射明度与绿植饱和度基准）
- **广旅官方景区与老字号 Logo 库**：`apps/web-client/public/assets/logos/*.png`（14 枚官方高清徽标，供 M1 立体灯箱/木匾店招与 M5《八桂风物叠层三消》/图鉴直接调用）
- **南宁地域视觉采样靶心（M1/M2 美术校准基准）**：
  - 民族大道：高挑大王椰冠层 + 暖白/浅灰建筑立面 + 暗部微蓝青绿阴影；
  - 三街两巷骑楼：首层弧形券拱柱廊 + 深棕木雕窗格/百叶 + 暖红灯笼与暖黄木匾/微发光霓虹店招；
  - 邕江日落：高光金橙水波反射（解决当前 `cam03` 高光像素仅 `0.04%` 的死暗水面问题）+ 喀斯特远山逐层空气青蓝透视。

### 3.2 外部零版权风险 PBR / HDRI / 3D / 音频 / 开源组件 SPDX 清单

| 分类 | 资源 / 仓库名称 | 来源 / 检索入口 | SPDX 协议 | 对应任务与用途 |
| :--- | :--- | :--- | :---: | :--- |
| **HDRI 天穹光照** | Poly Haven Skies（Sunny Clear / Grasslands Sunset / Glasshouse Sunset，取 1K `.hdr`） | `https://polyhaven.com/hdris` | **CC0-1.0** | **M1**：替代纯程序化单调环境球，赋予玻璃/车漆/水面真实日景与邕江日落 IBL 反射 |
| **PBR 地表与材质贴图** | Poly Haven Textures（Asphalt / Granite Tile 02–04 / Grass Ground / Plaster / Wood Planks，取 1K Albedo+Normal+Roughness+AO） | `https://polyhaven.com/textures` | **CC0-1.0** | **M1**：彻底替换像素块 `CanvasTexture`，配合 Macro-Variation Shader 消除地面棋盘感 |
| **3D 公共模型库** | Kenney.nl Kits（已内置 Car / City / Roads / Suburban / Nature）& Quaternius Stylized Nature / Modular Kits | `https://kenney.nl` / `https://quaternius.com` | **CC0-1.0** | **M1 / M2**：保留原始 PBR 材质通道（不再粗暴剥皮），经 Blender + `@gltf-transform/cli` 减面压缩后使用 |
| **后处理与级联阴影引擎** | `postprocessing` (pmndrs)、`n8ao`、`three-csm`、`tweakpane` | npm 官方注册表 | **MIT** | **M1 / M3**：实时 AO、Selective Bloom、SMAA、CSM 级联阴影（≤3cm/px）、载具物理热调面板 |
| **物理引擎声合成参考** | `YigitSalihEmecen/Engine_Sim` & `cemrich/js-motor-sound-generation` | GitHub | **MIT** | **M4**：Web Audio `AudioWorklet` 燃烧脉冲、排气共振、换挡回火、涡轮啸叫与 BOV 物理建模参考 |
| **基础 BGM 与实录 Foley** | OpenGameArt `TownTheme` / `Happy Town`（已内置）+ Kenney Audio / Freesound CC0 胎叫/气刹/江浪样本 | `apps/web-client/public/assets/audio/` & Freesound CC0 | **CC0-1.0** | **M4**：与 `AudioWorklet` 合成引擎混合构建 6 层车载声景与分区市井/江水环境音 |
| **3D 实景钓鱼开源参考** | `bridge-mind/tideline` (`BridgeMind/fishing-simulator`) & `TheAlexPG/storm-fishers` | GitHub | **MIT** | **M5**：邕江木码头 3D 抛竿抛物线、浮漂物理、咬钩水花与鱼类图鉴机制 |
| **张力拉鱼条组件参考** | `littensy/fishing-minigame` | GitHub | **MIT** | **M5**：星露谷/Fisch 风格高爽感滑块张力收线 HUD |
| **嵌入式小游戏底座 & 玩法** | `daniel-black/react-mini-games`、`matter-js`（合成水果物理）、`chenxch/xlegex`（叠层三消）、`iamkun/tower_game` / `artginzburg/stack`（叠叠乐）、`gabrielecirulli/2048` | GitHub / npm | **MIT** | **M5**：`packages/mini-games` 插件规范 + 骑楼酸嘢摊《合成广西大水果》、南宁饭店《八桂风物叠层三消》、广场《叠广旅大厦/鼓楼》 |

---

## 四、本目录产物索引

- `README.md` — 本基线取证总报告与 SPDX 原始素材库
- `render_diagnostics.json` — 渲染器/材质面数占比/ShadowMap 精度/180 帧 FPS/SpatialAudit/网络错误原始 JSON
- `screenshots/cam01..cam06.png` — 6 大固化机位 1080p 改造前原图
- `screenshots/cam01..cam06_gray.png` — 6 大固化机位 Rec.709 去色灰度明度图
- `screenshots/contact_sheet_raw.png` — 6 机位原图拼图
- `screenshots/contact_sheet_grayscale.png` — 6 机位灰度明度拼图
- `physics_replay.csv` — 5 车型 60Hz 确定性回放逐帧原始 CSV
- `physics_summary.json` — 5 车型 9 项物理指标汇总 JSON
- `physics_comparison.png` — 5 车型物理指标基线对比柱状图
- `audio/baseline_<kind>_engine.wav` — 5 车型 48kHz 实录引擎音频 WAV（各 6s）
- `audio/audio_diagnostics.json` — 5 车型 ITU-R BS.1770 LUFS 响度与频谱质心/平坦度 JSON
- `audio/fft_spectrograms.png` — 5 车型实时引擎声 FFT 声谱图与平均功率谱
