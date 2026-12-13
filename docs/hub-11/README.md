# HUB-11 八桂行旅移动端

2026-12-13，feat/hub-remake，基线 90d1a99，沿用此前未提交工作。仅本地测试。HUB-10 独立试玩与此构建分开。

## 复测

在工作树使用现有本地后端 3018。以下两条启动命令各用一个终端，分别设置 VITE_API_TARGET。玩家版入口 index-QlKzYDro.js，开发版包含调试接口。

    pnpm typecheck
    pnpm --filter @guanglv/web-client exec vite build --outDir .vite/hub11-prod
    $env:VITE_API_TARGET='http://127.0.0.1:3018'
    pnpm --filter @guanglv/web-client exec vite preview --outDir .vite/hub11-prod --host 127.0.0.1 --port 5325 --strictPort
    $env:VITE_API_TARGET='http://127.0.0.1:3018'
    pnpm --filter @guanglv/web-client exec vite --host 127.0.0.1 --port 5324 --strictPort

Python Playwright Chromium 依次运行，会覆盖同名截图。打开 index.html 查看图集。

    python docs/hub-11/layout.py
    python docs/hub-11/perf.py
    python docs/hub-11/player.py

## 结果

- 844×390、390×844、568×320 模拟。地图 10 点、滚动选择西岸营地、启动与取消引路、摄影及退出、游章进入广旅展厅地图、横竖屏切换通过。游乐在菜单内。主城不再显示遮挡快捷键的横屏与安装提示。
- 开发环境 mobile-60，晴天 15 时，出生点关闭阴影重置计数后单次绘制 137 DC。摇杆前推约 10 秒，距铜鼓广场 68 米，602 帧平均 60.00 FPS，最慢 1% 帧均时折算 59.52，最长 16.8 ms。调试定位到车旁，触控上车、踏板加速读数 27 km/h、竖屏下车，摄影触发 PNG 下载。
- 玩家构建通过，仍有大分块警告。电脑独立页面 1920×1080 默认画质，地图开关后按 W 600 帧平均 60.00 FPS，1% Low 59.52，最长 16.8 ms。各项均为单客户端 requestAnimationFrame 时间戳短测，不能推断真机、持续高负载或多人表现。未测刘海屏安全区、长时显存与实际手机浏览器下载。

## 真机入口（2026-12-13 补测）
后续真机测试直接运行 node docs/hub-11/mi11/start.mjs，见[前台启动与真机问题](mi11/README.md)。
2026-12-13 横屏步行与驾驶布局已验收。最新本地玩家入口 index-DY0Kn2Vl.js。以[正式组件复测](mi11/README.md)为准，旧入口与截图仅用于历史对比。
