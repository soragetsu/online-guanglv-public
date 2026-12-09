# 《网上广旅》v0.6 M6 全分支总联调、统一扩展接口与客观终验报告

> **专属集成工作树 / 分支**：`.worktrees/wt-v0.6-rc`（`feat/v0.6-rc`，严格隔离，未合入 `main`）
> **验证时间**：`2026-12-10 05:38`
> **集成基线**：`main` (`b622803`) + 5 个已验收功能分支全量合流（M1 `feat/visual-overhaul` + M2 `feat/world-hub-port` + M3 `feat/driving-audio-upgrade` + M4 `feat/audio-soundscape` + M5 `feat/embeddable-minigames`）
> **复跑与独立预览命令**：
> ```powershell
> # 终端 1：启动 SQLite 后端（3006 端口，使用临时数据目录不污染主库）
> Set-Location "D:\dh\网上广旅\.worktrees\wt-v0.6-rc"
> $env:PORT = "3006"
> $env:GUANGLV_DATA_DIR = "D:\dh\网上广旅\.worktrees\wt-v0.6-rc\.tmp-m6-data"
> pnpm --filter @guanglv/game-server start
>
> # 终端 2：启动前端预览（5206 端口）
> Set-Location "D:\dh\网上广旅\.worktrees\wt-v0.6-rc"
> $env:VITE_API_TARGET = "http://127.0.0.1:3006"
> pnpm --filter @guanglv/web-client dev -- --port 5206 --strictPort --host 127.0.0.1
>
> # 终端 3：一键复跑 M6 全量自动化取证与盲测包生成
> Set-Location "D:\dh\网上广旅\.worktrees\wt-v0.6-rc"
> python scripts\m6-rc\run_m6_verify.py
> ```
> **本地独立预览地址**：`http://127.0.0.1:5206/?skipOnboarding=1`（或 `http://127.0.0.1:5206` 体验完整新手首登流）

---

## 一、全量客观硬指标总览（全部 100% 达标）

| 验收维度 | 实测结果 | 目标门槛 | 状态 |
| :--- | :--- | :---: | :---: |
| **TypeScript 类型检查 & 构建** | `pnpm typecheck` 8/8 包通过；`pnpm build`（3.17s）+ `pnpm build:server` 0 报错 | 0 编译/类型错误 | ✅ 达标 |
| **PC 1080p 稳态帧率（180 帧）** | **`avgFps = 60.0 FPS`** / **`1% Low = 59.5 FPS`**（P50 `16.7ms`，P99 `16.8ms`，纯 GPU 单帧 **`3.06ms`**） | ≥ 60 FPS，1% Low ≥ 45 FPS | ✅ 达标 |
| **核心 6 机位 Draw Calls** | **`57 – 125 DC`**（`cam01=121`, `cam02=90`, `cam03=57`, `cam04=57`, `cam05=110`, `cam06=125`） | 全部 ≤ 125 DC | ✅ 达标 |
| **CSM 近景阴影精度** | **`2.09 – 2.38 cm/px`**（Cascade 0 保持 2048²，中远景 Cascade 1/2 降 1024² 降耗提速） | ≤ 3.0 cm/px | ✅ 达标 |
| **首屏可交互时间（TTI）** | **`2.64 s`** | ≤ 6.0 s | ✅ 达标 |
| **移动端 `390×844` 适配与帧率** | **`50.7 FPS`**（自动降级 `low` 档），`horizontalOverflow = false` | ≥ 30 FPS，无横向溢出 | ✅ 达标 |
| **10× 跨世界隧道压测（零泄漏）** | `world-hub-port` 连续 5 次：`geos 239→239 (Δ=0)`、`tex 121→121 (Δ=0)`；`world-template` 稳态：`geos 99→99 (Δ=0)`、`tex 71→71 (Δ=0)` | 10 次来回 0 泄漏 | ✅ 达标 |
| **跨世界声景分区隔离** | 切入 `world-template` 后 `qilouProximity = 0, riverProximity = 0`（无主世界音效串音） | 0 跨世界串音 | ✅ 达标 |
| **空间碰撞与运行时错误** | `SpatialAudit.passed = true`（`0` 违规）；`Console Error = 0`、`PageError = 0`、`HTTP 4xx/5xx = 0` | 全部清零 | ✅ 达标 |
| **SPDX 版权合规扫描** | 扫描全仓 **24** 个直接依赖，**`0` 个 GPL/AGPL/LGPL 违规** | 0 GPL | ✅ 达标 |

