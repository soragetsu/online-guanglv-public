# HUB-11 小米真机复测与前台启动

2026-12-13，Mi 11 Lite，Android 12，Chrome 78.0.3904.96，USB，玩家入口 index-QlKzYDro.js。此项目已获负责人授权，在真机测试时直接拉起已连接、已授权手机上的 Chrome 并切到本地试玩页。无需重复确认或手输地址。仅针对本地试玩，保留其他标签页和已有 USB 映射。

## 复用

在 feat/hub-remake 工作树根目录执行。仅连接一台已解锁、USB 调试已授权的 Android 手机。使用 Node 24。ADB 从临时工具目录、Android SDK 或 PATH 查找，也可指定 $env:ADB。先按上级 README 启动本地后端与 5325 玩家版。可用 $env:HUB_PORT 指定其他本地主城端口。

    node docs/hub-11/mi11/start.mjs
    node docs/hub-11/mi11/start.mjs --sample
    node docs/hub-11/mi11/start.mjs --compat

脚本使用 adb reverse 连接同号端口，am start -W -n com.android.chrome/com.google.android.apps.chrome.Main 拉起浏览器，临时转发 Chrome 调试通道，复用或新建指定试玩标签并激活。检查 Android 前台焦点、页面可见和主城罗盘。仅激活标签不足以把桌面切换到 Chrome。脚本退出释放临时调试转发，保留试玩连接。结束试玩时可执行 adb reverse --remove tcp:5325 ，不要移除其他端口。

默认原版，--sample 在当前机位测 10 秒 rAF。--compat 仅给当前页附加 check.css，刷新或运行不带该选项的命令恢复原版。二者可合用。临时样式用于定位问题，未进入业务构建。

## 实测

- [竖屏原版](portrait.jpg) 393×763、[横屏原版](landscape.jpg) 835×283。罗盘与摄影、游章、天气重叠，游单顶部 y=763，超出可视区。[横屏导览](map-original.jpg) 只显示列表。Chrome 78 不支持 max() 定位和 clamp() 分栏。原版触控摇杆移动后铜鼓广场距离从 0 变为 30 米，可开启引路。
- 原版横屏引路与短时移动 10 秒，592 帧回调，59.11 Hz，慢 1% 平均帧时折算 28.12 Hz，最大间隔 49.22 ms。竖屏引路静止 10 秒，599 次，59.81 Hz，慢 1% 折算 22.89 Hz，最长 98.28 ms。回调频率不能代表实际 GPU 呈现帧率。
- 临时兼容样式验证了[横屏引路](landscape-check.jpg)、[地图分栏](map-check.jpg)、[竖屏漫游](portrait-check.jpg)、[摄影控件](photo-p.jpg)、[游章跳转广旅展厅](linked.jpg)和返回。已恢复原竖屏锁定。未测真机驾驶、相片落盘、多人及长时间发热。
- 建议在 Handheld.css 增加旧版浏览器定位回退，并把摄影组件内联的安全区值改成能力检测后选用。复测横竖屏、游单、地图、驾驶与摄影，回归新版浏览器。

## 直接拉起横屏全屏

在工作树根目录执行以下命令，第一条测试原版，第二条附加临时兼容样式。可选加 --sample。脚本触发游戏的全屏按钮并核对浏览器全屏状态，已在全屏时不会重复切换。

    node docs/hub-11/mi11/start.mjs --fullscreen
    node docs/hub-11/mi11/start.mjs --fullscreen --compat

Mi 11 Lite Chrome 78 同一玩家包，横屏带浏览器栏 835×283，全屏 873×393，单位为 CSS 像素。[原版全屏](fullscreen-original.jpg)罗盘与快捷栏仍同在 (0,0)，游单顶部 y=393，[导览地图](fullscreen-map.jpg)高度为 0。维持全屏后仅应用测试样式，[游单](fullscreen-check.jpg)回到 (84,8)，[地图](fullscreen-map-check.jpg)恢复至约 611×393。浏览器栏会压缩画面，旧版 CSS 兼容问题可独立复现。该项仅改测试脚本与文档。

## 横屏拇指位置试按

    node docs/hub-11/mi11/start.mjs --fullscreen --compat --reach

只在本地试玩页叠加试按样式。按负责人标注的红框校准，[第二版试按布局](reach-red.jpg)的移动、疾跑、跳跃中心分别为 (116,276)、(695,293)、(760,289)，视口 873×393。触摸移动中心后摇杆不跳位。待负责人试按确认后再落入正式组件。

第三版 --reach 将[步行](aligned-walk.jpg)和[默认驾驶](aligned-drive.jpg)的主操作中心统一在屏高 72%。Mi 11 Lite 横屏 873×393 实测摇杆、疾跑、跳跃、左右转向、刹车和起步均为 y=283。车旁上下车可切换，鸣笛和下车保留在右上角。当前为试按样式，刷新后需重新运行脚本。

## 2026-12-13 正式组件验收

负责人确认横屏步行与驾驶布局验收通过。玩家构建 index-DY0Kn2Vl.js，默认已包含定位及 Chrome 78 样式回退。以上临时样式记录仅供对照，复测请直接使用以下命令。

    node docs/hub-11/mi11/start.mjs --fullscreen --sample

Mi 11 Lite 真机刷新后，不加载临时 CSS。835×393 横屏，[步行](final-walk.jpg)摇杆、疾跑、跳跃中心横坐标 111、662、727。[SUV 驾驶](final-drive.jpg)左转、右转、刹车、起步横坐标 67、155、643、726。全部中心纵坐标 283。实测摇杆走到 SUV、上车、下车、[导览](final-map.jpg)打开返回、再次上车。地图区约 585×393。驻车 10 秒 550 次帧回调，54.94 Hz，最慢 1% 折算 30.41 Hz，最长 32.93 ms。仅代表当前设备和场景，不作为持续 60 FPS 达标依据。
