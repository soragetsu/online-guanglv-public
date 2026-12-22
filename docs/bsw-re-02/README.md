# BSW-RE-02 · 果冻海实机样段

2026-12-14 · ✅ 390 米样段及岸边修正版已验收 · `.worktrees/wt-world-baishawan` · `feat/world-baishawan`

[主滩](http://127.0.0.1:5349/shore.html?world=world-baishawan&skipOnboarding=1&view=beach) · [涉水](http://127.0.0.1:5349/shore.html?world=world-baishawan&skipOnboarding=1&view=water) · [日落](http://127.0.0.1:5349/shore.html?world=world-baishawan&skipOnboarding=1&view=dusk) · [夜景](http://127.0.0.1:5349/shore.html?world=world-baishawan&skipOnboarding=1&view=night) · [正式构建本地入口](http://127.0.0.1:5350/?world=world-baishawan&skipOnboarding=1)

## 岸边修正版

[直达水线](http://127.0.0.1:5349/shore.html?world=world-baishawan&skipOnboarding=1&view=line) · [昼夜连续录像](waves.mp4) · [同机位前后对照](shore-compare.jpg) · [手机正午](shore-phone12.jpg) · [手机夜间](shore-phone21.jpg)

2026-12-14 根据岸边不自然的反馈修改 sea.ts、surf.ts、terrain.ts。近岸水位沿岸错峰进退，薄水透出沙色，浪尖泡沫随上冲形成并在退水时消散，蓝光收窄为零散亮点。湿沙按最近 3.4 秒的浪高分段估算。画面和艇体采样使用相同的近岸波形。修正前源码与交付记录存于开工备份目录的 shore-v1.zip。

pnpm typecheck、pnpm build 通过。新版 weather-dev 晴天固定机位复测，录像另录。PC 连接时手机也在线，两名角色同处岸边，1080p ultra 三组各 3.7 秒，164.95～164.96 FPS，1% Low 最低 157.66，143～145 DC，超出常规 130 DC 目标。安卓 Chrome 单客户端，679×1319，正午和夜间各 5.2 秒，54.38 和 60.15 FPS，1% Low 最低 30.41，均为 46 DC。[PC 采样](shore-pc.json) · [安卓采样](shore-phone.json)

## 初版看海与实走

[概念图与实机同机位](compare.jpg) · [连续踏浪录像，22.8 秒](shore.mp4) · [俯瞰](air.jpg) · [眼高视角](eyes.jpg) · [脚踝低机位](match04.jpg) · [乘艇回望](return-boat.jpg) · [落日光路](sunset.jpg) · [夜光浪花](blue.jpg)

按 W 前进，移动鼠标转向，手机用左摇杆和右侧滑动。主滩向北走，右转入水，回头看白纱亭和酒店。正式构建从入湾公路起步，F 上车，沿海过桥，经风情街到主滩下车。录像使用游戏画布实时录制，操控角色步行入海，调整环绕视角与时间。眼高、低机位与高空图使用游戏渲染管线和独立取景相机，03 和 04 采用 RE-00 坐标与焦距。常规游玩使用原第三人称控制。

| 场景 | 玩家画面 | 净景 |
| --- | --- | --- |
| 沙滩 | [界面](beach.jpg) | [净景](beach-clean.jpg) |
| 涉水 | [界面](wade.jpg) | [净景](wade-clean.jpg) |
| 水花 | [界面](splash.jpg) | [净景](splash-clean.jpg) |
| 回望 | [界面](hotel.jpg) | [净景](hotel-clean.jpg) |
| 晨光 | [界面](dawn.jpg) | [净景](dawn-clean.jpg) |
| 黄昏 | [界面](gold.jpg) | [净景](gold-clean.jpg) |
| 深夜 | [界面](night.jpg) | [净景](night-clean.jpg) |
| 驾驶 | [界面](road.jpg) | [净景](road-clean.jpg) |
| 乘艇 | [界面](boat.jpg) | [净景](boat-clean.jpg) |
| 盐池 | [界面](float.jpg) | [净景](float-clean.jpg) |

## 初版实测

[PC 原始采样](pc.json) · [安卓原始采样](android.json) · [正式构建上车](prod.jpg)

pnpm typecheck 和 pnpm build 通过。Vite 提示部分分块大于 900 kB。正式构建验证白沙湾出生、上车、加速及调试入口关闭。定量采样使用 weather-dev 构建，单客户端，晴天，逐帧重置渲染计数，最慢 1% 帧均耗时换算 1% Low，计时与录制分开。Edge 159 无头硬件加速，RTX 4070 Ti，ultra，1920×1080。入口上车后采 4.2 秒，滨海道 3.3 秒，静态每处 5.8 秒，码头出艇 3.2 秒。入口含加载后首次上车，其余为同场景热运行。

| 场景 | FPS | 1% Low | 最长帧 ms | 完整帧 DC |
| --- | ---: | ---: | ---: | ---: |
| 入口起步 | 164.24 | 113.09 | 12.3 | 94～162 |
| 样段驾驶 | 163.44 | 89.42 | 12.4 | 85～86 |
| 主滩 | 164.78 | 145.77 | 12.2 | 110 |
| 浅海 | 164.95 | 160.26 | 6.4 | 104 |
| 酒店回望 | 164.61 | 135.50 | 12.1 | 109 |
| 黄昏 | 164.96 | 160.77 | 6.3 | 109 |
| 夜景 | 164.61 | 132.98 | 12.1 | 104 |
| 清晨 | 164.61 | 134.59 | 12.2 | 105 |
| 出艇 | 164.96 | 161.29 | 6.2 | 82～83 |

安卓 M2101K9C，Chrome 78，mobile-60，竖屏动态分辨率。11 时晴天，触控上车，以持续油门输入起步，后段控速与转向。每处静态 5.4 秒，起步 5.1 秒，后段 6 秒。第二轮重新加载页面，保留浏览器缓存。

| 场景 | 画布 | FPS | 1% Low | 最长帧 ms | DC |
| --- | --- | ---: | ---: | ---: | ---: |
| [主滩](mobilebay.jpg) | 766×1487 | 60.96 | 60.65 | 16.51 | 46 |
| [涉水](mobilewater.jpg) | 786×1526 | 60.96 | 60.61 | 16.53 | 46 |
| [酒店](mobilehotel.jpg) | 786×1526 | 60.95 | 60.68 | 16.49 | 46 |
| [游览后起步](mobilecar.jpg) | 786×1526 | 50.77 | 30.41 | 32.93 | 25～73 |
| 第一轮后段 | 738×1434 | 59.29 | 30.46 | 32.84 | 25～26 |
| [重载直接起步](start.jpg) | 648×1258 | 32.42 | 20.29 | 49.29 | 25～73 |
| 第二轮后段 | 648×1258 | 48.13 | 20.29 | 49.32 | 25～27 |

跑入浅滩记录到 36 枚水花实例，深水触发后返回 X 34.00、Z −310 的安全点。码头登艇、退出、盐池仰漂与出池通过。另用游戏步进操作摩托艇驶至 X 107.79、Z −292.86 再恢复实时渲染回望。主城与白沙湾往返 3 轮，6 次旧场景子节点归零、旧物理实例释放。白沙湾每轮 2903 刚体、2906 碰撞体，几何与纹理计数依次 80/101、81/100、81/100，返城均为 287/109。

## 范围与待复测

- 规划 Y 30～420 米，对应游戏 Z −30～−420。主岸两端渐变衔接，艇体与波面共享采样。sea、terrain、surf 与原创 surf.png 实现透水、深度吸收、动态焦散、浪沫和湿沙。beach、resort 负责实例化椰林、伞椅、白纱亭、浅礁、鱼群及酒店代表立面与浅池。tracks、jet 负责水花和尾浪，pool、activity、index 接入共享光照与资源释放。
- 折射采用海床纹理和水下物件顶点偏移，角色腿部用水面叠色和局部焦散近似。深水仍触发回岸，游泳动作与扰动按 RE-08 联调。酒店水庭和建筑仅供样段回望评审。全域扩展以本次验收的岸边修正版为准，完成后单独提验。
- PC 入湾起步峰值 162 DC，安卓重载起步有 29 帧超过 33.34 毫秒。微信内置浏览器、完全冷缓存、长时显存字节与独立渲染目标计数待测。

## 本机重启

在工作树分三个 PowerShell 窗口运行。5349 的 shore.html 是本机临时取景入口，依赖当前临时目录，复用同一份调试构建。5350 使用独立生产构建目录。手机通过 USB 反向映射 5349。

```powershell
$env:PORT='3040'
pnpm dev:server
```

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3040'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/re02qa5349" --host 127.0.0.1 --port 5349 --strictPort
```

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3040'
pnpm --filter @guanglv/web-client exec vite preview --outDir "$env:TEMP/re02prod5350" --host 127.0.0.1 --port 5350 --strictPort
```

开工备份 `D:/dh/备份/BSW-RE-02-20261214-154204`，146 项已逐项校验。
