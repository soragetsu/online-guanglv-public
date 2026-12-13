# GL-WORLD-02 · 外部试玩记录

2026-12-12，按负责人请求提供独立公网试玩入口。GL-WORLD-02 仍待验收。

- [镇口](http://203.195.197.182/gl-test-1212/?world=world-gulongshan&skipOnboarding=1) · [起漂码头](http://203.195.197.182/gl-test-1212/?world=world-gulongshan&skipOnboarding=1&stop=launch)
- 现有 feat/world-gulongshan 工作树，基线 8339c98，包含未提交的第二阶段与漂流修复。Vite 单独构建，资源前缀 /gl-test-1212/ 。入口 index-CxBWvaZu.js。服务器校验上传压缩包 SHA-256 为 2d2eb2cd2045fae1984025adbec70aab091870e9a34e56438b14d284ac320459。
- 没有执行主站切版。主站版本仍为 20261210-215135-8837390，健康检查、试玩 HTML、主程序返回 200。未改动后端、数据库结构或 Nginx 配置。试玩包在站点 trials/gl-test-1212-CxBWvaZu/site，当前主站版本目录下新增 gl-test-1212 符号链接。主站切换后需要重新核对试玩入口。下线时确认链接目标后仅移除该试玩链接。
- Chromium 无头环境公网直连进入[镇口](online-town.jpg)，在停车位按 F 上车、W 驶出[停车位](online-car.jpg)。[码头](online-dock.jpg)按 F 上艇后按 W，[漂流](online-raft.jpg)达到 30 米，艇速约 30.7 km/h。公网只做短程验证。
- 服务器使用 HTTP。Chrome 自动尝试 HTTPS 时出现 ERR_BLOCKED_BY_CLIENT，另一个 Chromium 运行环境成功。首次加载等待较久，未量化真实玩家设备耗时。建议优先处理 HTTPS 和首屏资源，先小范围试用。不要在试玩页输入敏感信息。
- 试玩前端与原站共用后端及浏览器站点存储，未隔离账号或存档。旧服务对 /api/canyon/visit 返回 404，不影响本次进入。旧服务未实现远端艇桨状态。请勿用此链接进行正式积分、到访统计或多人漂流验收。
- [交接文案](../gl-world-02/next-window.md) · [本地测试报告](README.md)