# 《网上广旅》（Online Guanglv）项目总架构与工程规范

> **交接文档用途**：供新窗口 / 团队成员 / 并行 AI Agent 快速对齐全部已拍板的技术栈、世界拓扑、美术资产策略、隧道无缝转场机制、Git Worktree 协作流及 15 天冲刺目标，直接进入底座搭建阶段。

---

## 一、项目核心背景与目标约束

- **对标标杆**：抖音爆火 Web 3D 开放世界《网上南宁》（`nanningol.com`，Vite + Three.js + Low-Poly 卡通描边 + 多人联机 + 拍照打卡 + 本土联动）。
- **核心目标**：冲击**广西旅游发展集团（广旅集团）大赛特等奖（唯一名额 / 税后 5 万元 / 宁缺毋滥）**。
- **团队与周期**：**2 人 + 多 AI 并行开发**；截止日期 **2026 年 12 月 25 日前**（约 15 天冲刺）。
- **终端优先级**：**PC 浏览器为主**（键鼠 60FPS），**兼顾手机端**（自动触控摇杆 + 自适应画质/DPR，确保微信浏览器可打开游玩）。
- **已有官方资源**：可获取广旅旗下景区**实景航拍图**与**官方 Logo**；比赛期间暂未获取“一键游广西”生产接口权限，但要求**用 Mock 完整跑通商业闭环并预留标准 API 对接层**，被集团采纳后即可无缝切入生产。

---

## 二、已拍板的世界拓扑与核心体验设计

### 1. 世界观拓扑：**轻量出发枢纽 + 平等产业世界网（Peer World Graph）**
- **战略原则**：广旅的核心价值是旗下实体景区、酒店与康养产业。因此**初始枢纽不抢戏**，所有广旅产业项目都是**平等的一级主角世界（First-Class Worlds）**——每个世界自带**自由漫游观景空间 + 产业核心特色玩法 + 跨世界高速出口**。
- **初始出发世界（广旅环桂出发港）**：约 `500m × 500m` 适中体量，包含广旅品牌广场、官方 Logo 地标、航拍宣传巨幕、载具提车与试驾环道、多人同屏碰面与拍照区，以及通往各产业世界的**真实高速公路龙门架分叉口**（路牌由注册表自动生成）。
- **平等产业世界（具体名单待定，按标准插槽随时挂载）**：
  - 备选参考：古龙山（三峡三洞暗河漂流）、猫儿山（华南之巅高山跑酷）、南宁饭店（八桂厨神做饭）、丹炉山（峡道飞车卡丁车）等。
  - **25 号冲刺交付策略**：底座按“无限扩展”设计，交付物保底完成 **1 个广旅出发港 + 至少 2 个不同品类的完整示范产业世界**（如 1 个载具/竞速/漂流类 + 1 个轻量交互/经营/跑酷类），有余力冲 3–4 个，同时在高速路牌/地图上保留未来生态扩展口。

### 2. 跨世界转场机制：**真实感“开车钻隧道”无缝异步加载（Diegetic Tunnel Corridor）**
- **拒绝科幻传送门**：采用真实高速/山体隧道驾驶掩盖后台世界切换加载。
- **完整链路**：
  1. 玩家在当前世界驾驶载具驶向绿色高速指路牌并冲入隧道口触发器；
  2. 引擎切入极轻量的 **无限循环隧道微场景（< 500 面 / 200KB）**，车辆进入自动巡航（车灯照亮隧道壁、灯光后退、支持微调方向与鸣笛）；
  3. 屏幕下方浮现**车载中控导航播报条**（展示目的地真实航拍图、景点介绍、距出口距离）；
  4. **后台异步并行执行**：`currentWorld.unmount()`（彻底释放旧场景显存与物理世界）→ `nextWorld.preload()`（Worker 解码 `.glb` + 分帧挂载，避免主线程卡死）→ Colyseus 房间迁移；
  5. 加载完成后生成隧道出口光圈 → 车辆驶出瞬间触发 **0.4 秒自然日光过曝（Bloom Fade）** → 顺滑开进目标产业世界的迎宾大道。
