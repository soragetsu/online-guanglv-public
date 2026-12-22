"""重算道路和步行净距、生成分层坐标表及审查总图。"""
import csv
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from shapely.geometry import LineString, Point, Polygon, box
from shapely import get_parts
from shapely.ops import nearest_points
from scipy.interpolate import CubicSpline

from geometry import (
    crossing,
    folder,
    layout,
    links,
    old,
    old_bridge,
    road_surface,
    ring,
    stops,
    survey,
    vehicle_route,
    walk,
    walking_area,
)

src = folder.parents[2] / "worlds/world-baishawan/src"
pier = json.loads((src / "pier.json").read_text(encoding="utf8"))
study_layout = json.loads(
    (folder.parents[1] / "bsw-re-16/01/layout.json").read_text(encoding="utf8")
)
buildings = {
    "新酒店概念占位": layout["hotel"],
    "新长池概念占位": layout["pool"],
    "原酒店台基": survey["hotel"],
    "原长池台基": survey["pool"],
    "盐疗建筑": survey["salt"],
    "盐画工坊": survey["workshop"],
}


def rounded_point(point):
    return [round(point.x, 2), round(point.y, 2)]


def spacing_to_road(line):
    path_edge, road_edge = nearest_points(line, road_surface)
    return {
        "步道外缘至车道铺装边缘米": round(line.distance(road_surface) - 1.8, 2),
        "步道最近中心点图纸XY": rounded_point(path_edge),
        "最近车道铺装边缘图纸XY": rounded_point(road_edge),
    }


walk_rows = []
for name, line in [
    ("两岬主步道", walk),
    ("S23斑马线接驳", crossing),
    *[(f"P{stop[0]}停车袋接驳", link) for stop, link in zip(stops, links)],
]:
    clearances = {}
    for building_name, rectangle in buildings.items():
        distance = line.distance(box(*rectangle)) - 1.8
        clearances[f"{building_name}静区边缘净距米"] = round(distance, 2)
    nearest_building = min(clearances, key=clearances.get)
    path_edge, nearest_building_edge = nearest_points(line, box(*buildings[nearest_building.split("静区")[0]]))
    walk_rows.append(
        {
            "名称": name,
            "步道中心线长米": round(line.length, 2),
            **spacing_to_road(line),
            "最近建筑静区边缘米": clearances[nearest_building],
            "最近建筑": nearest_building.replace("静区边缘净距米", ""),
            "最近建筑方向图纸XY": rounded_point(nearest_building_edge),
            **clearances,
        }
    )

building_to_road = {}
for name, rectangle in buildings.items():
    path_edge, building_edge = nearest_points(road_surface, box(*rectangle))
    building_to_road[name] = {
        "车道铺装边缘至建筑占位边线米": round(road_surface.distance(box(*rectangle)), 2),
        "最近车道铺装边缘图纸XY": rounded_point(path_edge),
        "最近建筑边线图纸XY": rounded_point(building_edge),
    }

old_road_station = np.r_[0, np.cumsum([Point(a).distance(Point(b)) for a, b in zip(old.coords, old.coords[1:])])]
controls = np.asarray(layout["controls"])
control_station = np.r_[0, np.cumsum(np.linalg.norm(np.diff(controls[:, :2], axis=0), axis=1))]


def old_point(station):
    point = old.interpolate(station)
    return np.array([point.x, point.y, 2.28 + max(-point.y - 31, 0) * 0.112])


first = old_point(75.5) - old_point(74.5)
last = old_point(23.5) - old_point(22.5)
spline = CubicSpline(control_station, controls, bc_type=((1, first), (1, last)))
curve_station = np.linspace(0, control_station[-1], 8000)
velocity = spline(curve_station, 1)
acceleration = spline(curve_station, 2)
radii = np.linalg.norm(velocity[:, :2], axis=1) ** 3 / np.abs(
    velocity[:, 0] * acceleration[:, 1] - velocity[:, 1] * acceleration[:, 0]
)
grade = np.abs(velocity[:, 2]) / np.linalg.norm(velocity[:, :2], axis=1)

