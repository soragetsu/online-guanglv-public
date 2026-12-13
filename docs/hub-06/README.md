# HUB-06　铜鼓广场至骑楼老街

2026-12-13 · [本地试玩](http://127.0.0.1:5310/?skipOnboarding=1) · [画面对照](index.html) · [连续录像](after/film.webm) · [采样汇总](summary.json)

## 体验路线

自然出生后向右转，沿铜鼓嵌片向东走，经过展车出口与斑马线。见三街两巷店招左转，顺骑楼外侧北行，靠近老友粉摊按 F。录像含加载及互动。独立重录步行段约 188.0 米，含转向共 34.13 秒，平均 59.53 FPS。脚本用引擎输入接口转向，以 W 步行，途中未改坐标。改前 x≈143.9 米处直行被停放的电驴阻挡，向西绕到 x≈143.4 米后通过。改后原线通过。沿途五间铺面有 2.6 米展示进深，柜台后不可进入，只有原有老友粉摊提供这组店面的玩法。

## 文件与接力

工作树 D:/dh/网上广旅/.worktrees/wt-hub-remake，分支 feat/hub-remake。启动时为 95e3434 加 336 个改动文件，备份见 [改前说明](before/README.md)。期间上一轮成果由其他窗口保存为 90d1a99，已核对路径和源码。以下变更与 docs/hub-06 尚未提交。

- meta.ts 调整出生朝向，civic-square.ts 改树位、石材、铜鼓嵌片和花池。
- index.ts 同步树池物理、路面收边、广告、招牌及电驴停放位置。步道材质名 hub-promenade-stone。总部与铜鼓广场对象的 userData.walkToNoodles 为世界坐标 [x,z] 折线。三街两巷·花窗灯市对象的 userData.arcade 为西侧五间样铺遮雨范围及檐底高度，单位米。
- qilou-district.ts 拆分底层实墙和矮柜碰撞，调整蒸汽与灯位。local-landmarks.ts 负责货架、灯、木格扇和转角。arcade-occlusion.ts 按后墙剔除。
- 未改公共模块、天气或 UI，未引入外部资源。下一阶段可接 HUB-08 天气样段。

## 复测

在工作树根目录执行，已有服务时复用。测试使用 Python Playwright Chromium。run.ps1 会重建并覆盖 after 下同名证据。

~~~powershell
pnpm typecheck
pnpm build
pnpm start:server
# 在另一个终端启动预览
pnpm --filter @guanglv/web-client exec vite preview --host 127.0.0.1 --port 5310 --strictPort
# 预览就绪后在第三个终端复测
pwsh -File docs/hub-06/after/run.ps1
python -X utf8 docs/hub-06/summary.py
~~~

类型检查与构建通过，Vite 提示存在超过 900 kB 的分块。最终入口 index-8uMpJL8J.js。[道路](after/roads.json) 三桥双向 6/6，三类载具驶出、广场中轴、东西步道及码头通过。[碰撞](after/collision.json) 人行柜台、柱脚、摊位及敞篷车撞柱 4/4。[游单](after/routes.json) 5/5，接驳车往返古龙山，回城空间违规 0。道路和游单回归使用测试定位，与无传送步行分开。旧页面跨世界曾在重建期间超时，最终版本接驳车往返通过。未复测真机、全城环线、全车型撞击或多轮内存释放。

## 晴天性能

RTX 4070 Ti，Chromium，1920×1080，Ultra，15 时晴天，requestAnimationFrame 间隔。固定机位使用单帧主场景绘制，不含阴影及后处理。1% Low 取最慢 1% 帧的平均时长再换算帧率。

| 机位 | 改前绘制调用 | 改后绘制调用 |
|---|---|---|
| 标准六机位 | 121 / 85 / 72 / 75 / 119 / 123 | 121 / 88 / 72 / 75 / 119 / 123 |
| 老友粉摊前 | 86 | 89 |
| 骑楼檐下 | 69 | 75 |
| 转角、橱窗 | 未采样 | 105 / 91 |

单独运行且关闭录像与截图时，187.79 米用时 33.98 秒，59.62 FPS，1% Low 36.91 FPS，最长 133.4 ms，发生在起步阶段。未达到持续 60 FPS。改前绕行含截图，59.47 FPS，因路线和采样条件不同，不据此判断性能提升。并行回归时含截图的首段录像 53.15 FPS，最长 1083.2 ms，保留在 after/walk.webm，独立重录见 after/film.webm。性能与绘制次数均不代表全城、移动端或多人上限。
