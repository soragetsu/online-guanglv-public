# 网上广旅 · 穿山入谷｜靖西双峡实测

2026 年 12 月 12 日 · GL-WORLD · 本地功能分支 `feat/world-gulongshan`。交接代码原样存入 `17f0f8a`，未合并、推送或部署。旧版漂流任务 GL 独立保留。

## 本地进入

工作树为 `D:\dh\网上广旅\.worktrees\wt-world-gulongshan`。在本目录运行 `pnpm build`，各用一个终端运行以下命令。

```powershell
pnpm dev:server
pnpm --filter @guanglv/web-client preview --port 5299 --strictPort --host 127.0.0.1
```

- [游客中心](http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1) · [起漂码头](http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1&stop=launch) · [通灵入口](http://127.0.0.1:5299/?world=world-gulongshan&skipOnboarding=1&stop=tongling) · [本地运营看板](http://127.0.0.1:5299/admin)
- 从出发港携车抵达时驶出山隧道。直达链接从游客中心停车场步行开始，F 上下车或互动。广场西侧接驳可达两线。东岸下坡前往码头，西岸沿栈道下到通灵水潭。漂流结束可选去通灵或接驳取车。西南出口回港。
- A/D 掌舵，W 划桨，S 反桨。回湾可右转反桨停泊，或使用停泊按钮。W 继续。观光和手动可以互切。拖动视角，入洞抬头以船灯观察石幔。P 拍照，Enter 保存。完整桫椤树冠入镜后解锁图鉴。到谷底后朝向巨瀑停留。
- 双峡各保存一张照片，在旅行护照中导出明信片。相册按账号保存在当前浏览器。模拟券与核销不涉及实际支付或权益。回环地址的码只适用于本机，跨设备需另行配置可达的本地预览地址。
- Vite 会忽略路径内的 `.worktrees`。更新代码后重新构建再刷新，避免正在切换的旧页面请求已替换的分块。

## 证据索引

本机目录 `C:\Users\ASUS\.codex\visualizations\2026\12\12\01a268be-442c-76c1-9bfd-57efaaf0f00c`。打开 `双峡实测.html` 可浏览截图、播放录屏、查看回湾轨迹与原始记录。录屏和用户参考视频均未加入仓库。

| 项目 | 结果与边界 | 原始记录 |
|---|---|---|
| 参考 | 本地 115.8 秒视频，按 5 秒间隔查看全片，约 58 秒和 78 秒处加密取帧。参考河宽、艇的比例和洞灯。桥、栈道、瀑后空间及地形距离按游戏设计，未取得官方导览图和各景点同机位实拍。几何、水体、植被、船和特效由本地代码生成，未引入外部资产 | frames.jpg、58.jpg、78.jpg |
| 路线 | SUV 从东西两侧各驶过一次桥，步行往返起漂坡道，通灵折返栈道正反向共 18 段，接驳后找到原车并开回出发港。分段测试用定位设置起点，到达检测基于实际坐标和转场完成状态 | routes2.txt、bridgeRaft.png、backToHub.png |
| 连续游玩 | 浏览器按键操作，1280×720 无声录屏，前段分段定位，漂流段未跳进度。手动转观光、靠泊回望、继续航行、上岸接驳、走到瀑后，取得两章。漂流计时 200.96 秒，碰撞计数 0。录制早于最后一轮着色器预热和远端划手调整 | 双峡实机.mp4、穿山两分钟.mp4、record.txt |
| 分流弯 | 同一起点、固定 1/60 秒步进，每 0.25 秒记录。第 2 秒松手、左转、右转反桨的 X 坐标分别为 1.11、−0.37、2.39 米。第三条记录到 7 个停泊采样点，恢复划桨后三条均继续下行。此项调用浏览器内真实控制器做确定性测试 | bend.json、bend.txt |
| 雨夜 | 22 时暴雨，露天降雨可见，洞内天气层关闭，船灯继续照明。只做场景抽检。回声为延迟桨声，水面反射以着色器近似 | open.png、covered.png、rain.txt |
| 联机 | 四个独立浏览器上下文，各划一艇。观察端 1080p，另外三端降至 640×360、限制刷新以减小同机负载。观察端短测 4 秒，158.65 FPS，1% Low 74.81，峰值 110 次。三艘远端艇传回不同相位，离艇后余两艘。远端使用简化乘员，无同艇协作 | fleet.png、multi.txt |
| 摄影与业务 | 真实按键拍摄并识别桫椤，双峡两张照片导出明信片。自动化业务用例跳到航程末尾以单独复测入账，重复领章被拒绝。二维码由 OpenCV 解码，在本机手机宽度 H5 完成模拟核销，查看看板。测试数据为本地账号 | fern.png、双峡实拍.jpg、双峡相册.jpg、核销页.png、看板.png |
| 五轮切换 | 总部与双峡往返 5 次共 10 次，旧物理世界每次标记释放。双峡每次几何体 95、纹理 80、刚体 472、碰撞体 473，总部几何体 328、纹理 125–126、刚体与碰撞体均 511。抽查喇叭、画质、环境监听器为 1、0、0。最终修订后重新跑完五轮，未直接测量驱动显存字节和所有音频节点 | switch.json |

## 帧率与调用口径

Windows · RTX 4070 Ti · Chrome 158.0.8127.108 · ANGLE D3D11 · 1920×1080 · DPR 1 · Ultra · 10 时晴天 · 单人。按浏览器进入渲染管线的相邻时间戳计算，平均 FPS 为区间帧数除以总时间，1% Low 为最慢 1% 帧耗时均值的倒数。机位先预热 2 秒，截图后单独采样 30 秒。船上锁定航程位置和船体时间步，环境动画继续运行，不能代替移动过程中最差帧率。

每帧在管线外层清零，逐次累加 Three.js `renderBufferDirect` 前后的调用增量。主视角、深度或距离阴影、其他通道分别计数。其他通道含后处理。另对 749 帧直接统计 WebGL 普通及实例化 drawArrays / drawElements，完整帧计数差异 0。最后一次读取 `renderer.info.render.calls` 常为 1，只反映末次通道。分项为平均数，峰值取每帧合计的最大值。

| 机位 | 平均 FPS | 1% Low | 主视角 | 阴影 | 其他 | 完整帧均值 | 完整帧峰值 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 迎宾隧道出口 | 164.95 | 134.39 | 49.0 | 18.0 | 25.0 | 92.0 | 92 |
| 桥面观景台 | 164.96 | 135.25 | 31.4 | 12.0 | 25.0 | 68.4 | 73 |
| 起漂近岸 | 164.96 | 137.91 | 47.0 | 28.0 | 25.0 | 100.0 | 100 |
| 首洞交界 | 164.96 | 148.76 | 41.0 | 10.0 | 25.0 | 76.0 | 76 |
| 暗河回看 | 164.56 | 124.18 | 18.0 | 0.0 | 25.0 | 43.0 | 43 |
| 古龙飞瀑潭 | 164.96 | 151.23 | 27.0 | 3.0 | 25.0 | 55.0 | 55 |
| 桫椤林径 | 164.96 | 139.13 | 20.0 | 6.0 | 25.0 | 51.0 | 51 |
| 通灵瀑脚 | 164.96 | 134.1 | 20.0 | 6.0 | 25.0 | 51.0 | 51 |

交接基线采用相同统计方法，短测约 8 秒。出发港平均 163.94 FPS，调用均值 509.2、峰值 512。旧码头 420.5 / 422，旧河道 281.4 / 303，旧桥面 207.3 / 209。不同版本的出生位置、视野和船运动有差异。原始结果见 base.json、final.json、audit.txt。初轮并发测试曾记录洞口 1% Low 40.8，保留在 round1.json，最终单独复测。

首屏从本地导航到世界元数据及 HUD 就绪。预热与 HDR 渲染共用目标，减少重复编译。独立测试两次 3.75 秒、1.86 秒，随后按 W 验证角色前进。最终采样本机首次进入 4.00 秒。多浏览器并发压力测试曾超过 6 秒。未测公网冷缓存。

390×844、DPR 1、mobile-60 档桌面触屏模拟。码头与航程各采样 30 秒，平均均为 164.96 FPS，峰值 40 / 37 次。沿用桌面独显，不能由此推断手机性能。触屏点按左右、划桨、反桨、跟拍、坐姿、观光、自己掌舵，指针释放回零，页面宽度 390。最后修正旧冲刺提示后单独重跑触屏短测。首屏与帧率报告对应提示文案和核销页图标修正前的渲染版本。

## 复现与限制

`pnpm typecheck`、`pnpm build:server`、`pnpm build` 通过。前端仍有大分块提示。Python 3.11 脚本使用本机 Chrome、Playwright、Pillow。核销脚本另需 OpenCV、NumPy。先启动上述本地服务，使用独立输出目录。各组串行运行。测试会创建本地模拟账号和业务记录。

```powershell
$d = Join-Path $env:TEMP 'guanglv-gl-check'
New-Item -ItemType Directory -Force -Path $d | Out-Null
foreach ($mode in 'tti','audit','routes','switch','fern','bend','rain','multi','record','final','mobile') {
  $seconds = if ($mode -in 'final','mobile') {30} else {4}
  python -X utf8 scripts/gl_check.py $d $mode $seconds | Tee-Object -FilePath "$d/$mode.txt"
}
python -X utf8 scripts/gl_passport.py $d
python -X utf8 scripts/gl_gallery.py $d
```

录制输出为 trip.webm，本机验收目录另用 FFmpeg 转 H.264 和截取两分钟片段。旧基线须使用交接版本构建。辅助脚本依赖当前测试入口，不能直接用于线上服务。初测因并行重建发生过旧脚本 404，固定版本重跑返程已通过。另为模拟核销与看板补齐站点图标，消除默认图标 404。最终路线、性能、联机、业务及切换各自重跑后均无 Console Error、PageError 或 HTTP 404。3079 旧隔离服未加载新艇协议，正式联机复测使用 5299 → 3001。

剩余现场验证包括微信真机帧率及触控、真人首次寻路、声音定位盲测、景区路线与素材复核。自由相机只做典型机位抽查，仍需覆盖极限视角和任意越界路径。未获得项目负责人验收，禁止合入主干或发布。

## 本次修改文件

另在主工作区只同步总任务书。以下路径相对功能工作树。

```text
apps/game-server/src/canyon-dashboard.ts
apps/game-server/src/db.ts
apps/game-server/src/index.ts
apps/game-server/src/rooms.ts
apps/web-client/src/App.tsx
apps/web-client/src/services/bridge-adapter.ts
apps/web-client/vite.config.ts
packages/engine-core/src/engine.ts
packages/engine-core/src/physics.ts
packages/engine-core/src/player-avatar.ts
packages/engine-core/src/remote-players.ts
packages/engine-core/src/visual/render-pipeline.ts
packages/engine-core/src/world-context.ts
packages/shared-protocol/src/economy.ts
packages/shared-protocol/src/landmark.ts
packages/shared-protocol/src/multiplayer.ts
packages/ui-hud/src/components/CanyonAlbum.tsx
packages/ui-hud/src/components/RaftingHud.tsx
packages/ui-hud/src/components/WalletPassportModal.tsx
packages/ui-hud/src/index.ts
packages/ui-hud/src/qr-svg.ts
scripts/gl_check.py
scripts/gl_gallery.py
scripts/gl_passport.py
worlds/world-gulongshan/src/canyon-spline.ts
worlds/world-gulongshan/src/index.ts
worlds/world-gulongshan/src/landscape.ts
worlds/world-gulongshan/src/meta.ts
worlds/world-gulongshan/src/raft-model.ts
worlds/world-gulongshan/src/rafting-controller.ts
worlds/world-gulongshan/src/riparian.ts
worlds/world-gulongshan/src/river-flow.ts
worlds/world-gulongshan/src/scenic-roads.ts
worlds/world-gulongshan/src/tongling-fall.ts
worlds/world-gulongshan/src/tongling-forest.ts
worlds/world-gulongshan/src/tongling-valley.ts
docs/verify-gl-world/README.md
```