salt_yard = box(*layout["saltYard"])
summary = {
    "坐标基准": layout["origin"],
    "放样依据": {
        "道路和主步线": "17-00 已验收总图的米制控制点，结合现行 survey.json 和 pier.json 核对",
        "现有街道": "worlds/world-baishawan/src/survey.json 街道桩号",
        "概念占位": "新酒店和长池边界仅供间距审查，尚非建筑蓝图",
        "海陆边界": "现有世界车辆回返和水域控制边界，不代表测绘地界",
    },
    "闭环与水平几何": {
        "新道路环线桩号米": round(ring.length, 2),
        "S23至S75现有街闭合段米": round(old_bridge.length, 2),
        "闭环路程米": round(ring.length + old_bridge.length, 2),
        "环线上最小曲率半径米": round(float(radii.min()), 2),
        "最大坡度百分比": round(float(grade.max() * 100), 2),
    },
    "步道净距": walk_rows,
    "建筑和盐田": {
        "车道至建筑": building_to_road,
        "环线至盐田外缘米": round(road_surface.distance(salt_yard), 2),
        "盐田图纸边界XY": layout["saltYard"],
    },
    "停车袋": [
        {
            "环线桩号米": station,
            "名称": name,
            "袋位中心向外偏移米": 6.5,
            "最大外侧铺装偏移米": 8.72,
            "步道中心偏移米": 10.8,
            "净宽米": layout["walkWidth"],
        }
        for station, side, name in stops
    ],
    "边界": {
        "海上软界图纸X": [-layout["seaLimit"][0], layout["seaLimit"][0]],
        "近岸海域界图纸Y": layout["seaLimit"][1],
        "陆域侧界图纸X": [-layout["landLimit"][0], layout["landLimit"][0]],
        "陆域近岸界图纸Y": -layout["landLimit"][1],
        "陆域内侧界图纸Y": -layout["landLimit"][2],
    },
    "过街说明": "S23 处为专用斑马线连接带，有意横穿机动车道。步道至铺装净距不作为该路口的分离条件，独立实走确认连接通过。",
}
(folder / "metrics.json").write_text(
    json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf8"
)

coordinate_rows = []


def add_coordinate(layer, name, xy, elevation=None, source="17-00 总图及现行场景交叉复核", note=""):
    coordinate_rows.append(
        {
            "图层": layer,
            "名称": name,
            "图纸X米": round(float(xy[0]), 3),
            "图纸Y米": round(float(xy[1]), 3),
            "相对常水面标高H米": "" if elevation is None else round(float(elevation), 3),
            "依据": source,
            "说明": note,
        }
    )


for index, point in enumerate(layout["controls"]):
    add_coordinate("新道路控制点", f"C{index:02d}", point[:2], point[2])
for station, point in zip(curve_station[::20], spline(curve_station[::20])):
    add_coordinate("新道路弧线抽样", f"P{station:.1f}", point[:2], point[2], note="由控制点三次样条复算，非实地测量")
for station in np.linspace(23, 75, 71):
    point = old.interpolate(station)
    add_coordinate("现有街回接段", f"S{station:.2f}", point.coords[0], old_point(station)[2],
                   "现有 survey.json", "旧街闭环复用段，需另行测绘核准")

for name, points in [("两岬步道", layout["walk"]), *[
    (f"P{stop[0]}接驳", link) for stop, link in zip(stops, layout["links"])
], ("S23步行过街", layout["crossing"])]:
    for index, point in enumerate(points):
        add_coordinate("步行中心线控制点", f"{name}-W{index:02d}", point[:2], point[2],
                       "17-00方案控制点并按步行净距回退")

for station, side, name in stops:
    point = ring.interpolate(station)
    add_coordinate("停车袋中心", f"P{station}-{name}", point.coords[0], note=f"向外偏移 {side * 6.5:.2f} 米")
for name, rectangle in buildings.items():
    x0, y0, x1, y1 = rectangle
    for corner, point in zip(("西南", "东南", "东北", "西北"), [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]):
        add_coordinate("建筑占位框", f"{name}-{corner}", point, source="现行 survey.json / 17-00 概念框",
                       note="概念占位，须建筑设计和实测复核")
for name, point in [
    ("盐田西南", (layout["saltYard"][0], layout["saltYard"][1])),
    ("盐田东南", (layout["saltYard"][2], layout["saltYard"][1])),
    ("盐田东北", (layout["saltYard"][2], layout["saltYard"][3])),
    ("盐田西北", (layout["saltYard"][0], layout["saltYard"][3])),
]:
    add_coordinate("盐田外缘", name, point, source="17-00概念范围")
for key, point in [("S23", old.interpolate(23).coords[0]), ("S75", old.interpolate(75).coords[0])]:
    add_coordinate("旧街分流合流点", key, point, old_point(float(key[1:]))[2], "现有 survey.json")

for event in study_layout["events"]:
    add_coordinate("既有海岸活动点", event["name"], event["xy"], source="17-00活动布局",
                   note=f"原沿线桩号 {event['s']:.2f} 米，留作规划对照")

for hut in pier["huts"]:
    for index, point in enumerate(hut["outline"]):
        add_coordinate("既有海上水屋外轮廓", f"{hut['name']}-V{index + 1}", point,
                       source="现有 pier.json", note="实际物理碰撞轮廓仅按当前场景采样")