---

## 二、6 大固化标准机位实测（M0 vs M6）

| 机位 ID | 说明 | 时段 | Draw Calls | 三角面数 | CSM 近景精度 |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `cam01-hero-hq-plaza` | **英雄机位①** 总部广场正望广旅大楼 | day | **121** | 384,335 | `2.19 cm/px` |
| `cam02-hero-qilou-street` | **英雄机位②** 三街两巷骑楼老友粉街角 | golden | **90** | 372,979 | `2.23 cm/px` |
| `cam03-hero-yongjiang-sunset` | **英雄机位③** 邕江日落木码头与观景桥 | sunset | **57** | 272,208 | `2.38 cm/px` |
| `cam04-overview-westbank-void` | 全景机位④ 邕江西岸露营与试驾场俯瞰 | day | **57** | 272,682 | `2.38 cm/px` |
| `cam05-overview-hq-west-green` | 全景机位⑤ 总部西侧文旅园俯瞰 | day | **110** | 378,187 | `2.38 cm/px` |
| `cam06-road-showroom-closeup` | 近景机位⑥ 试驾广场车漆/阴影/招牌近景 | day | **125** | 383,637 | `2.09 cm/px` |

- 三英雄机位 M0 vs M6 并排对比图：`screenshots/m0_vs_m6_hero_before_after.png`
- 全 6 机位 M0 vs M6 并排对比图：`screenshots/m0_vs_m6_all6_before_after.png`
- 移动端 `390×844` 实拍：`screenshots/m6_mobile_390x844.png`
- H5 零封装沙箱实拍：`screenshots/m6_h5_sandbox_zero_wrapper.png`

---

## 三、全仓统一扩展接口落地清单（方案 A + 统一地标接口）

本次联调趁 5 分支合流，将全仓 7 大易碎硬编码体系全部重构为**单一真相源 + 注册表扩展接口**，后续新增车型、小游戏、地标、新世界、座位/NPC 设施与滤镜均无需再改动引擎/HUD 散落分支：

1. **统一载具扩展接口（`VehicleRegistry` + `VEHICLE_CATALOG`）**
   - `packages/shared-protocol/src/vehicle.ts`：定义 `VehicleKind`、`VehicleCapabilities`（`isElectric` / `hasTachometerRedline` / `openRider` / `hasTurbo` / `hasAirBrake`）、`VehicleDescriptor` 与 `registerVehicleDescriptor()`。
   - `packages/engine-core/src/vehicle-registry.ts`：统一注册每款车型的外观几何规格、M3 物理操控档案（`VehicleHandlingProfile`）与 M4 声浪参数（`workletIndex` / `hornFreqs` / `rpmRange` / `tirePitch`），并将 AudioWorklet `kind` 索引上限提升至 `16`。
   - `packages/ui-hud/src/components/SpeedometerHud.tsx`、`vehicle.ts`、`vehicle-audio.ts`、`vehicle-tweakpane.ts`、`remote-players.ts` 全部改由注册表与能力位驱动，消灭 `kind === 'escooter' | 'bus'` 硬编码。
