# 《网上广旅》v0.6 M3 差异化驾驶动力学、路面反馈与 Camera Juice 验收报告

> **专属工作树 / 分支**：`.worktrees/wt-driving-audio`（`feat/driving-audio-upgrade`）
> **验证时间**：`2026-12-10 03:32`
> **预览地址**：`http://127.0.0.1:5203/?skipOnboarding=1`（按 `F6` 或加 `&tweakpane=1` 呼出 Tweakpane 实时调参面板）

---

## 一、M0 基线 vs M3 五车型确定性 60Hz 实测对比表

| 车型 | 变速箱与定位 | 0–30s / 0–60s (M0→M3) | 极速制动距离 (M0→M3) | 等速 60-0 制动 | 最小转弯半径 (M0→M3) | 草地极速保留率 (M0→M3) | 最大俯仰角 (M0→M3) | 最大侧倾/压弯角 (M0→M3) | 减速带垂向行程 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`escooter` 小电驴** | 单速 `E` · 电驱灵动 | **0.47s** / N/A | 2.27 → **4.43 m** | **3.50 m** (50-0) | 5.62 → **4.34 m** | 100.0% → **85.0%** | 2.19° → **4.34°** | 10.31° → **-23.77°**（内倾） | 28.2 mm |
| **`convertible` 敞篷跑车** | **6 速后驱** · 钢炮漂移 | 0.67s / 0.87→**1.65s** | 10.42 → **18.98 m** | **5.01 m** | 14.55 → **7.48 m** | 100.0% → **72.2%** (-27.8%) | 2.29° → **2.32°** | 4.30° → **+2.53°**（硬悬） | 22.8 mm |
| **`suv` 越野 SUV** | **5 速四驱** · 软悬越野 | 0.87s / 1.17→**2.32s** | 7.71 → **15.08 m** | **6.35 m** | 11.28 → **9.61 m** | 100.0% → **100.0%** (0惩罚) | 2.29° → **5.57°** | 4.30° → **+8.00°**（软悬） | **65.0 mm** |
| **`taxi` 出租车** | **5 速城市** · 灵活掉头 | 1.22s / 1.27→**3.00s** | 7.21 → **10.07 m** | **5.60 m** | 9.82 → **6.21 m** | 100.0% → **79.3%** | 2.28° → **3.61°** | 4.30° → **+4.95°**（均衡） | 27.4 mm |
| **`bus` 文旅接驳车** | **4 速重车** · 气悬巡航 | 1.78s / 2.07→**4.52s** | 5.36 → **24.97 m** | **22.20 m** (4.4×跑车) | 7.84 → **12.15 m** | 95.9% → **81.2%** | 2.27° → **6.71°** | 3.99° → **+10.82°**（重气悬） | **67.9 mm** |

**M0 四大硬伤 100% 根治验证**：
1. **五项指标零重叠阶梯**：加速（`1.65s < 2.32s < 3.00s < 4.52s`，电驴 0–30 `0.47s`）、制动（`4.43m < 10.07m < 15.08m < 18.98m < 24.97m`）、转弯半径（`4.34m < 6.21m < 7.48m < 9.61m < 12.15m`）、草地保留率（`72.2% < 79.3% < 81.2% < 85.0% < 100.0%`）、侧倾/压弯角（`2.53° / 4.95° / 8.00° / 10.82° / -23.77°`）全无重叠；
2. **可控漂移 + 胎烟胎痕**：敞篷跑车 `Space + 转向` 实测稳定进入漂移（`driftTicks=129`，最大漂移角 **`43.1°`**，反打稳定辅助 `spinoutFree=true`），实时驱动 **107 枚实例化胎烟粒子** 与 **258 段地面胎痕**（总 FX 仅 2 Draw Calls）；
3. **路面联动与减速带响应**：实时识别 6 类路面（柏油 / 石板 / 砂石 / 草地 / 减速带 / 越野坡），SUV 草地极速 `92.43 km/h` 反超跑车 `84.13 km/h`，过减速带软悬行程达 `65.0 mm`；
4. **工程、性能与版权合规**：`pnpm typecheck`（7/7）与 `pnpm build` 0 报错；PC 1080p **`avg 60.0 FPS` / `1% Low 59.5 FPS`**；6 机位 **`35–100 DC`**（全 ≤ 125）；`SpatialAudit = passed`（0 违规）；0 PageError；新增依赖 `tweakpane@4.0.5`（**MIT** 协议）。

---

## 二、公共入口最小挂载点清单（供 M6 联调参考）

- 业务代码严格隔离在 M3/M4 领地：`packages/engine-core/src/{handling-profiles.ts,vehicle-effects.ts,vehicle-tweakpane.ts,vehicle.ts}`、`packages/shared-protocol/src/input.ts`、`packages/ui-hud/src/components/SpeedometerHud.tsx`；**零改动 `worlds/*` 与 `apps/web-client/src/App.tsx`**。
- 公共入口 [engine.ts](../../packages/engine-core/src/engine.ts) 仅新增 4 处最小挂钩：`vehicleEffects` 场景挂载/更新/销毁、`vehicleTweakpane` (`F6` / `?tweakpane=1`) 开关与同步、`veh.updateChaseCamera` 透传 `inputState.boost`。

---

## 三、本目录验收产物索引

- `m0_vs_m3_physics.png` — M0 vs M3 六维物理指标对比柱状图
- `m3_gear_rpm_curves.png` — 5 车多速变速箱 RPM 攀升/红线换挡跌落曲线
- `screenshots/m3_driving_showcase.png` — 跑车漂移胎烟胎痕 / 电驴 `-24°` 内倾 / SUV 草地越野 / 大巴刹车尾灯 + Tweakpane (`F6`) 2×2 实测拼图
- `m3_dynamics_report.json` — M3 专项动力学/漂移/Tweakpane 实测 JSON
- `physics_summary.json` / `physics_replay.csv` / `physics_comparison.png` — M0 同款脚本复跑全量数据
- `render_diagnostics.json` — 渲染/FPS/Draw Calls/SpatialAudit 报告
