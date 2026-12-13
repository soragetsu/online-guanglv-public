# HUB-09 骑楼一日

[实拍与试玩](index.html) · [玩家](http://127.0.0.1:5339/?skipOnboarding=1) · [晴天](http://127.0.0.1:5349/?skipOnboarding=1&previewWeather=clear) · [细雨](http://127.0.0.1:5349/?skipOnboarding=1&previewWeather=light-rain)

工作树 D:\dh\网上广旅\.worktrees\wt-hub-remake，分支 feat/hub-remake，基线 90d1a99。保留原有 HUB-06 至 11 改动，开发前 443 个文件逐字节核对，备份 D:\dh\hub09-before-20261213.zip。未提交、未合并、未发布。

## 改动

- worlds/world-hub-port/src/market-life.ts 新增三摊营业牌、顾客排队与占座、餐具和骨骼姿态、檐下避雨、过街判断。老友粉 6 至 24 时，六堡茶 7 至 22 时，酸嘢 9 至 24 时。按游戏时间，收摊保留游单和小游戏。营业时间为玩法设定。
- 同目录 npc-crowd.ts 调整摊主站位与行人动画，增加过街行人、可见性和诊断数据。index.ts 接入环境、蒸汽与交通。ai-traffic.ts 在骑楼斑马线礼让，雨天减速。
- 复用现有接驳车、景区入口、场景和角色，不增加外部素材。接驳车保留玩家驾驶，未增设自动公交班线。骑楼生活为客户端模拟，各端不保证动作同步。避雨覆盖三名食客和一名过街游客，未改造全城其他行人。餐具随动作近似定位。玩家靠近用餐凳时顾客让座，未做跨端座位锁。

## 本地复现

在工作树根目录使用 PowerShell，沿用本机 3018 服务，两个预览命令分终端执行。构建使用独立目录，避免覆盖旧版。

~~~powershell
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm typecheck
pnpm build --outDir .vite/hub09-prod
pnpm --filter @guanglv/web-client exec vite build --mode weather-dev --outDir dist-hub09-dev
Set-Content apps/web-client/dist-hub09-dev/.gitignore '*'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/hub09-prod --host 127.0.0.1 --port 5339 --strictPort
pnpm --filter @guanglv/web-client exec vite preview --outDir dist-hub09-dev --host 127.0.0.1 --port 5349 --strictPort
~~~

## 2026-12-13 自测

- 全仓类型检查、玩家及天气开发构建通过。保留 Vite 大包提示。最终玩家 index-C7uwlhT0.js，开发 index-mL_Lk5Sh.js。cycle.py 在最终开发版以 30 Hz 运行 330 秒逻辑，每 3 步抽样一次。三摊均有人用餐，同凳重叠 0，檐下 4/4，凌晨收摊与复业各 3/3。最终玩家版验证开发对象未开放，游单可到老友粉摊。最终近景见 sit.jpg。
- 下调并外移营业牌前的开发版 index-CS313A2i.js 用于以下录像、路线及性能采样。life.py film 输出 market.webm。routes.py 通过游单定位并按 F，老友粉三消、酸嘢合成、六堡茶盖章、接驳车 100 米和古龙山往返 5/5。测试用传送定位车辆起点和景区门前，返程调用世界切换。骑楼街沿 Z 轴直行，纵向 6 米内共 939 个行人帧样本，过街者 45 个，最小横距 6.70 米，横距小于 1.8 米为 0。不是任意车速、急转和闯行保证。进城与返城空间审计违规均为 0。
- perf.py，RTX 4070 Ti，Chromium 1080p Ultra，老友粉摊外静止，各 12 秒，按页面帧间隔统计。晴天、细雨、增加同机第二个测试客户端后细雨均 60.00 FPS，最慢 1% 均 59.52，最长 16.8 ms。关闭阴影单次直绘各 100、102、113 次，不含后处理。原服已有一个其他远端，新增测试端后双方各见 2 个远端，关闭后回到 1。未覆盖全城移动长测、不同设备实联。小米 M2101K9C 已连接，安全锁屏，未取得本版真机数据。