2. **统一地标与动态探索护照接口（`LandmarkRegistry` + 动态 `PASSPORT_CATALOG`）**
   - `packages/shared-protocol/src/landmark.ts`：定义 `LandmarkDefinition`、`registerLandmark()`、`registerWorldLandmarks()`、`landmarkToInteractable()`、`getDynamicPassportCatalog()`、`getPassportTotalCount()`。
   - 预注册主世界全部 **11** 处交互地标（完整收编 M2 新增的 3 处西岸/文旅园/热气球地标，校准精确 3D 坐标，修复酸嘢摊传送距 `3.9m ≤ 4.8m` 并清除「预留 M5 钓鱼入口」开发占位词）+ 3 枚预留世界印章，探索护照自动演进为 **9 枚动态印章**（杜绝 `9/6` 分母溢出，未来新世界调用 `ctx.registerLandmark()` 即自动同步交互点、传送点、小游戏入口与护照印章）。
3. **统一小游戏插件与零封装 H5 沙箱接口（`registerMiniGamePlugin` + `Html5SandboxHost`）**
   - `packages/mini-games/src/{types.ts,registry.ts,Html5SandboxHost.tsx}`：放开 `MiniGameSlotId` 字符串联合约束；新增 `worldId` / `landmarkId` / `launchButtonLabel` / `supportsTeleport`；支持纯 `hostMode: 'h5-sandbox' + sandboxUrl` 零 React 包装组件接入（移除冗余 `Bagui2048SandboxWidget`）；为 `Html5SandboxHost` 补齐 `event.source === iframe.contentWindow` 校验、提交防连点锁与 `score <= 0` 领币拦截。
4. **统一世界分区钩子（`IWorldModule` 路面 / 声区 / 湿岸线）**
   - `packages/shared-protocol/src/world.ts` 扩展 `querySurface?()`、`getAcousticZones?()`、`getWetShoreLines?()`、`getLandmarks?()`；
   - `worlds/world-hub-port/src/surface-zones.ts` 承载主世界全部坐标判定，`handling-profiles.ts`、`audio-manager.ts`、`vehicle-audio.ts`、`stylized-pbr.ts` 彻底剥离南宁主世界写死坐标。
5. **统一引擎级座椅与喇叭事件接口（`EngineSeatSystem` + `ctx.onHorn`）**
   - `packages/engine-core/src/seat-system.ts` 接管全引擎座椅交互（零裸 DOM 拼接、零 `window.__guanglvEngine` 私读），HUD 通过 `HudOverlay.tsx` `#guanglv-seat-prompt` 统一渲染；弹窗/传送/钓鱼/切世界自动离座；`npc-crowd.ts` 改为订阅 `ctx.camera` 与 `ctx.onHorn`。
6. **统一视觉/材质与动态子树 CSM 契约（`VisualMeshRole` + `cloneMaterialSafely` + `registerDynamicSubtree`）**
   - `scene-visual-enhancer.ts` 移除危险几何启发式与主世界私有注入（骑楼构件/3D 牌匾/贴花归属 `world-hub-port` 挂载），改用显式 `userData.visualRole`；
   - `cloneMaterialSafely()` + `styleUnifier.registerDynamicSubtree()` 保证实时车辆涂装、角色换装/M5 挂件、联机远端车漆与 3D 鱼竿 100% 绑定 CSM 与 Stylized PBR 零黑面。
7. **统一经济规则 / 鱼种目录 / 拍照滤镜单一真相源**
   - `ECONOMY_RULES`、`BAGUI_FISH_CATALOG`（含服务端权威校验防前端改币作弊）、`PHOTO_FILTER_CATALOG` 上收至 `@guanglv/shared-protocol`。

---

## 四、联调期间捕获并修复的关键跨分支缺陷（P0 + 压测根因）