- **扩展转场协议（`ITransitionDriver`）**：默认提供 `highway-tunnel`（高速隧道），预留 `mountain-tunnel`（喀斯特山洞）、`hotel-driveway`（酒店大堂）、`aerial-express`（电子地图直达的航拍飞越动画）。

---

## 三、最终锁定技术栈

| 层级 | 锁定方案 | 关键原因 |
| :--- | :--- | :--- |
| **工程管理** | **pnpm Monorepo + TypeScript 5 + Vite** | 强类型契约隔离，天然适配 Git Worktree + 多 AI 并行开发 |
| **3D 渲染核心** | **原生 Three.js** | 性能可控、AI 代码准确率最高、不限制各子世界实现自由度 |
| **UI 覆盖层** | **React 19 + Tailwind CSS + Zustand** | 登录页、车载导航/一键游地图、拍照水印、虚拟摇杆、核销 H5 与数据看板 |
| **物理引擎** | **Rapier3D WASM (`@dimforge/rapier3d-compat`)** | 支持射线载具、角色控制器、触发器；每个世界独立实例，切换世界 100% 干净销毁 |
| **多人联机 & 后端** | **Colyseus (WebSocket) + Fastify + SQLite (Drizzle ORM)** | 前后端共享 TS 协议；支持大厅房 + 子世界房无缝切换；单台 4C8G 稳撑 300+ 在线；ORM 后续可一键切 PostgreSQL |
| **资产压缩规范** | **glTF 2.0 (`.glb`) + Draco + KTX2** | 压缩体积 75%+，单世界预算 ≤ 10MB、Draw Calls ≤ 120、同屏面数 ≤ 15 万 |
| **部署架构** | **Docker Compose + Nginx/Caddy (HTTPS/WSS) + OSS/COS CDN** | 静态资源与 `.glb` 走 CDN，业务服只跑信令与 API，半天可上线 |

---

## 四、美术风格与公共 3D 资产复用标准（零版权风险）

### 1. 美术风格：**清透 Low-Poly + 统一赛璐璐光影（Toon Style）**
- 底座内置 **`StyleUnifier`（一键风格统一管道）**：所有外部模型加载后自动执行色板映射（广旅青绿山水色板）、三阶卡通光照（Toon Ramp，**预编译共享材质，切换世界零 Shader 编译卡顿**）、柔和描边、远景高度雾与 `1 单位 = 1 米` 尺度校准。

### 2. “7 : 2 : 1” 零版权风险资产采购策略
- **70% CC0 免费商用现成 3D 资产**：
  - **Kenney.nl (CC0)**：`Car Kit` / `Racing Kit` / `City Kit (Roads & Commercial)` / `Nature Kit` / `Watercraft Pack` / `Food Kit` / `Furniture Kit`
  - **Quaternius (CC0)**：`Ultimate Modular Characters` / `Universal Animation Library` / `Stylized Nature MegaKit`
  - **Mixamo (免费)**：角色跑步、跳跃、攀爬、挥手、驾驶、拍照 Pose 动画
  - **Poly Haven / Kenney Audio / Pixabay**：HDRI 天空、UI 与环境音效、轻快 BGM
- **20% Three.js 程序化生成**：噪声/高度图生成喀斯特连绵山峰、`InstancedMesh` 批量植被、样条曲线（`CatmullRomCurve3`）自动铺路与河道。
- **10% 广旅专属高辨识度地标**：利用**真实景区航拍图 + 腾讯混元 3D / Tripo3D** 生成地标粗模 → Blender 减面至 3,000 面以内 → 贴上**官方高清 Logo、景区文字牌坊与航拍宣传灯箱**。

---

## 五、Monorepo 目录结构与插件契约

