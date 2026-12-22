"""以历史车身包络复核本轮路侧设施，单位为米。"""
import json
import sys
from pathlib import Path
import numpy as np
import shapely

folder = Path(__file__).resolve().parent
sys.path.insert(0, str(folder.parent / '01'))
from geometry import walking_area, road_surface

data = json.loads(Path(sys.argv[1]).read_text(encoding='utf8'))
x, z, radius = np.array(data['obstacles']).T
points = shapely.points(x, -z)
road_gaps = shapely.distance(road_surface, points) - radius
print('road_clearance', round(float(road_gaps.min()), 3), [(int(i), round(float(x[i]), 1), round(float(z[i]), 1), round(float(road_gaps[i]), 2)) for i in np.where(road_gaps < 0.24)[0]])
walk_gap = shapely.distance(walking_area, points) - radius
print('walk_overlap_expected', int(np.count_nonzero(walk_gap < 0)), [(int(i), round(float(x[i]), 1), round(float(z[i]), 1), round(float(walk_gap[i]), 2)) for i in np.where(walk_gap < 0)[0]])
for model, width, length in [('convertible',1.02,2.22), ('taxi',1,2.16), ('suv',1.08,2.32), ('bus',1.18,2.68), ('escooter',.46,1.02)]:
    path = model + ('.json' if model=='convertible' else '-fast.json')
    trace = np.array(json.loads((folder.parent/'01'/path).read_text())['trace'])
    yaw = trace[:,4,None]
    center = trace[:,[1,3]] * [1,-1]
    right = np.hstack([np.cos(yaw),np.sin(yaw)]) * width
    front = np.hstack([-np.sin(yaw),np.cos(yaw)]) * length
    bodies = shapely.polygons(np.stack([center+front+right, center-front+right, center-front-right, center+front-right],axis=1))
    tree = shapely.STRtree(bodies)
    gap = shapely.distance(points,bodies[tree.nearest(points)]) - radius
    print(model,len(trace),round(gap.min(),3))
print(data['views'])
print([(s,n) for s,x,z,n in data['profile']])