1. **M1 × M2 骑楼 2F 招牌 Z-Fighting 与柱头错位**：删除 `qilou-district.ts` 重复的 3 块 2F 平面招牌，并将 `qilou-visuals.ts` 端柱装饰柱头对齐 M2 `0.32m` 内收尺寸。
2. **M1 × M2 建筑/静态停放车辆合批回归（+20 DC / +60 阴影通道）**：`world-hub-port` 原合批仅识别 `MeshToonMaterial`，合流 M1 PBR 后静默失效；已升级兼容 `MeshStandardMaterial` 并关闭静态停放车阴影投射，同时隐藏静止车辆空闲投影/刹车灯与空闲漂移粒子网格。
3. **M1 × M5 动态涂装与饰品 CSM 断链**：改用 `cloneMaterialSafely()` + `registerDynamicSubtree()`，实测涂装切换后 `updatedMats = 34, clonedCount = 32, csmBoundCount = 32, brokenCsmCount = 0`。
4. **M3 × M4 转速域与悬挂阈值错位**：将 M3 物理 RPM `[idleRpm..redlineRpm]` 映射至 M4 Worklet 校准域，并将 `suspensionCompression` 归一化至 `0..1`（重压阈值调至 `0.28`）。
5. **跨世界隧道 ToneMapping 黑帧/过曝**：`renderTunnelScene()` 在隧道渲染期间临时切回 `ACESFilmicToneMapping`，出隧道后交回 `RenderPipeline`。
6. **10× 跨世界压测定位并根治 GPU 纹理泄漏（+13/轮 → 0/轮）**：
   - 修复 `StyleUnifier.disposeSubtree()` 遗漏 `THREE.SkinnedMesh.skeleton.dispose()`（12 个视距内 NPC 骨骼 `boneTexture` 残留）、遗漏 `emissiveMap` / `Sprite` / `ShaderMaterial` 纹理；
   - 修复 `enhanceMountedWorld()` 替换旧 `MeshLambertMaterial` 时未释放原程序化 `CanvasTexture`；
   - 修复 `guanglv-hq.ts` 广旅大屏从海报切视频时未释放 `posterTex` 与卸载时未停止 `videoEl`。
7. **PC 1080p 帧率瓶颈定位并 3× 提速（17.6ms → 3.06ms GPU 帧耗）**：
   - 定位出 `n8ao@2.1.1` 默认开启 `autoDetectTransparency = true`，检测到透明贴花/玻璃后静默触发 `transparencyAware = true`（每帧多跑 2 次全场景 + 6 次 CSM 阴影通道）；显式关闭并设 `denoiseIterations = 1`，搭配 CSM Cascade 1/2 降为 `1024²`（近景 Cascade 0 保持 `2048²`），稳态帧率锁定 **60.0 FPS / 1% Low 59.5 FPS**。

---

## 五、外部独立实证评测包（诚实边界说明）

> **客观声明**：自动化脚本与 AI 无法替代真实外部人类评审员的主观盲测与盲玩录屏。本分支已自动生成开箱即用的离线独立评测套件与标准化统计协议，交付项目负责人组织外部 3–10 名测试者实测填写：

1. **视觉双盲 A/B 匿名评测包（6 机位 M0 vs M6 随机左右翻转 + 匿名评分 + JSON 导出）**：
   - `docs/verify-m6/blind-eval-kit/visual_blind_ab.html`（直接浏览器双击打开即可邀请外部评审盲评）
2. **五车型声景盲听测试包（M4 5 车 10s 录音随机打乱 + 正确率自动判分 + JSON 导出）**：
   - `docs/verify-m6/blind-eval-kit/audio_blind_test.html`
3. **零引导陌生人 5 分钟盲玩录屏漏斗记录协议**：
   - `docs/verify-m6/blind-eval-kit/blind_playtest_protocol.md`（使用不带 `skipOnboarding=1` 的 `http://127.0.0.1:5206` 录屏采集）
4. **全仓 SPDX 版权合规终审原始清单（0 GPL）**：
   - `docs/verify-m6/spdx_compliance_report.json`
5. **全量机器采集诊断原始数据**：
   - `docs/verify-m6/m6_integration_report.json`
