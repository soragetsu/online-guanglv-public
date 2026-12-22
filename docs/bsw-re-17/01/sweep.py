"""复算实驶轨迹的车体外廓和最小转向半径。"""
import csv
import json
import math
import numpy as np
import shapely
from geometry import folder, road_surface, walking_area, old, ring

# vehicle-registry 和 handling-profiles 的半宽、半长、轴距、最大转向角。
models = {
    "convertible": (1.02, 2.22, 2.68, 29),
    "taxi": (1, 2.16, 2.52, 34),
    "suv": (1.08, 2.32, 3.12, 21.8),
    "bus": (1.18, 2.68, 3.92, 21.5),
    "escooter": (.46, 1.02, 1.24, 35)
}
boundary = shapely.STRtree([segment for line in shapely.get_parts(road_surface.boundary)
    for segment in shapely.get_segments(line)])
shapely.prepare(road_surface)
rows = []
for name, (width,length, wheelbase, angle) in models.items():
    filename = name if name=="convertible" else name+"-fast"
    data = json.loads((folder/(filename+".json")).read_text())
    assert data["world"]=="world-hub-port" and len(data["departures"])==7 and not data["rescues"]
    trace = np.array(data["trace"])
    yaw = trace[:,4,None]
    center = trace[:,[1,3]]*[1,-1]
    right = np.hstack([np.cos(yaw),np.sin(yaw)])*width
    front = np.hstack([-np.sin(yaw),np.cos(yaw)])*length
    corners = np.stack([center+front+right,center-front+right,center-front-right,center+front-right],axis=1)
    points = shapely.points(corners.reshape(-1,2))
    distances = shapely.distance(points,boundary.geometries[boundary.nearest(points)])
    distances[~shapely.contains(road_surface,points)] *= -1
    min_index = np.argmin(distances)
    point = points[min_index]
    walk_gap = shapely.distance(shapely.polygons(corners),walking_area)
    near_crossing = np.linalg.norm(center-np.array(old.interpolate(23).coords[0]),axis=1)<3
    row = {"车型":name,"样本帧":len(yaw),"理论最小转弯半径米":round(wheelbase/math.tan(math.radians(angle)),2),
           "最小铺装余量米":round(float(distances.min()),3),"最近角点X":round(point.x,2),"最近角点Y":round(point.y,2),
           "最近桩号":("S"+str(round(old.project(point),1)) if old.distance(point)<ring.distance(point) else "P"+str(round(ring.project(point),1))),
           "步带净距米":round(float(walk_gap.min()),3),"过街峰值公里每时":round(float(trace[near_crossing,5].max()*3.6),2),
           "最短倒车米":min(data["reverse"])}
    rows.append(row)
    print(row)
(folder/"sweep.json").write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
with (folder/"sweep.csv").open("w",newline="",encoding="utf-8-sig") as stream:
    writer=csv.DictWriter(stream,rows[0].keys(),lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
assert all(row["最小铺装余量米"]>=0 and row["步带净距米"]>0 for row in rows)

