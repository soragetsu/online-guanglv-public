# M5 零版权风险小游戏插件底座 + 3D 邕江实景钓鱼与玩法闭环验证档案

> **工作树 / 分支**：`.worktrees/wt-minigames`（`feat/embeddable-minigames`）
> **验证时间**：`2026-12-10`
> **验证环境**：PC `1920×1080` + Mobile `390×844` Touch（Chromium Headless WebGL2 + 真实 SQLite `game-server` 端口 `3005` + Vite 前端端口 `5205`）

---

## 一、核心客观实测总览

| 验收维度 | 实测结果 | 达标判定 |
| :--- | :--- | :---: |
| **工程与编译** | `pnpm typecheck`（8/8 workspace）0 报错；`pnpm build` & `pnpm build:server` 0 报错 | ✅ PASS |
| **运行健康度** | Console Error **`0`**、PageError **`0`**、Asset 404 **`0`**、`SpatialAudit.passed === true` | ✅ PASS |
| **PC 1080p 性能** | **`avg 60.3 FPS`** / **`1% Low 59.5 FPS`** / **`112 Draw Calls`**（≤ 125） | ✅ PASS |
| **3D 邕江实景钓鱼** | 北码头 `[F]` 触发→3D 抛竿/涟漪→黑漂→星露谷/Fisch 式张力拉鱼条→起鱼入图鉴→广旅币入 SQLite；**3× 进出循环显存 `leaked = 0`（`155 → 155`）**、退出后位移 100% 恢复 | ✅ PASS |
| **《合成广西大水果》** | 骑楼酸嘢摊 `[F]` 触发，MIT `matter-js` 真实碰撞合成得分 **`265`**，入账 **`+39` 广旅币**，ESC 退出恢复正常 | ✅ PASS |
| **《八桂风物叠层三消》** | 骑楼老友粉摊 `[F]` 触发，融入广旅官方景区 Logo、多层阴影遮挡判定与 3 大道具，入账 **`+55` 广旅币** | ✅ PASS |
| **《建造广旅大厦/鼓楼》** | 总部广场文创亭 `[F]` 触发，双建筑皮肤 + 精准连击裁切，叠起 5 层得分 **`444`**，入账 **`+59` 广旅币** | ✅ PASS |
| **`Html5SandboxHost` 扩展壳** | 承载受控静态 H5《八桂风物 2048》，`postMessage` 计分与结算入账 **`+10` 广旅币** | ✅ PASS |
| **主世界反哺闭环** | 赚取广旅币真实解锁并装备：**限定载具涂装「青绿山水金属漆」**（实时重涂主世界 **28** 个车身材质）、**「邕江渔夫草帽」3D 挂件**、**「水墨青绿画卷」拍照滤镜**、兑换酸嘢券并展示 **`2` 枚纯本地 SVG 二维码**，`/redeem/:code` 核销页实测核销成功 | ✅ PASS |
| **SQLite 账本对账** | `GET /api/economy/audit` 返回 **`coins: 128, ledgerSum: 128, matched: true`** | ✅ PASS |
| **移动端 `390×844` 适配** | 3D 邕江钓鱼、合成水果、叠层三消、鼓楼叠叠乐全部 **`horizontalOverflow === false`**，无重叠遮挡 | ✅ PASS |
| **SPDX 版权白名单** | 全量 9 项组件/依赖/资产审核通过，**`0 GPL`**（100% MIT / Project-Original） | ✅ PASS |

---

## 二、公共入口最小改动点（供 M6 零冲突合并参考）

M5 **零改动** M1/M2/M3/M4 的任何专属领地文件（`worlds/world-hub-port/src/*`、`vehicle.ts`、`audio-manager.ts`、`style-unifier.ts`、`procedural-textures.ts`、`avatar-appearance.ts`、`SpeedometerHud.tsx`、`shared-protocol/src/input.ts` 均 0 字节变更）。

