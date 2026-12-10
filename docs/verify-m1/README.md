# 《网上广旅》v0.6 M1 视觉去廉价化验收对比报告（M0 vs M1）

> **专属工作树 / 分支**：`.worktrees/wt-visual`（`feat/visual-overhaul`）
> **验证时间**：`2026-12-10 02:13`
> **验证环境**：Windows / Chromium WebGL2 (`ANGLE NVIDIA GeForce RTX 4070 Ti D3D11`) / `1920×1080` DPR=1
> **复跑命令**：
> ```powershell
> # 在 .worktrees/wt-visual 启动独立预览
> pnpm --filter @guanglv/web-client dev -- --port 5201 --strictPort --host 127.0.0.1
> # 一键复跑 6 机位 M0 vs M1 对比取证
> python scripts/m1-visual/run_m1_verify.py --url "http://127.0.0.1:5201/?skipOnboarding=1" --out "docs/verify-m1" --baseline "docs/baseline-v0.6"
> ```

---

## 一、核心渲染与画质硬指标（M0 基线 vs M1 实测）

| 核心指标 | M0 基线实测 | M1 改造实测 | 目标门槛 | 达成状态 |
| :--- | :---: | :---: | :---: | :---: |
| **PBR 材质面数占比** | `6.01%`（Toon 占 `87.85%`） | **`98.3%`**（Toon 降至 **`0.0%`**） | 彻底打破全场景死板 Toon | ✅ 达标 |
| **CSM 近景阴影精度** | `25.39 cm/px` | **`2.09 – 2.38 cm/px`**（3 级联 2048px） | `≤ 3.0 cm/px` | ✅ 达标（提升 >10×） |
| **实时后处理管线** | `false`（无 AO / 无 Bloom） | **`true`（N8AO + Selective Bloom + SMAA + ACES Filmic）** | 补齐接触影与电影调色 | ✅ 达标 |
| **环境光照 IBL & 大气雾** | 程序化单色雾 | **Poly Haven CC0 1K HDRI（晴昼/暖金/日落）+ 自定义高度大气雾** | 真实反射与青绿层次 | ✅ 达标 |
| **实时帧率（1080p 180 帧）** | `60.0 FPS` / `1% Low 59.5` | **`60.0 FPS` / `1% Low 59.5 FPS`** | `≥ 60 FPS`（1% Low ≥ 45） | ✅ 满帧达标 |
| **核心机位 Draw Calls** | `33 – 96 DC` | **`35 – 121 DC`**（全部 ≤ 125） | `≤ 125 DC` | ✅ 达标 |
| **日落水光高光占比 (`cam03`)** | `0.04%`（死暗水面） | **`5.16%`**（金色日落水波高光带） | 拉开明暗与日落反光 | ✅ 达标（+129×） |
| **空间碰撞与报错审计** | `SpatialAudit=true`, 0 PageError | **`SpatialAudit=true`, 0 PageError, 0 Asset 404** | 0 穿模 / 0 资产 404 | ✅ 达标 |

---

## 二、6 大固化标准机位实测明细

| 机位 ID | 机位说明 | 时段 | Draw Calls | CSM 近景精度 | 均值明度 | 动态范围 (P95-P05) | 高光像素占比 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `cam01-hero-hq-plaza` | **英雄机位①** 总部广场正望广旅大楼 | day | 109 | `2.19 cm/px` | 151.3 | 150.8 | 7.48% |
| `cam02-hero-qilou-street` | **英雄机位②** 三街两巷骑楼老友粉街角 | golden | 90 | `2.23 cm/px` | 136.3 | 172.2 | 16.51% |
| `cam03-hero-yongjiang-sunset` | **英雄机位③** 邕江日落木码头与观景桥 | sunset | 42 | `2.38 cm/px` | 139.4 | 129.2 | 5.16% |
| `cam04-overview-westbank-void` | 全景机位④ 邕江西岸草地与喀斯特峰林俯瞰 | day | 35 | `2.38 cm/px` | 144.6 | 155.0 | 11.63% |
| `cam05-overview-hq-west-green` | 全景机位⑤ 总部西侧绿地俯瞰 | day | 100 | `2.38 cm/px` | 152.1 | 125.5 | 9.05% |
| `cam06-road-showroom-closeup` | 近景机位⑥ 试驾广场车漆/阴影/招牌近景 | day | 121 | `2.09 cm/px` | 141.1 | 157.2 | 6.12% |

- 三英雄机位 M0 vs M1 并排对比：`screenshots/hero_before_after.png`
- 六机位全览 M0 vs M1 并排对比：`screenshots/all6_before_after.png`
- 六机位 Rec.709 灰度明度图拼图：`screenshots/contact_sheet_grayscale.png`
- 完整诊断 JSON：`render_diagnostics.json`

---

## 三、公共集成入口改动点（供 M6 零冲突合流核对）

M1 严格遵守领地隔离原则，**零改动 `worlds/world-hub-port/src/*`**，仅在公共入口 `packages/engine-core/src/engine.ts` 做了以下最小化接口挂载：
1. 引入并实例化 `RenderPipeline`（绑定 `styleUnifier.attachCamera(this.camera)` 与画质分级/曝光回调）；
2. 在 `start()` 与 `executeAsyncWorldSwap()` 的 `mod.mount(ctx)` 之后调用 `enhanceMountedWorld(scene, this.styleUnifier, mod.meta.id)`；
3. 新增 `setVisualQuality()` 与 `renderActiveWorld()` 供循环渲染、拍照模式与自动化取证统一复用；
4. 在 `loop()`、`handleResize()`、`dispose()` 中接入 `styleUnifier.updateFrame(dt)` 与 `renderPipeline` 渲染/缩放/释放。

---

## 四、新增第三方依赖与素材 SPDX 版权合规清单（0 GPL）

| 名称 | 类型 | 来源 | SPDX 许可协议 |
| :--- | :--- | :--- | :---: |
| `postprocessing` (`^6.39.6`) | npm 依赖 | pmndrs / npm | `Zlib` |
| `n8ao` (`^2.1.1`) | npm 依赖 | N8python / npm | `ISC` |
| `three/examples/jsm/csm/CSM.js` | 内置扩展 | Three.js `0.174.0` | `MIT` |
| Poly Haven 1K HDRI × 3 (`citrus_orchard_puresky` / `evening_road_01_puresky` / `grasslands_sunset`) | 环境光照 | `https://polyhaven.com/hdris` | `CC0-1.0` |
| Poly Haven 1K PBR Texture Sets × 6 (`asphalt_02` / `granite_tile_02` / `concrete_pavers_02` / `grass_ground` / `painted_plaster_wall` / `brown_planks_05`) | 地表/建筑 PBR 贴图 | `https://polyhaven.com/textures` | `CC0-1.0` |
