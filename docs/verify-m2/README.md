# 《网上广旅》v0.6 M2 主世界空间密度重构与活城烟火气 · 验收档案

- **工作树 / 分支**：`.worktrees/wt-hub` (`feat/world-hub-port`)
- **独立预览命令**：`cd D:\dh\网上广旅\.worktrees\wt-hub; pnpm --filter @guanglv/web-client dev -- --port 5202 --strictPort --host 127.0.0.1`
- **独立访问地址**：`http://127.0.0.1:5202/?skipOnboarding=1`
- **零越界范围**：业务代码 100% 隔离于 `worlds/world-hub-port/src/*`，未触碰 `packages/*` 或 `apps/*`

## 一、核心客观实测指标

| 指标 | M2 实测结果 | 验收标准 | 结论 |
| :--- | :--- | :--- | :---: |
| `SpatialAudit` | `passed = true`（`0` 违规 / `100%` 碰撞体覆盖） | `passed === true` / 0 穿模 | ✅ |
| PC 1080p 帧率 | `avg 60.3 FPS` / `1% Low 59.5 FPS` (`p50=16.7ms / p99=16.8ms`) | ≥ 60 FPS | ✅ |
| 6 机位 Draw Calls | `59–115 DC` (`cam01=113 / cam02=89 / cam03=67 / cam04=59 / cam05=115 / cam06=113`) | 严格预算内 (≤ 125 DC) | ✅ |
| NPC 数量与分布 | **25 名**（广场 6 / 骑楼 6 / 邕江码头 4 / 西侧文旅园 4 / 西岸 5） | 22–28 名 | ✅ |
| 鸣笛微反馈 | 实测 `KeyH` 鸣笛触发邻近 **7 名 NPC** 即时转身/侧身/挥手与气泡回应 | 鸣笛响应正常 | ✅ |
| `[F]` 交互节点 | **11 个**（含新增 8 个地标/活动点，100% 近距探测通过，预留 M5 `miniGameSlot`） | 全部标准 `[F]` 注册 | ✅ |
| 工程与稳定性 | `pnpm typecheck` (7/7) & `pnpm build` 0 报错；0 PageError / 0 Asset 404 | 0 报错 | ✅ |

## 二、对比与取证产物

- M0 vs M2 同机位对比拼图：[screenshots/m0_vs_m2_before_after.png](screenshots/m0_vs_m2_before_after.png)
- M2 四大重点区域精选拼图：[screenshots/m2_spotlights_2x2.png](screenshots/m2_spotlights_2x2.png)
- 4 处体验反馈精修近景复核拼图：[screenshots/m2_bugfix_4pack.png](screenshots/m2_bugfix_4pack.png)
- 完整自动化数据报告：[verify_report.json](verify_report.json)
- 可一键复跑验收脚本：`scripts/verify-m2/run_m2_verify.py`
