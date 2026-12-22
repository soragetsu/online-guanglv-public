"""基于路缘缓冲和单侧泊袋构造可核验的二维铺装面。"""
import json
import math
from pathlib import Path

import numpy as np
from shapely.geometry import LineString, Polygon
from shapely.ops import substring, unary_union

folder = Path(__file__).parent
src = folder.parents[2] / "worlds/world-baishawan/src"
layout = json.loads((src / "layout.json").read_text(encoding="utf8"))
survey = json.loads((src / "survey.json").read_text(encoding="utf8"))
old = LineString(survey["street"])
ring = LineString([(point[0], point[1]) for point in layout["road"]])
old_bridge = substring(old, 23, 75)
vehicle_route = LineString(list(ring.coords) + list(old_bridge.coords))
walk = LineString([point[:2] for point in layout["walk"]])
crossing = LineString([point[:2] for point in layout["crossing"]])
links = [LineString([point[:2] for point in link]) for link in layout["links"]]
stops = layout["stops"]


def smooth_taper(distance, flat, end):
    proportion = min(1.0, max(0.0, (distance - flat) / (end - flat)))
    return 1.0 - proportion * proportion * (3.0 - 2.0 * proportion)


def side_strip(line, start, finish, side, width_at):
    sample_stations = np.arange(start, finish, 0.45)
    sample_stations = np.r_[sample_stations, finish]
    inner_edge = []
    outer_edge = []
    for station in sample_stations:
        point = line.interpolate(float(station))
        before = line.interpolate(max(0.0, float(station) - 0.12))
        after = line.interpolate(min(line.length, float(station) + 0.12))
        span = before.distance(after)
        nx = (after.y - before.y) / span
        ny = (before.x - after.x) / span
        extension = width_at(float(station))
        inner_edge.append((point.x + nx * side * 4.3, point.y + ny * side * 4.3))
        outer_edge.append((point.x + nx * side * (4.3 + extension),
                           point.y + ny * side * (4.3 + extension)))
    strip = Polygon(inner_edge + outer_edge[::-1])
    if not strip.is_valid:
        strip = strip.buffer(0)
    return strip


surfaces = [ring.buffer(4.3, quad_segs=8, join_style="round"),
            old.buffer(4.3, quad_segs=8, join_style="round")]
for station, side, _ in stops:
    surfaces.append(
        side_strip(
            ring,
            max(0.0, station - 32.0),
            min(ring.length, station + 32.0),
            float(side),
            lambda sample, center=float(station): 4.42 * smooth_taper(abs(sample-center), 9.0, 32.0),
        )
    )
for station, side, width, flat, end in [(10.0, 1, .9, 3, 6), (55.0, -1, .7, 5, 10)]:
    surfaces.append(
        side_strip(
            old,
            max(0.0, station-end),
            min(old.length, station+end),
            float(side),
            lambda sample, center=station, rise=width, steady=flat, fade=end:
                rise * smooth_taper(abs(sample-center), steady, fade),
        )
    )
road_surface = unary_union(surfaces)
walking_area = unary_union(
    [line.buffer(1.8, quad_segs=32) for line in [walk, crossing, *links]]
)

