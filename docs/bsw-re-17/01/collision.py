"""测量步行带多宽高度的地面净空，并验证人和大车碰撞面。"""
import json
import math
from pathlib import Path

from shapely.geometry import LineString
from measure import open_game, sync_playwright
from geometry import folder, layout, ring

src = folder.parents[2] / "worlds/world-baishawan/src"
pier = json.loads((src / "pier.json").read_text(encoding="utf8"))
bridge = LineString(pier["bridge"])


def offset_point(line, station, offset):
    point = line.interpolate(station)
    before = line.interpolate(max(0, station - .1))
    after = line.interpolate(station + .1)
    span = before.distance(after)
    return (
        point.x + offset * (after.y - before.y) / span,
        point.y - offset * (after.x - before.x) / span,
    )


def heading(line, station):
    before = line.interpolate(station - .2)
    after = line.interpolate(station + .2)
    dx = after.x - before.x
    dy = after.y - before.y
    return math.atan2(-dx, dy)


routes = {
    "两岬主步道": layout["walk"],
    "S23过街接驳": layout["crossing"],
    **{f"P{stop[0]}接驳": link for stop, link in zip(layout["stops"], layout["links"])},
    "既有弧桥": [[x, y, h] for (x, y), h in zip(pier["bridge"], pier["bridgeZ"])],
}


def at_point(points, station, offset=0):
    line = LineString([point[:2] for point in points])
    x, y = offset_point(line, station, offset)
    return x, y, heading(line, station)


checks = []
for name, points in routes.items():
    line = LineString([point[:2] for point in points])
    samples = max(2, int(line.length / 1.75) + 1)
    for index in range(samples + 1):
        station = line.length * index / samples
        for offset in (-1.18, 0, 1.18):
            x, y, _ = at_point(points, station, offset)
            checks.append([name, round(x, 4), round(y, 4)])

hut = pier["huts"][0]
front_x, front_y = hut["front"]
wall = [hut["center"][0] + 3.81 * front_y, hut["center"][1] - 3.81 * front_x]
salt = [44, -26.5]
sea = [0, 3]
road = [*offset_point(ring, 350, -5), heading(ring, 350)]
road_center = [*offset_point(ring, 350, 0), heading(ring, 350)]
bridge_rail = [*offset_point(bridge, 40, 1.87), heading(bridge, 40)]
bridge_center = [*offset_point(bridge, 40, 0), heading(bridge, 40)]
scenarios = [
    ["盐床", *salt, 3.07, True, True, 0],
    ["海堤栏杆", *road[:2], None, True, True, road[2]],
    ["浅水沙底", *sea, None, False, True, 0],
    ["弧桥侧栏", *bridge_rail[:2], 3.35, True, True, bridge_rail[2]],
    ["观鱼屋侧墙", *wall, 3.35, True, True, 0],
    ["海堤车道", *road_center[:2], None, False, False, road_center[2]],
    ["弧桥中央", *bridge_center[:2], 3.35, False, False, bridge_center[2]],
    ["观鱼屋室内", *hut["center"], 3.35, False, True, 0],
]

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-gpu", "--ignore-gpu-blocklist"])
    page, device = open_game(browser)
    results = page.evaluate("""checks => {
      const groups = {};
      for (const [name, x, chartY] of checks) {
        const z = -chartY;
        const distance = engine.worldPhysics.castGroundRay([x, 36, z], 60);
        const row = groups[name] ??= {samples:0,noFloor:0,blocked:0};
        if (distance === null) {
          row.noFloor++;
          continue;
        }
        const floor = 36-distance;
        row.samples++;
        if (engine.worldPhysics.overlapsColumn(x,z,floor+.16,floor+1.72,.32)) {
          row.blocked++;
          (row.points??=[]).push([x,chartY,round(floor)]);
        }
      }
      function round(value) { return Math.round(value*1000)/1000; }
      return groups;
    }""", checks)
    hits = page.evaluate("""cases => cases.map(([name,x,y,base,expected,expectedBody,yaw]) => {
      const physics = engine.worldPhysics;
      const floor = 36-physics.castGroundRay([x,36,-y],60);
      const bottom = base ?? (name === "海堤栏杆" ? floor-1.1 : floor);
      const person = physics.overlapsColumn(x,-y,bottom+.16,bottom+1.72,.32);
      const halfWidth = 1.18;
      const halfLength = 2.68;
      const rightX = Math.cos(yaw), rightY = Math.sin(yaw);
      const frontX = -Math.sin(yaw), frontY = Math.cos(yaw);
      let vehicle = false, firstContact;
      for (let across=-halfWidth; across<=halfWidth; across+=.25) {
        for (let along=-halfLength; along<=halfLength; along+=.25) {
          const px=x+rightX*across+frontX*along;
          const py=y+rightY*across+frontY*along;
          if (!vehicle && physics.overlapsColumn(px,-py,bottom+.18,bottom+1.95,.2)) {
            vehicle=true;
            firstContact=[px,-py];
          }
        }
      }
      return {name,x,y,floor,bottom,expected,expectedBody,person,vehicle,firstContact};
    })""", scenarios)
    browser.close()

data = {"device": device, "samples": len(checks), "clearance": results, "checks": hits}
(folder / "collision.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf8")
print(json.dumps(data, ensure_ascii=False, indent=2))
assert all(row["noFloor"] == 0 and row["blocked"] == 0 for row in results.values())
assert all(row["person"] == row["expected"] and row["vehicle"] == row["expectedBody"] for row in hits)

