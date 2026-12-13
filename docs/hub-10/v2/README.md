# HUB-10 八桂行旅第二版

2026-12-13，工作树 D:/dh/网上广旅/.worktrees/wt-hub-remake，feat/hub-remake。保留 HUB-06、07、08 和 HUB-10 初版未提交成果。接手前补丁与 CityGuide.tsx 位于 %TEMP%/hub10-v2-20261213155729。本轮未提交、合并、推送或发布。主工作区仅同步总任务书。

[实机与旧版对照](index.html) · [玩家版](http://127.0.0.1:5322/?skipOnboarding=1) · [开发版](http://127.0.0.1:5323/?skipOnboarding=1)

## 操作

- 电脑端按 P 直接打开摄影工具，H 切换净屏，回车或快门保存，Esc 退出。WASD 移动，E/Q 升降，拖动转向，滚轮变焦。光圈与追焦需要后处理画质，直出模式隐藏该功能。焦距按 24 毫米画幅高度换算，光圈为景深模拟。相册按浏览器和玩家分别保存最近 12 张，切换预览端口不共享。明信片含地点、时间和邮戳，原幅与宽幅不带水印。
- M 打开导览图，可选 10 处，缩放以所选地标为中心。广场到骑楼、北码头等路段按转弯点引路，其他位置主要是方位提示，不提供全城自动避障。街区建筑插画仅供辨识，路网、标点、玩家、方向和距离读取场景数据。
- 游章打开护照，主城步行时点对应印章的地图查看。菜单可切大字和精简显示，进入换装、游乐、联机互动与景区切换。移动端沿用现有触控和摄影组件，由 HUB-11 继续。

## 文件

- apps/web-client/src 下 App.tsx、CityGuide.tsx、CityWalk.tsx、Travel.css，负责相机接线、导览、游单与界面样式。travel-art.png、travel-blocks.png 为本轮生成的原创旅游插图和街区纹理，无第三方下载素材。两个 PNG 合计约 7.16 MB，地图打开后才挂载插图，弱网首次加载需跟踪。
- packages/ui-hud/src 下 studio.ts、postcard-composer.ts、index.ts、store.ts 与 components 下 StudioPanel、PostcardOverlay、HudOverlay、WalletPassportModal、AvatarWardrobeModal、SpeedometerHud、CarNavBar、TunnelNavBanner。
- packages/engine-core/src/photo-camera.ts、visual/render-pipeline.ts 处理倾斜和景深。worlds/world-hub-port/src/npc-crowd.ts 调整对白显示尺寸、颜色与摄影隐藏，不改行为。
- docs/hub-10/v2 下为实机图、导出样张、复测脚本与说明。原 docs/hub-10 的图集保留。

## 复测

在上述工作树执行。沿用 3018 本机服务器，如未启动请按 ../../hub-08/README.md 启动。两个预览分别用独立终端。

```powershell
pnpm typecheck
pnpm build --outDir .vite/hub10v2-prod
pnpm --filter @guanglv/web-client exec vite build --mode weather-dev --outDir .vite/hub10v2-dev
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/hub10v2-prod --host 127.0.0.1 --port 5322 --strictPort
$env:VITE_API_TARGET='http://127.0.0.1:3018'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/hub10v2-dev --host 127.0.0.1 --port 5323 --strictPort
python docs/hub-10/v2/verify.py
python docs/hub-10/v2/verify.py prod
python docs/hub-10/v2/walk.py
python docs/hub-10/v2/review.py
```

脚本使用 Python Playwright Chromium，会更新同名截图。玩家入口 index-BPk-tsPi.js，开发入口 index-CGziqwO4.js。类型与双构建通过，Vite 仍提示分块超 900 kB。日夜桌面实机、护照到地图、摄影工具、构图、动作、滤镜、1920×803 导出、净屏、退出、换装入口、接驳车去古龙山再返城均已检查。34 mm 对应垂直视场角 38.88°，倾斜 8°，光圈 2 时散景系数 2.5。退出后景深实例置空、倾斜归零。玩家版无开发引擎入口且天气只读。移动仅 844×390 视口检查，无真机测试。

单客户端 1920×1080 Ultra，晴天 15 时。广场步行至老友粉摊 32.88 秒，平均 59.85 FPS，最慢 1% 帧均时换算 47.24 FPS，最长 50.1 ms。重载后六标准机位关闭阴影单帧绘制 123/97/81/74/121/125，空间违规 0。持续 60 和低帧 50 未达标。数据仅代表漫游，未覆盖摄影性能、多人压力及长期显存。初版切换后 133 DC 未据此判定解决。
