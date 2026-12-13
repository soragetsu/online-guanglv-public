# 负海拔骑行修复

按负责人确认的保留车辆通行方案，由 wt-world-gulongshan / feat/world-gulongshan 独占本次 vehicle.ts 和 physics.ts 的高程变更。原 M3 工作树 vehicle.ts 无待提交修改。只在古龙山启用负高程，其他世界保留零米下限。统一车模、刚体创建、插值、地面探测、停车、上下车与传送。狭窄步道下车前探测落脚点，驾驶跌落时连车救援，不修改红门、驾驶调校和漂流。验证五车型、下坡、吊桥、洞内、停车重上、跌落与跨世界。

## 5304 本地复测 · 2026-12-13

[从通灵停车区进入](http://127.0.0.1:5304/?world=world-gulongshan&skipOnboarding=1&stop=tongling)。靠近停车区电驴按 F，上车后从红门沿步道骑入，折梯处减速。用 F 停车，再按 F 重新骑行。没有增加车辆禁行或隐形墙。

[原版同坡记录](before.json)中，电驴物理中心 Y −2.915 米，车底应约 −3.365 米，画面一直为 0。车辆的地板下限现取当前物理世界的 vehicleFloorY，古龙山为 −110 米，卸载后还原。车底的正常插值不强行吸附地面。窄桥在下车前依次探测两侧、紧邻车身、车尾和车头是否有支撑及栏杆阻挡。全部候选均失败时仍回退原车门偏移，未穷举所有极端停车角度。通灵区内驾驶跌落按路段摆正，在其他越界区域深跌则连车返回门前。步道倾斜转角按截面扭曲量增加碰撞采样，保留连续坡面。

### 实测与构建差异

最终构建 `index-Df9UQlP4.js` 在独立端口 5326 检查后切换到 5304。全仓类型检查、独立构建、git diff --check 通过。构建仍提示主包偏大。

- [实机按键与姿态](final/result.json) 用 F 取车，按段定位后 W 骑行。桥面约 −71.34 米，F 下车站立 −71.38 米，再上车 −71.35 米。洞中约 −87.58 米、−87.60 米、−87.59 米。模拟桥下 7 米跌落后保持驾驶并回到 −71.06 米。切换到港口继续骑行约 16.5 米，高度下限恢复为 0，返回古龙山为 −110。页面错误列表为空。
- [下坡](final/slope.jpg) · [吊桥](final/bridge.jpg) · [桥上下车](final/bridgeExit.jpg) · [洞内](final/cave.jpg) · [洞内下车](final/caveExit.jpg)
- [电驴入谷](final/down.json)与[逆行回门](final/up.json)使用实际客户端物理引擎，固定步长 1/60 秒，沿中心线目标速度 10 km/h，分别从两端起步，距终点不足 2 米判定到达。31,415 和 32,078 步，最低采样高度约 −88.95 米。每 30 步记录一次，排除起点传送样本后车模与刚体底面采样差最大约 2.1 厘米。这是同一辆车的显示同步误差，不能当作轮胎离地距离。轨迹中的 high 为对中心线采样高程的最大偏差，受转弯横向偏移、斜坡及车身长度影响。细分碰撞前正反为 0.715 / 0.804 米，细分后为 0.508 / 0.586 米。此测试不含渲染帧率或真人操控。
- [五车型谷底实测](fleet/result.json) 逐辆定位到同一坡道并按 W，车模均降至约 −79.6 至 −79.9 米。未验证中巴等大型车在狭窄折梯的全程通行。
- [中巴](roads/bus/physics.json)、[SUV](roads/suv/physics.json)、[出租车](roads/taxi/physics.json)、[敞篷车](roads/convertible/physics.json)、[电驴](roads/escooter/physics.json) 公路长短环双向固定步进共 20 组全部通过。此组使用已完成车辆高程修复、尚未细分徒步区碰撞面的构建 `index-CcxFg7yG.js`。
- [并发徒步](walk/trip.json) 完成 57 点，无跳变。平均 159.68 FPS，1% Low 43.52，最长 444 ms，与其他客户端并发时未达标。
- [5304 单独首轮](solo/trip.json) 在第 724 米附近出现 5320.2、4182.4 ms 两次帧间隔，超时退出。无页面错误，原因未确定。[同构建再次单跑](second/trip.json) 57 点全程通过，无跳变或报错，1080p Ultra 首入 5.31 秒，平均 164.13 FPS，1% Low 91.66，最长 20.2 ms，峰值绘制 130，超出 125 预算。不能据此排除首轮异常，仍列入性能跟踪。

### 复测命令

从工作树根目录执行，使用新的结果目录。基础用例使用 F 上下车和W 前进，full 为固定步进，fleet 为五车型定点实驾。

```powershell
python scripts/gl_tongling_vehicle.py docs/verify-gl-world-04/vehicle/recheck 5304
python scripts/gl_tongling_vehicle.py docs/verify-gl-world-04/vehicle/recheck 5304 full
python scripts/gl_tongling_vehicle.py docs/verify-gl-world-04/vehicle/fleet-again 5304 fleet
python scripts/gl_tongling.py docs/verify-gl-world-04/vehicle/walk-again walk
python scripts/gl_tongling_roads.py docs/verify-gl-world-04/vehicle/roads-again
```