for index in range(0, len(pier["bridge"]), 6):
    add_coordinate("既有弧桥中心线", f"水屋桥-{index}", pier["bridge"][index], pier["bridgeZ"][index],
                   source="现有 pier.json")
for side, limit in [("海上横向西界", -layout["seaLimit"][0]), ("海上横向东界", layout["seaLimit"][0])]:
    add_coordinate("活动软界", side, (limit, layout["seaLimit"][1]), source="现有车辆与游泳边界")
add_coordinate("海上外端软界", "海上端界", (0, layout["seaLimit"][1]), source="现有车辆与游泳边界")
add_coordinate("陆域内端界", "陆域内端", (0, -layout["landLimit"][2]), source="现有车辆回返边界")
add_coordinate("陆域侧界", "陆域侧界", (layout["landLimit"][0], -layout["landLimit"][1]), source="现有车辆回返边界")

with (folder / "坐标分层表.csv").open("w", newline="", encoding="utf-8-sig") as stream:
    writer = csv.DictWriter(stream, coordinate_rows[0].keys(), lineterminator="\n")
    writer.writeheader()
    writer.writerows(coordinate_rows)

image = Image.new("RGB", (2880, 1840), "#f8f7f2")
draw = ImageDraw.Draw(image)
font_path = next(path for path in ["C:/Windows/Fonts/msyh.ttc", "C:/Windows/Fonts/msyhl.ttc"] if Path(path).exists())
title_font = ImageFont.truetype(font_path, 36)
label_font = ImageFont.truetype(font_path, 22)
small_font = ImageFont.truetype(font_path, 18)
xmin, xmax, ymin, ymax = -485, 485, -220, 165
left, top = 115, 110
scale = min(2680 / (xmax - xmin), 1065 / (ymax - ymin))


def xy(point):
    x, y = point[:2]
    return (left + (x - xmin) * scale, top + (ymax - y) * scale)


def stroke(points, color, width=4, joint="curve"):
    coordinates = [xy(point) for point in points]
    if len(coordinates) > 1:
        draw.line(coordinates, fill=color, width=width, joint=joint)


def label(point, value, fill="#173242", font=label_font, anchor=None):
    draw.text(xy(point), value, fill=fill, font=font, anchor=anchor,
              stroke_width=3, stroke_fill="#f8f7f2")


def rectangle(values, fill, outline, width=3):
    x0, y0, x1, y1 = values
    draw.rectangle([xy((x0, y1)), xy((x1, y0))], fill=fill, outline=outline, width=width)


coast = layout["coast"]
sea_polygon = [xy(point) for point in coast] + [xy((485, ymax + 44)), xy((-485, ymax + 44))]
draw.polygon(sea_polygon, fill="#d8edf0")
stroke(coast, "#577f7c", 4)

# 规划界是当前运行时软边界，不代表法定或实测海岸边界。
draw.rectangle([xy((-466, 158)), xy((466, -213))], outline="#79aeb3", width=3)
for y in (-213, 166):
    stroke([(-472, y), (472, y)], "#bd8464", 2)
for x in (-472, 472):
    stroke([(x, -213), (x, 166)], "#bd8464", 2)

for x in range(-400, 401, 100):
    draw.line([xy((x, ymin)), xy((x, ymax))], fill="#d4d8d3", width=1)
    label((x, -216), str(x), "#647079", small_font, "ma")
for y in range(-200, 151, 50):
    draw.line([xy((xmin, y)), xy((xmax, y))], fill="#d4d8d3", width=1)
    label((-481, y + 2), str(y), "#647079", small_font)

# 原有弧桥和水屋放在环线北侧，保留设施轮廓作冲突复核。
bridge = list(zip(pier["bridge"], pier["bridgeZ"]))
stroke(pier["bridge"], "#397b85", 9)
for hut in pier["huts"]:
    draw.polygon([xy(point) for point in hut["outline"]], fill="#b7d6cf", outline="#396976", width=3)

# 人行空间以边带表达，连接穿越段和每个停靠点。
for path_line in [walk, crossing, *links]:
    area = path_line.buffer(layout["walkWidth"] / 2)
    draw.polygon([xy(point) for point in area.exterior.coords], fill="#d7ede2")
for pavement in get_parts(road_surface):
    if isinstance(pavement, Polygon):
        boundary = [xy(point) for point in pavement.exterior.coords]
        draw.polygon(boundary, fill="#454b4d")
        draw.line(boundary, fill="#ece9e0", width=3, joint="curve")
stroke(ring.coords, "#e4af43", 4)
stroke(old.coords, "#a39a8e", 4)