公共集成入口仅作最小化接口挂载：
1. `packages/engine-core/src/engine.ts`：
   - 挂载 `fishing = new YongjiangFishingController()`、`setVehiclePaint()`、`ensureInteractables()`（按 M2 同名 ID 自动去重补挂，M6 合流 M2 时自动跳过 0 重复）、`teleportOnFoot()`、`startFishingSession()` / `exitFishingSession()`；
   - `setModalOpen()` 同步冻结/解冻玩家与载具位移，确保进入小游戏释放鼠标锁 + 暂停位移 + BGM 闪避，退出瞬间无缝恢复；
   - `setAvatarAppearance()` 后调用 `applyExtraAvatarAccessories()` 与 `setVehiclePaint()`。
2. `packages/engine-core/src/index.ts`：追加导出 `./vehicle-livery`、`./cosmetic-extras`、`./fishing-3d`。

---

## 三、SPDX 第三方源码与素材许可审计清单（0 GPL）

| 组件 / 依赖 / 资产 | 来源 | SPDX 协议 | 用途说明 | 零 GPL 审计 |
| :--- | :--- | :---: | :--- | :---: |
| `matter-js` (`0.20.0`) | npm / `liabru/matter-js` | **MIT** | 《合成广西大水果》2D 刚体碰撞物理与合成 | ✅ 通过 |
| `@types/matter-js` (`0.19.6`) | npm / DefinitelyTyped | **MIT** | TypeScript 类型定义 | ✅ 通过 |
| 3D 邕江实景钓鱼控制器 (`fishing-3d.ts`) | 原创自研（机制参考 MIT `bridge-mind/tideline` & `littensy/fishing-minigame`） | **MIT** | 3D 弯曲钓竿、抛物线抛竿、浮漂水波纹、张力拉鱼条、八桂渔获图鉴 | ✅ 通过 |
| 《八桂风物叠层三消》(`BaguiMatch3Game.tsx`) | 原创自研纯 TS（思路参考 MIT `chenxch/xlegex`） | **MIT** | 多层立体阴影遮挡三消、7 格暂存槽、可解性发牌与道具 | ✅ 通过 |
| 《建造广旅大厦/侗族鼓楼》(`DrumTowerStackGame.tsx`) | 原创自研 Canvas 2.5D（思路参考 MIT `artginzburg/stack` & `iamkun/tower_game`） | **MIT** | 双建筑主题堆叠、精准连击与物理裁切坠落 | ✅ 通过 |
| `Html5SandboxHost` & 《八桂风物 2048》 | 原创自研（2048 规则参考 MIT `gabrielecirulli/2048`） | **MIT** | 受控静态 iframe `postMessage` 扩展壳协议 | ✅ 通过 |
| Web Audio 程序化小游戏/钓鱼音效 (`sound-fx.ts`) | 原创 Web Audio API 实时合成（0 外部音频） | **MIT** | 抛竿、入水、咬钩水花、收线棘轮、水果合成、叠楼五声音阶 | ✅ 通过 |
| 核销二维码 SVG 生成器 (`qr-svg.ts`) | 原创轻量矩阵渲染实现 | **MIT** | 礼遇券离线可扫二维码卡片 | ✅ 通过 |
| 广旅官方景区与老字号 Logo | 项目内置 `apps/web-client/public/assets/logos/*.png` | **Project-Original** | 三消图块与广旅文旅品牌标识 | ✅ 通过 |

---

## 四、可视化证据索引

- `m5_verify_report.json` — 完整自动化实测原始 JSON
- `screenshots/m5_gameplay_showcase_6pack.png` — 3D 邕江钓鱼（抛竿/张力条/起鱼彩蛋）+ 水果合成 + 叠层三消 + 鼓楼叠叠乐 6 合 1 实景拼图
- `screenshots/m5_ecosystem_loop_4pack.png` — H5 沙箱 2048 + 八桂渔获图鉴 + 限定车库/滤镜 + 钱包二维码 4 合 1 拼图
- `screenshots/11_live_vehicle_livery.png` — 解锁装备「青绿山水金属漆」+「邕江渔夫草帽」主世界实景图
- `screenshots/12_voucher_redeem_h5.png` — 模拟门店 `/redeem/:code` 核销成功实拍图
- `screenshots/m01..m04_mobile_*.png` — `390×844` 移动端触屏无遮挡适配实拍图
