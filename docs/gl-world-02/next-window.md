# 古龙山 · 下一窗口任务

请在《网上广旅》已有工作树 D:\dh\网上广旅\.worktrees\wt-world-gulongshan、分支 feat/world-gulongshan 继续。只用简体中文。先读 AGENTS.md、主工作区 docs/v0.6-master-taskbook.md、当前树 docs/gl-world-02/README.md、docs/verify-gl-world-02/README.md、docs/gulongshan-tongling-world-plan.md 和现有实现。

当前 HEAD 8339c98，第二阶段和漂流修复尚在工作区。先核对 git status、git diff 和所有未跟踪文件，原样备份。尤其保护 scripts/gl_check.py 与 worlds/world-gulongshan/src/rafting-controller.ts，禁止清理、覆盖或还原。不要重建工作树。主工作区只同步任务书。GL-WORLD-02 仍为待验收，不得自行标记通过。未经明确授权不得合并、推送、部署、重启服务或修改线上数据。

本地 http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1
公网 http://203.195.197.182/gl-test-1212/?world=world-gulongshan&skipOnboarding=1
两者追加 &stop=launch 可直达码头。公网为独立试玩前端，首页仍为主线。旧后端未包含到访统计及远端艇桨状态，不要把本地四端结果当成公网结果。后续主站切版可能导致试玩路径失效。

第一步做第二阶段试玩复盘。收集首访找车、出停车场、双向行车、桥下步行、码头登艇、下艇取车的反馈。记录设备、画质、位置、操作与截图。优先查 HTTP 访问兼容、首次加载、正向回镇 (126,112) 的 59.2 毫秒长帧、漂流低帧波动及中巴短环偏离。按需要提出独立测试后端及 HTTPS 方案。保留原版试玩链接，不直接改线上。区分程序缺陷和美术改进。

下一阶段建议以 2.4 公里漂流为主。先实走现有 668.56 米、两段暗河、天光地下湖及两岸自驾线。提交总平面、纵剖面、分段里程和高差、河道与桥隧相交检查、玩法节奏、落水与取车回路、后续通灵瀑布及双人同艇接口、性能预算和验收标准。先做一段可玩的新增河道验证空间和帧时，再扩展。当前路线的水门、稳船、停泊、洞口相机过渡和插值连续性必须保留。

本轮先给问题优先级、实景证据及完整方案，等我明确确认再改业务代码。执行前按 AGENTS.md 在总任务书认领新任务。开发中每批实机检查，使用 scripts/gl_drive.py 与 scripts/gl_check.py 复测。验收交付截图、路线录像、1080p 平均 FPS、1% Low、长帧、完整帧绘制调用、切换释放与未测项。