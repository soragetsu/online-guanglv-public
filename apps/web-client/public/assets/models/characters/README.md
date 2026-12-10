# 《网上广旅》v0.7 模块化角色资产清单（SPDX: CC0-1.0）

本目录存放《网上广旅》v0.7 模块化人形角色与挂件系统的全部 `.glb` 模型资产。全部外部资产均严格核验为 **CC0 1.0 Universal (Public Domain)**，无任何 GPL、CC-BY-NC 或第三方商业同人 IP 风险。

## 一、资产目录结构

- `base/`：男女标准 62 骨骼 Humanoid 素体基底（含标准化 8 组核心动画：`idle` / `walk` / `sprint` / `jump` / `sit` / `drive` / `wave` / `cheer`，以及默认穿搭与胸背蒙皮品牌广告槽位 `mat_ad_logo_slot_front` / `mat_ad_logo_slot_back`）
  - `base/male-base.glb`（源自 Quaternius *Ultimate Modular Men Pack* — `Casual Character`）
  - `base/female-base.glb`（源自 Quaternius *Ultimate Modular Women Pack* — `Casual`）
- `parts/`：零冗余动画的模块化骨骼蒙皮部件（仅保留单部件 `SkinnedMesh` 与 62 骨骼绑定信息，换装时共享主骨架骨骼实例）
  - `parts/hair/*.glb`（男 5 款 / 女 4 款发型与头模）
  - `parts/tops/*.glb`（男 5 款 / 女 5 款独立版型上衣，含 `female-top-cloak.glb` 交领披肩礼装；内嵌精确蒙皮权重品牌印花槽位及材质角色标签 `guanglvRole: primary / skin / neutral`）
  - `parts/bottoms/*.glb`（男 4 款 / 女 4 款下装）
  - `parts/shoes/*.glb`（男 4 款 / 女 4 款鞋履）
- `accessories/`：3D 骨骼刚体挂件
  - `accessories/pack-travel.glb`（源自 Quaternius *Backpack*，CC0 1.0）
  - `accessories/glasses-cool.glb`（源自 iPoly3D *Glasses*，CC0 1.0）
- `presets/`：供总部港 25 名分街区 NPC 复用的轻量化整模预设（仅保留 `idle` / `walk` / `wave` 3 组动画，严格控制显存与 Draw Calls）
  - `presets/npc-male-{casual,hoodie,adventurer,farmer,business,worker}.glb`
  - `presets/npc-female-{casual,formal,adventurer,punk}.glb`

## 二、SPDX 版权溯源表

| 文件集合 | 原作者 | 原始资产包 / 名称 | 来源链接 | SPDX 协议 |
| :--- | :--- | :--- | :--- | :--- |
| `base/male-base.glb`, `parts/*/male-*.glb`, `presets/npc-male-*.glb` | Quaternius | Ultimate Modular Men Pack (`Casual`, `Hoodie`, `Adventurer`, `Beach`, `Farmer`, `Business`, `Worker`, `Punk`) | https://quaternius.com/packs/ultimatemodularcharacters.html / https://poly.pizza/bundle/Ultimate-Modular-Men-Pack-ZiH8muWqwQ | `CC0-1.0` |
| `base/female-base.glb`, `parts/*/female-*.glb`, `presets/npc-female-*.glb` | Quaternius | Ultimate Modular Women Pack (`Casual`, `Formal`, `Adventurer`, `Punk`, `Medieval`) | https://quaternius.com/packs/ultimatemodularwomen.html / https://poly.pizza/bundle/Ultimate-Modular-Women-Pack-aCBDXDdTNN | `CC0-1.0` |
| `accessories/pack-travel.glb` | Quaternius | Backpack | https://poly.pizza (Resource `0d29cdc2-0baf-4bf7-835f-075b34c70b61`) | `CC0-1.0` |
| `accessories/glasses-cool.glb` | iPoly3D | Glasses | https://poly.pizza (Resource `03bbb311-4de2-4a0c-93ba-e478141d5310`) | `CC0-1.0` |

## 三、二次标准化处理说明

所有 `.glb` 均通过工程脚本完成以下标准化预处理（未改动原始几何版权属性）：
1. 剔除与文旅场景无关的战斗/射击动画，统一重命名动画剪辑为 `idle` / `walk` / `sprint` / `jump` / `drive` / `wave` / `cheer`。
2. 修正原始 FBX→GLB 转换遗留的全局高金属度伪影（衣物/皮肤/毛发统一规范为 `metallicFactor = 0.0`、`roughnessFactor = 0.74–0.82`，金属饰件保留 `metallicFactor = 0.72`），与《网上广旅》v0.6 PBR + IBL 光照管线自然融合。
3. 在每个材质的 `extras.guanglvRole` 标注语义角色（`skin` / `eye` / `hair` / `primary` / `accent` / `bottom` / `shoes` / `neutral`），供运行时装配器精确分区着色。
