# HUB-10 八桂行旅 · 电脑漫游样段

2026-12-13，.worktrees/wt-hub-remake，feat/hub-remake。接力 HUB-06、07、08 未提交成果，保留原修改。本轮未提交、未合并、未推送、未发布。

[实机图集](index.html) · [玩家版](http://127.0.0.1:5320/?skipOnboarding=1) · [开发版](http://127.0.0.1:5321/?skipOnboarding=1)

## 本轮文件

- apps/web-client/src/CityGuide.tsx 新增铜鼓小地图、地点题字、导览图与方向提示。路网来自 circulation，目的地采用主城出生点与地标步行落点。街区底色示意，箭头以镜头朝向为准。步道附近到骑楼和北码头有转弯提示，其余按直线方位引导，尚无全城绕障寻路。
- 同目录 CityWalk.tsx、CityWalk.css 整合游单与桌面布局，App.tsx 接入地图输入冻结、护照与拍照。
- packages/ui-hud/src/components/HudOverlay.tsx 切换桌面漫游与原工具栏。H 显示相机工具，回车下载，Esc 返回。界面收起后通过更多功能访问换装、小游戏、开发天气面板等。紧凑视口继续采用 mobileUi.isCompactViewport，保留抽屉、摇杆与动作键，交 HUB-11 对接。驾驶与其他世界沿用原界面。
- docs/hub-10 下为实机、复测脚本与记录。主目录只更新总任务书的 HUB-10。

## 启动与复测

在该工作树根目录执行。沿用 HUB-08 的 3018 服务，若未启动参见 ../hub-08/README.md。两个预览各用独立终端。

```powershell
pnpm typecheck
pnpm build --outDir .vite/hub10-prod
pnpm --filter @guanglv/web-client exec vite build --mode weather-dev --outDir .vite/hub10-dev
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/hub10-prod --host 127.0.0.1 --port 5320 --strictPort
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/hub10-dev --host 127.0.0.1 --port 5321 --strictPort
python docs/hub-10/test.py prod
python docs/hub-10/test.py
```

脚本会更新同名实机截图。玩家版 index-DLi3tXQo.js，开发版 index-D2Ca_Ew-.js。类型检查和双构建通过，仍有分块超过 900 kB 的提示。实测按 M、Esc、再次选点、P 净屏、回车下载、H 工具、Esc 恢复目标。玩家版无引擎调试入口，时间天气按钮禁用。横屏仅检查 844×390 浏览器视口，未测真机。

开发版单人 Chromium 1920×1080 Ultra。广场向东到 x=143.93，向北至 z=8.33，全程键盘步行，未传送，触发老友粉摊题字并自动消退。32.88 秒均值 59.85 FPS，1% Low 47.24，最长 66.6 ms。重载后晴天 15 时六标准机位，单帧无阴影 DC 123/97/81/74/121/125，空间违规 0。早期样段从夜景切回白天直接测得 132/105/79/72/123/133，切换后超限原因未定位。持续 60 FPS、低帧 50 和动态场景预算仍需跟进。全量 UI 另行交付。
