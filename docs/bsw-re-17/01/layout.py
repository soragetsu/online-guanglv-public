"""把 17-00 总图的米制控制点拟合成可复算的三维放样线。"""
from pathlib import Path
import json
import numpy as np
from scipy.interpolate import CubicSpline
from shapely.geometry import LineString, box

root = Path(__file__).resolve().parents[3]
src = root / 'worlds/world-baishawan/src'
survey = json.loads((src / 'survey.json').read_text(encoding='utf8'))
street = LineString(survey['street'])


def sample_old(s):
    point = street.interpolate(s)
    return [point.x, point.y, 2.28 + max(-point.y - 31, 0) * .112]


# 两端一阶切线接旧路。标高为高出常水面米数。
controls = [
    sample_old(75), [30,-37.8,3.03], [46,-50,4.34], [69,-65,5.1],
    [91,-76,5.55], [118,-78,5.7], [145,-77,5.8], [174,-58,5.7],
    [211,-32,5.45], [250,-13,5.25], [285,-12,5.3], [313,-13,5.6],
    [348,8,6.8], [378,26,7.8], [404,26,8.3], [427,10,8.6],
    [436,-18,9.2], [420,-63,10], [400,-84,10.5], [319,-125,11.5],
    [270,-132,12.3], [201,-140,13], [124,-181,14.8], [58,-193,15.6],
    [14,-196,16], [-72,-170,15], [-165,-162,14], [-271,-190,12.8],
    [-321,-185,11.8], [-382,-165,10], [-419,-113,9.3], [-436,-78,8.4],
    [-435,-25,7.1], [-423,7,6.5], [-391,28,6], [-364,25,5.8],
    [-334,3,5.65], [-307,-46,5.7], [-280,-105,6.4], [-252,-120,6.6],
    [-209,-121,6.5], [-168,-123,6.4], [-115,-85,6.15], [-73,-84,5.9],
    [-48,-74,5.65], [-33,-54,4.85], sample_old(23)
]
control = np.array(controls)
u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(control[:,:2], axis=0), axis=1))]
first = (np.array(sample_old(75.5))-sample_old(74.5))
last = (np.array(sample_old(23.5))-sample_old(22.5))
curve = CubicSpline(u, control, bc_type=((1, first), (1, last)))
path = curve(np.linspace(0,u[-1],int(u[-1]/.75)+1)).round(4)
line = LineString(path)
print('全环',line.length+52)
for name, point in [('盐疗',5),('东滩',9),('东岬',13),('林脊',24),('西岬',34),('酒店',40)]:
    print(name, line.project(LineString(control[point:point+2,:2]).interpolate(0)), control[point])
for key, rect in [('盐田',[39,-31,57,-21]),('工坊',survey['workshop']),('盐疗',survey['salt']),('酒店',survey['hotel'])]:
    print(key, line.distance(box(*rect))-4.3)
v = curve(u := np.linspace(0,u[-1],5000),1)
a = curve(u,2)
radius = np.linalg.norm(v[:,:2],axis=1)**3 / np.abs(v[:,0]*a[:,1]-v[:,1]*a[:,0])
print('最小半径',radius.min(),curve(u[radius.argmin()]),'最大坡度',abs(v[:,2]).max())

# 两岬主步线绕开旧酒店台基、长池和赶海池，中央段接两端桥头的陆侧。
walk = [
    [-408,54,5.3],[-374,57,5],[-329,38,4.45],[-295,15,3.7],
    [-267,0,3.3],[-235,-4,3.2],[-208,-4,3.2],[-174,-8,3.1],
    [-146,-9,2.45],[-130,-6,1.4],[-118.16,-3,.49],[-105,-6,.62],
    [-80,-7,.72],[-67.24,-5,.54],[-39,-7,.64],[-20,-8,.76],[-10,-6,.77],[0,-6.5,.8],
    [39,-9,.85],[63,-9,1.08],[84,-9,1.48],[100,-9,1.55],
    [127,-9,1.45],[150,-8,1.55],[177,-6,1.83],[199,1,2.7],
    [222,39,4.04],[252,65,5.12],[282,69,5.45],[296,38,5.78],
    [318,28,6.12],[349,57,6.93],[372,96,7.41],[408,111,7.85],
    [436,91,8.12],[416,66,8.16]
]
stops = [
    [110, -1, '盐疗馆'], [265, -1, '东滩'], [415, -1, '东岬'],
    [970, 1, '林脊'], [1615, -1, '西岬'], [1860, -1, '酒店花园']
]
links = [
    [[132,-66,5.5],[132,-38,3.7],[132,-16,2.1],[127,-9,1.45]],
    [[251,12,5.32],[252,65,5.12]], [[416,66,8.16]],
    [[19,-173,16]], [[-408,54,5.3]],
    [[-201,-110,6.4],[-164,-106,6.1],[-161,-52,5],[-174,-8,3.1]]
]
for (station,side,name),link in zip(stops,links):
    p = line.interpolate(station)
    q = line.interpolate(station+1)
    link.insert(0, [round(p.x+side*10.8*(q.y-p.y),3),round(p.y-side*10.8*(q.x-p.x),3),round(p.z,3)])
crossing_controls = np.array([
    [sample_old(23)[0] - 6.7 * last[1], sample_old(23)[1] + 6.7 * last[0], sample_old(23)[2]],
    [-26.6, -32.48, 3.15], [-19, -24, 2.5], [-21, -16, 1.4], [-20, -8, .8],
])
crossing_u = np.r_[0, np.cumsum(np.linalg.norm(np.diff(crossing_controls[:, :2], axis=0), axis=1))]
crossing_spline = CubicSpline(crossing_u, crossing_controls)
crossing = crossing_spline(np.linspace(0, crossing_u[-1], int(crossing_u[-1] / .75) + 1)).round(4)

layout = dict(stops=stops,links=links,crossing=crossing.tolist(),origin='主滩常水线，米，图右 X、向海 Y、相对水面 H，引擎 (X, 0.8+H, -Y)',
              hotel=[-271,-92,-173,-62],pool=[-229,-52,-215,-14],
              saltYard=[39,-31,57,-21],seaLimit=[466,158],landLimit=[472,-213,166],
              roadWidth=8.6,walkWidth=3.6,controls=control.round(4).tolist(),road=path.tolist(),walk=walk,
              coast=[[-520,-8],[-470,9],[-430,60],[-375,76],[-309,44],[-268,18],[-202,10],[-152,0],
                     [144,0],[189,13],[225,70],[271,88],[303,66],[322,53],[367,120],[407,132],[446,114],[475,45],[520,5]])
def compact(data):
    return '{\n'+',\n'.join('  "' + key + '": ' + (
        '[\n    '+',\n    '.join(json.dumps(point,ensure_ascii=False) for point in value)+'\n  ]'
        if isinstance(value,list) and isinstance(value[0],list) else json.dumps(value,ensure_ascii=False)
    ) for key,value in data.items())+'\n}\n'
(src/'layout.json').write_text(compact(layout), encoding='utf8')
