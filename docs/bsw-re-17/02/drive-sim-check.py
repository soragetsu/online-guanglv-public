"""以车载模拟触控方向盘沿道路闭环验证，不跳过车辆物理。"""
import json
from pathlib import Path
import sys
from shapely.geometry import LineString
from playwright.sync_api import sync_playwright

from measure import folder, open_game

layout = json.loads(
    (folder.parents[2] / "worlds/world-baishawan/src/layout.json").read_text(encoding="utf8")
)
route = LineString(layout["road"])
url = "http://127.0.0.1:5722/?world=world-baishawan&skipOnboarding=1&quality=balanced"
kind = next((item for item in sys.argv if item in {"taxi", "suv", "bus", "escooter"}), "convertible")

with sync_playwright() as runtime:
    browser = runtime.chromium.launch(
        channel="chrome",
        args=["--enable-gpu", "--ignore-gpu-blocklist"],
    )
    page, device = open_game(browser)
    if kind == "convertible":
        page.keyboard.press("f")
    else:
        page.evaluate(
            """async (vehicleKind) => {
              const { position, yaw } = engine.getCurrentWorldMeta().spawnPoint;
              const vehicle = await engine.currentWorldCtx.spawnVehicle({
                id: "check-" + vehicleKind,
                kind: vehicleKind,
                name: vehicleKind,
                position,
                yaw,
              });
              engine.enterVehicle(vehicle);
            }""",
            kind,
        )
    page.wait_for_timeout(350)
    page.evaluate(
        "([x, y, height]) => engine.vehicle.teleport([x, height + 0.65, -y], -0.45)",
        layout["road"][0],
    )
    page.evaluate(
        """(road) => {
          const car = engine.vehicle;
          window.routeTrace = [];
          window.rescueCount = 0;
          window.routeFinished = false;
          const originalTeleport = car.teleport.bind(car);
          car.teleport = (...args) => {
            window.rescueCount += 1;
            return originalTeleport(...args);
          };

          const points = road.map(([x, y]) => [x, -y]);
          const mileage = [0];
          for (let index = 1; index < points.length; index += 1) {
            mileage.push(mileage[index - 1] + Math.hypot(
              points[index][0] - points[index - 1][0],
              points[index][1] - points[index - 1][1],
            ));
          }
          const roadLength = mileage[mileage.length - 1];
          let previousStation = 0;
          let startedAt = performance.now();
          let previousSample = startedAt;

          function positionAt(station) {
            const wrapped = station % roadLength;
            let segment = 1;
            while (segment < mileage.length - 1 && mileage[segment] < wrapped) {
              segment += 1;
            }
            const span = mileage[segment] - mileage[segment - 1];
            const fraction = (wrapped - mileage[segment - 1]) / Math.max(0.001, span);
            return [
              points[segment - 1][0] + (points[segment][0] - points[segment - 1][0]) * fraction,
              points[segment - 1][1] + (points[segment][1] - points[segment - 1][1]) * fraction,
            ];
          }

          function followRoad() {
            if (engine.getCurrentWorldMeta()?.id !== 'world-baishawan' || engine.transitions.isBusy()) {
              return;
            }
            const position = car.getPosition();
            let closest = null;
            for (let index = 1; index < points.length; index += 1) {
              const [startX, startZ] = points[index - 1];
              const [endX, endZ] = points[index];
              const dx = endX - startX;
              const dz = endZ - startZ;
              const spanSquared = dx * dx + dz * dz;
              const fraction = Math.max(0, Math.min(1,
                ((position[0] - startX) * dx + (position[2] - startZ) * dz) / spanSquared,
              ));
              const nearestX = startX + dx * fraction;
              const nearestZ = startZ + dz * fraction;
              let station = mileage[index - 1] + (mileage[index] - mileage[index - 1]) * fraction;
              let advance = (station - previousStation + roadLength) % roadLength;
              if (advance > roadLength / 2) advance -= roadLength;
              if (previousStation < 10 && station > roadLength - 10) {
                station = 0;
                advance = 0;
              }
              const offset = Math.hypot(position[0] - nearestX, position[2] - nearestZ);
              const continuityPenalty = Math.max(0, Math.abs(advance) - 28) * 1.5;
              const score = offset + continuityPenalty;
              if (!closest || score < closest.score) {
                closest = { station, advance, score };
              }
            }

            if (closest.advance >= -1) {
              previousStation = closest.station;
            }
            const target = positionAt(
              closest.station + Math.min(18, Math.max(7, Math.abs(car.getForwardSpeed()) * 0.65)),
            );
            const heading = Math.atan2(-(target[0] - position[0]), -(target[1] - position[2]));
            let turnError = (heading - car.getYaw() + Math.PI) % (Math.PI * 2);
            if (turnError < 0) turnError += Math.PI * 2;
            turnError -= Math.PI;
            const steering = Math.max(-1, Math.min(1, -turnError * 1.8));
            engine.setTouchDrivePedals(steering, 1, false);

            const now = performance.now();
            if (now - previousSample > 180) {
              window.routeTrace.push([
                now - startedAt,
                position[0],
                position[1],
                position[2],
                car.getYaw(),
                car.getForwardSpeed(),
                closest.score,
              ]);
              previousSample = now;
            }
            if (previousStation > roadLength - 8 && now - startedAt > 3000) {
              window.routeFinished = true;
              engine.setTouchDrivePedals(0, 0, true);
              return;
            }
            requestAnimationFrame(followRoad);
          }
          requestAnimationFrame(followRoad);
        }""",
        layout["road"],
    )
    page.wait_for_function(
        "routeFinished || engine.getCurrentWorldMeta()?.id !== 'world-baishawan'",
        timeout=240000,
    )
    result = page.evaluate(
        """() => ({
          world: engine.getCurrentWorldMeta()?.id,
          completed: window.routeFinished,
          rescues: window.rescueCount,
          samples: window.routeTrace.length,
          trace: window.routeTrace,
        })"""
    )
    result["device"] = device
    result["vehicle"] = kind
    (folder / f"steered-drive-{kind}.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2),
        encoding="utf8",
    )
    print(json.dumps({key: value for key, value in result.items() if key != "trace"}, ensure_ascii=False, indent=2))
    browser.close()

assert result["completed"] and result["rescues"] == 0