```text
online-guanglv/
├── ARCHITECTURE.md               # 本架构总纲
├── pnpm-workspace.yaml
├── packages/
│   ├── shared-protocol/          # 【核心契约】IWorldModule、WorldMeta、TransitionConfig、联机 Schema、一键游桥接协议
│   ├── engine-core/              # 【万能薄底座】渲染器、StyleUnifier、Rapier3D 封装、InputManager(PC+手机)、载具/角色基类、隧道转场引擎
│   ├── asset-kit/                # 统一色板、CC0 公共资产管理、广旅 Logo & 航拍图资源清单、音频管理器
│   └── ui-hud/                   # 启动与评委免密入口、车载导航/一键游地图、拍照水印明信片、虚拟摇杆、模拟核销 H5
├── worlds/                       # 【平等世界插槽 — 完美映射 Git Worktree 并行开发！】
│   ├── registry.ts               # 世界总注册表（新增 1 条记录 -> 自动生成高速路牌/地图/房间/护照）
│   ├── _template/                # 标准空白世界脚手架（带入口隧道、可驾车场地、出口高速口，复制即开发）
│   ├── world-hub-port/           # 第一个世界：广旅环桂出发港（品牌广场 + 选车 + 高速分流口）
│   └── world-demo-*/             # 各广旅产业世界（后续通过 worktree 分支并行接入）
├── apps/
│   ├── web-client/               # 主前端应用（装配底座 + 懒加载 worlds/* + 路由）
│   ├── world-sandbox/            # 单世界独立调试沙盒（pnpm dev:world <id> 秒开单世界调试）
│   └── game-server/              # Colyseus 多人联机 + Fastify REST + Mock 一键游中台 + /admin 评委数据驾驶舱
└── deploy/                       # Docker Compose + Nginx/Caddy 配置 + 资产压缩脚本
```

### 核心业务闭环：`GuanglvBridgeAdapter`（Mock-to-Real）
- 比赛期间 `BRIDGE_MODE=mock`：跑通**游客/评委免密进入 → 探索护照打卡盖章 → 广旅积分 → 签发真实可扫码的模拟电子券 → 手机扫码打开高仿真核销承接 H5 → `/admin` 实时数智运营看板**。
- 集团采纳后切换 `BRIDGE_MODE=yijianyou`：通过环境变量配置一键游 OAuth、积分与卡券核销 API，零改动业务代码接入生产。

---

## 六、Git Worktree 并行开发规范（给 2 人 + 多 AI 窗口）

> **最高协作铁律（同步见根目录 `AGENTS.md`）**：
> 1. **严禁直接在 `main` 主工作区开发新功能**：所有功能、优化与实验改动均须在 `.worktrees/<工作树名>` 的独立分支（`feat/*` / `fix/*`）上进行；
> 2. **先方案后动手**：中大型改动必须先提交方案获项目负责人确认后再开工；
> 3. **未验收绝对禁止合并**：工作树完成后仅限在自身分支提交与独立预览自测；**未经项目负责人明确验收通过前，严禁将任何分支合并回 `main`、严禁推送 `main`、严禁执行线上部署**！

推荐目录布局（全部收纳于主项目 `.worktrees/` 内，并已通过 `.gitignore`、`pnpm-workspace.yaml` 与 Vite `watch.ignored` 彻底隔离）：
```text
D:\dh\网上广旅\
├── (主工作区)                  # main 分支：仅维护底座封版、准则同步、验收后合并集成与部署
└── .worktrees\
    ├── wt-hub\                # feat/world-hub-port：主世界场景与交互充实
    ├── wt-world-a\            # feat/world-a：AI/成员 A 专攻产业世界 A
    └── wt-world-b\            # feat/world-b：AI/成员 B 专攻产业世界 B
```

常用命令参考：
```powershell
# 1. 在 D:\dh\网上广旅 创建并行工作树（全部收纳于 .worktrees/）：
git worktree add .worktrees/wt-hub -b feat/world-hub-port
git worktree add .worktrees/wt-world-a -b feat/world-a
git worktree add .worktrees/wt-world-b -b feat/world-b

# 2. 每个工作树只修改自身负责的模块范围，严禁私自跨线修改无关模块
# 3. 完成后仅在各自工作树分支提交并交付预览，待项目负责人明确验收通过后，再统一合并回 main 并同步各工作树
```
