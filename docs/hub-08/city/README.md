# HUB-08 主城晴雨全城阶段

[实拍对照与试玩入口](index.html) · [玩家版](http://127.0.0.1:5338/?skipOnboarding=1) · [细雨](http://127.0.0.1:5348/?skipOnboarding=1&previewWeather=light-rain) · [雷雨](http://127.0.0.1:5348/?skipOnboarding=1&previewWeather=storm)

工作树 D:/dh/网上广旅/.worktrees/wt-hub-remake，分支 feat/hub-remake。保留 06、07、08 样段、10、11 的本地未提交成果。变更前本次涉及的既有文件副本放在 %TEMP%/hub08-city-20261213175917。无新增外部素材。

## 验证走法

开发链接将本机时间固定到 15 时，等约 10 秒看雨量过渡。沿铜鼓广场南侧步道东行，进西侧老友粉摊，再过街到对面檐下。向南穿过三个街段，路口恢复落雨。回到西侧风雨桥、花架和码头，观察屋面下和露天的差别。打开无预设参数的新页面可恢复服务器天气。

## 范围与限制

- worlds/world-hub-port/src/city-rain-map.ts 和 index.ts 在进城时按道路、街区、骑楼、园区和水岸几何生成 2448 × 2208 的双通道高度图。原始数据约 10.31 MiB，纹理上传后另占显存。退出主城释放。三座跨江桥按桥面高度接雨，水面低于桥面，桥下不再向水面发射雨圈。
- packages/engine-core/src/visual/weather-fx.ts 复用原有雨丝和水花批次，湿亮反光只在近处露天铺装计算，45 至 80 米渐隐。原有整体材质变暗保留。高度图每格约 33 厘米，单层静态近似，伞沿、亭顶及装饰屋檐存在误差，未模拟动态车辆、船篷、飘雨和真实排水。未逐一标定远郊山坡及所有屋顶。未修改服务端调度或其他世界的地图数据。
- apps/web-client/src/App.tsx 仅开发版解析 previewWeather。构建产物检索仅开发包 index-edukn2eW.js 包含该入口，玩家包 index-CSIJc1QX.js 无此入口。两版带同一雷雨参数实测，开发版雷雨、玩家版晴朗，服务器天气与下次切换时间保持一致。主城进入古龙山触发纹理 dispose 并解绑，返城重新绑定，未做长期显存泄漏压测。
- [高度图及绘制明细](cams.json) 包含 68 个开间内外 136 个点和桥、江面、码头、园区等 13 个点。核验高度图数据和绑定，配合 13 个机位的晴、细雨、雷雨实拍。单帧主场景绘制不累加阴影及后处理，晴天降雨层 0 次，雨天 1 次。服务器共用，远端玩家和交通会增加绘制次数。
- [真机](mobile.log) 小米 M2101K9C，Chrome 前台，393 × 763，mobile-60，细雨静止 10 秒页面帧回调约 49.54 Hz，1% Low 23.42，最长 49.25 ms。天气层可见，WebGL 上下文正常。[首轮](mobile-prior.log) 54.94 Hz，1% Low 26.07，最长 65.61 ms，早于补齐西侧步道与新增直达参数。均非持续行走或长时间热稳定测试。

## 本地重建与复测

沿用 3018 本地服务器，启动方法见上一级 README。两个预览分别在独立终端设置 VITE_API_TARGET 再运行。复测会覆盖本目录的同名数据及截图。

~~~powershell
pnpm typecheck
pnpm build --outDir .vite/city08-prod
pnpm --filter @guanglv/web-client exec vite build --mode weather-dev --outDir .vite/city08-dev
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/city08-prod --host 127.0.0.1 --port 5338 --strictPort
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/city08-dev --host 127.0.0.1 --port 5348 --strictPort
python -X utf8 docs/hub-08/city/permissions.py
python -X utf8 docs/hub-08/city/cams.py
python -X utf8 docs/hub-08/city/walk.py
node docs/hub-08/city/phone.mjs --sample
~~~

## 连续走跑与绘制

RTX 4070 Ti，Chromium 1920 × 1080 Ultra，细雨。从老友粉摊出檐，沿步道向西穿过广场至江岸，沿木栈道到码头。起点定位后连续键盘走跑，未中途传送。[最终版逐帧记录](performance.json) 361.41 米，42.26 秒，2524 帧，平均 59.72 FPS，1% Low 40.34 FPS，最长 200 ms。沿用 HUB-07 的 walk.py 口径，最慢 1% 向下取整共 25 帧。首轮 [prior.json](prior.json) 59.77 FPS，1% Low 42.64 FPS，最长 150 ms。平均 60 和低帧 50 均未达标。

| 天气 | 六个标准机位 DC | 邕江桥面 DC |
| --- | --- | --- |
| 晴朗 | 127 / 97 / 81 / 74 / 121 / 133 | 239 |
| 细雨 | 128 / 98 / 84 / 73 / 122 / 136 | 242 |
| 雷雨 | 130 / 97 / 80 / 73 / 124 / 136 | 241 |

相机实测时同服在线 4 人。风雨桥镜头单独补拍，角色在镜头后方约 3 米，避免模型遮挡。与旧样段的单客户端数据不能直接比较。类型检查、玩家和开发构建通过，Vite 仍提示存在大于 900 kB 的分块。
