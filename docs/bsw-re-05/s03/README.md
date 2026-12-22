# 05-01 · 听海水屋 S03

[第二次专项精修对照、实测和录像](lagoon/README.md) · [第一轮材质精修](finish/README.md)

[从主环开始](http://127.0.0.1:5373/s03.html?world=world-baishawan&skipOnboarding=1) · [蓝调时段](http://127.0.0.1:5373/s03.html?world=world-baishawan&skipOnboarding=1&night=1) · [正式入口](http://127.0.0.1:5374/?world=world-baishawan&skipOnboarding=1) · [连续录像](trip.mp4) · [阶段方案](../README.md)

南组中间一栋可入住，左右各两栋完成外观。沿短桥直走到门前按 F，入室后面向海，右手是床，中央玻璃能看鱼。继续向前开帘，露台两张躺椅都能坐。下水梯在面朝海的左边，沿室内窗边走到左侧躺椅外侧，再向海走。F 上梯，X 直接回到梯前。手机轻触对应动作。

![南组夜景](blue.jpg)

| 视角 | 已审图 | 玩家画面 | 同机位净景 | 补充机位 |
| --- | --- | --- | --- | --- |
| 屋群 | [08](../../bsw-re-00/08.jpg) | [主环](bridge.jpg) | [桥上](bridge-clean.jpg) | [五栋鸟瞰](group.jpg) · [屋脊](roof.jpg) |
| 入户 | [13](../../bsw-re-00/13.jpg) | [门前](door.jpg) | [房号](door-clean.jpg) | [仰看山墙](front.jpg) · [开门](open.jpg) |
| 床边 | [09](../../bsw-re-00/09.jpg) | [躺下](bed.jpg) | [看海](bed-clean.jpg) | [开帘后](inside.jpg) · [玻璃下的鱼](fish.jpg) |
| 夜归 | [12](../../bsw-re-00/12.jpg) | [回桥](night.jpg) | [三角窗](night-clean.jpg) | [倒影](blue.jpg) · [月下侧视](windows.jpg) |

## 12 月 15 日落水返修 · 🟡 待验收

本次修订 [activity.ts](../../../worlds/world-baishawan/src/activity.ts)。原来按高度判断站在栈桥，离开边缘后仍会保存下落中的坐标。现在每 50 毫秒检查脚边四向支撑，回到安全点后等方向输入回中，避免长按键再次走出边缘。

[四处修复前后轨迹](fall.json) 每行依次是毫秒、X、Y、Z。推杆 1.7 秒，观察共 5.9 秒。短桥、平台、梯口、主环回跳次数分别从 14、14、1、13 降至各 1 次，松手后均站稳在 2.30 米。[键盘持续按下](held.jpg)后松开可再走 3.13 米，F 主动下梯和返回正常。定位包 index-CXh0AZay.js，正式包 index-DWjhxbM7.js。typecheck、build 通过。[返修后短桥 1080p 采样](fix-walk.json) 164.96 FPS，1% Low 160，101～103 DC。以下录像和首轮性能为返修前记录。

### 质感调整提案，已确认并完成自测

沿用现有功能树，仅在 S03 和南组外观试做。先收窄 [统一补光](../../../worlds/world-baishawan/src/water-house.ts)，给檐口、门框和床脚留出接触阴影。再给木板加顺纹和错缝，屋面加瓦片分层，枕被做圆角和压痕，玻璃按视角反射。以门廊、床边、露台、夜景四处同机位对照，复查鱼群可见、昼夜明暗和 1080p 平均 60 FPS、1% Low 50、常规 130 DC 预算。

## 实走与恢复

- [岸上接桥](shore.json)从 (−191,590) 起跑，沿东半环抵达 [S03 接桥点](shore.jpg)。连续 564.66 米，54.01 秒，每约 5 米留点，最低脚底标高 2.287 米。该段取自 index-vOzHJq8x.js，后续修订涉及倒影和梯口失足恢复。
- [连续录像](trip.mp4)为 1440×810 H.264，39.76 秒。从主环一次定位开始，沿路使用游戏摇杆输入和 F、X，经过[躺椅](chair.jpg)、[主动下梯](sea.jpg)、[原梯上岸](back.jpg)，最后[步行返回主环](return.jpg)，距起点 0.12 米。[坐标与按键记录](route.txt)
- [水面低机位](posts.jpg) · [梯边摄影](photo.jpg) · [退出摄影后 X 返回](recover.jpg) · [普通踏空恢复](fall.jpg) · [雨天室内](rain.jpg) · [浪高采样](wave.json)。当地潮位权重为零，采用现有波面逐帧采样，记录角色根节点高度。未模拟额外潮差。
- [触屏起点](touch.jpg) · [低画质观鱼](touchfish.jpg) · [横屏梯口](touchsea.jpg) · [竖屏](vertical.jpg) · [回露台](touchback.jpg)。Edge 触屏模拟，battery 档，844×390 转 390×844。安卓设备已锁屏，Chrome 和微信真机待测。多人同点、跨世界释放与长时热机留待联测。

## 构建与性能

工作树 `.worktrees/wt-world-baishawan`，分支 `feat/world-baishawan`，基线 12398cb 加本地前序成果。pnpm typecheck、pnpm build、weather-dev 定位构建通过，Vite 提示大分块。正式包 index-DLrZm70c.js，定位包 index-Cc1hazVc.js。[正式入口驾驶](prod.jpg) · [性能原始记录](pc.json)

RTX 4070 Ti，Edge，1920×1080，ultra，单人，录制另跑。完整帧统计包含渲染管线全部调用。下表为已加载世界内短时采样。

| 机位 | FPS | 1% Low | 最长帧 ms | DC | 峰值三角面 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 主环 | 161.54 | 57.33 | 47.5 | 103–103 | 576053 |
| 走近门廊 | 156.23 | 47.17 | 24.3 | 103–105 | 579017 |
| 室内 | 164.96 | 160.55 | 6.3 | 100–100 | 574915 |
| 观鱼 | 164.96 | 160.86 | 6.3 | 92–92 | 671195 |
| 梯边 | 164.95 | 160.92 | 6.3 | 105–105 | 1317374 |

首次走近门廊 1% Low 为 47.17，低于 50 的目标，主环有一帧 47.5 ms。[另开页面连续四次走近](walk.json)，平均 163.11～164.96 FPS，1% Low 81.83～161.29，最长帧 18.2 ms。保留首轮低帧记录。触屏模拟来自上一次定位包 index-B6ekCx4Y.js，随后修正了普通失足的干燥返回点。家具和鱼群在挂载世界时创建，鱼群仅在近处显示和更新，四组扩建前需复核按组加载。

## 文件与本地复现

- 世界内 [water-house.ts](../../../worlds/world-baishawan/src/water-house.ts)、[stay.ts](../../../worlds/world-baishawan/src/stay.ts) 负责南组建筑、室内、门帘、鱼群、休息和上下梯。[coast.ts](../../../worlds/world-baishawan/src/coast.ts)、[resort.ts](../../../worlds/world-baishawan/src/resort.ts)、[index.ts](../../../worlds/world-baishawan/src/index.ts) 负责短桥、旧体量替换和灯光挂载。
- [sea.ts](../../../worlds/world-baishawan/src/sea.ts) 调整玻璃下透射和夜间窗光倒影。[activity.ts](../../../worlds/world-baishawan/src/activity.ts)、[BayControls.tsx](../../../apps/web-client/src/BayControls.tsx) 负责活动切换、失足恢复、按钮及键盘。
- 在功能树根目录运行，已有后端 3066。两个预览命令分别在独立终端执行，并各自设置代理变量。

```powershell
$env:VITE_API_TARGET='http://127.0.0.1:3066'
pnpm --filter @guanglv/web-client exec vite preview --outDir .vite-s03.local --host 127.0.0.1 --port 5373 --strictPort
pnpm --filter @guanglv/web-client exec vite preview --host 127.0.0.1 --port 5374 --strictPort
```

重建定位包及专属页面用以下命令。

```powershell
pnpm --filter @guanglv/web-client exec vite build --mode weather-dev --outDir .vite-s03.local
@'
from pathlib import Path
root=Path('apps/web-client/.vite-s03.local')
script="""<script>
const timer=setInterval(()=>{
  const e=window.__guanglvEngine;
  if(e?.getCurrentWorldMeta()?.id!=='world-baishawan'||e.transitions.isBusy())return;
  clearInterval(timer);
  const night=new URLSearchParams(location.search).has('night');
  e.teleportOnFoot([-265,2.45,1019],Math.PI);
  e.input.alignCameraTo(Math.PI,.14);
  e.updateEnvironment({timeMode:'paused',timeHours:night?19.3:11,weatherMode:'manual',weather:'clear'});
},200);
</script>"""
(root/'s03.html').write_text((root/'index.html').read_text(encoding='utf8').replace('</body>',script+'</body>'),encoding='utf8')
'@ | python -X utf8 -
```