rectangle(layout["hotel"], "#f7e7c9", "#8f6348")
rectangle(layout["pool"], "#d5edf2", "#39748e")
rectangle(survey["hotel"], "#eae3d9", "#97887d")
rectangle(survey["pool"], "#dbe9ed", "#798f98")
rectangle(survey["salt"], "#eee5cb", "#9e8050")
rectangle(survey["workshop"], "#f0e5cd", "#ae895d")
rectangle(layout["saltYard"], "#e7d7ab", "#806c42")

stroke(walk.coords, "#208b72", 8)
for link in links:
    stroke(link.coords, "#4e9d83", 6)
stroke(crossing.coords, "#c34291", 8)

for station, side, name in stops:
    point = ring.interpolate(station)
    x, y = point.coords[0]
    screen = xy((x, y))
    draw.ellipse([screen[0] - 9, screen[1] - 9, screen[0] + 9, screen[1] + 9], fill="#b65f39", outline="#fff9ea", width=2)
    if station < 500 or station > 1500:
        dx, dy = (14, -17) if x < 0 else (14, 8)
        label((x + dx / scale, y + dy / scale), f"P{station} {name}", "#7d472d", small_font)

for name, bounds in [
    ("新酒店 98 × 30", layout["hotel"]),
    ("新长池 14 × 38", layout["pool"]),
    ("原酒店台基", survey["hotel"]),
    ("原长池台基", survey["pool"]),
]:
    x0, y0, x1, y1 = bounds
    label((x0, y1 + 3.2), name, "#273642", small_font)
label((40, -25.2), "盐田", "#554a35", small_font)
label((56, -34.5), "盐画工坊", "#5a4632", small_font)
label((84, -15.0), "盐疗建筑", "#5a4632", small_font)
label((-25, -35), "S23", "#953171", label_font)
label((445, 153), "海上软界 ±466 米", "#477f86", small_font)
label((378, -208), "陆域回返界", "#925b43", small_font)
label((-414, 130), "西岬活动与既有弧桥", "#346975", small_font)
label((318, 143), "东岬与临海步道", "#246c60", small_font)
label((172, -194), "闭环南段，最高坡段", "#344148", small_font)
draw.text((110, 25), "白沙湾 17-01 空间放样与净距复核", fill="#142b38", font=title_font)
draw.text((110, 71), "图纸坐标以主滩常水线为原点，X 向右、Y 向海、H 相对常水面，单位米", fill="#38545e", font=label_font)

legend = [
    ("车道铺装中心线", "#383f42"),
    ("现有街和闭合回接段", "#9b9284"),
    ("两岬连续步行带", "#208b72"),
    ("六条停车袋接驳", "#4e9d83"),
    ("S23 斑马线接驳", "#c34291"),
    ("现有弧桥与水屋", "#397b85"),
    ("概念建筑、盐田边界和旧台基", "#9e8050"),
    ("拟议海岸线", "#577f7c"),
]
for index, (name, color) in enumerate(legend):
    row, column = divmod(index, 4)
    x = 130 + column * 650
    y = 1265 + row * 55
    draw.line((x, y + 17, x + 64, y + 17), fill=color, width=8)
    draw.text((x + 82, y), name, fill="#2d3b40", font=small_font)

min_building = min(building_to_road.items(), key=lambda row: row[1]["车道铺装边缘至建筑占位边线米"])
minimum_walk = min(walk_rows, key=lambda row: row["步道外缘至车道铺装边缘米"])
draw.text((126, 1408), f"闭环 {ring.length + old_bridge.length:.2f} m　两岬步道 {walk.length:.2f} m　S23 过街接驳 {crossing.length:.2f} m",
          fill="#234650", font=label_font)
draw.text((126, 1461), f"道路最小曲率半径 {radii.min():.2f} m　最大纵坡 {grade.max() * 100:.2f}%　盐田离车道 {road_surface.distance(salt_yard):.2f} m",
          fill="#234650", font=label_font)
draw.text((126, 1514), f"最小建筑边线净距 {min_building[0]}　{min_building[1]['车道铺装边缘至建筑占位边线米']:.2f} m",
          fill="#234650", font=label_font)
draw.text((126, 1567), f"最小步道至铺装净距 {minimum_walk['名称']}　{minimum_walk['步道外缘至车道铺装边缘米']:.2f} m",
          fill="#234650", font=label_font)
draw.text((126, 1643), "过街处为有意相交的斑马线连接带。现有弧桥、水屋和海陆软边界来自游戏坐标，不代表实地测绘或核准边界。",
          fill="#8a5542", font=small_font)
draw.text((126, 1688), "酒店与长池均为概念占位。图示净距用于游戏空间与预留复核，后续仍需勘测、建筑及交通专业校核。",
          fill="#8a5542", font=small_font)

image.save(folder / "放样审查图.png", optimize=True)
print(json.dumps(summary, ensure_ascii=False, indent=2))

