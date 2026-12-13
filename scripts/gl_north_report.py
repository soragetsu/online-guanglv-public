"""用实跑轨迹插值标注逐帧里程，并独立汇总重点区域。"""
import csv,json,sys,bisect
from pathlib import Path
folder=Path(sys.argv[1])
stats,hud,track,errors=json.loads((folder/'trip.json').read_text(encoding='utf8'))
frames=json.loads((folder/'frames.json').read_text())
times=[t[0] for t in track]
rows=[]
for i,(a,b) in enumerate(zip(frames,frames[1:])):
    j=max(1,min(len(track)-1,bisect.bisect_right(times,a[0])))
    start,end=track[j-1],track[j]
    k=max(0,min(1,(a[0]-start[0])/(end[0]-start[0])))
    m=start[1]+(end[1]-start[1])*k
    rows.append((i,round(m,2),b[0]-a[0],*a[1:]))
with (folder/'slow.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f)
    w.writerow(['帧','约米','毫秒','完整绘制','主画面','阴影','其他','末次'])
    w.writerows((*r[:2],round(r[2],4),*r[3:]) for r in rows if r[2]>16.7)
with (folder/'sections.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f)
    w.writerow(['中心米前后各30米','帧数','平均FPS','1% Low','P99毫秒','最慢帧毫秒','完整绘制峰值','超过33.3毫秒'])
    for at in [0,63,118,200,225,390,605,800,990,1112,1220,1430,1650,1690,1840,1870,2270,2350,2400]:
        part=[r for r in rows if abs(r[1]-at)<=30]
        if not part:continue
        dt=sorted(r[2] for r in part)
        slow=dt[-max(1,len(dt)//100):]
        w.writerow([at,len(dt),round(1000*len(dt)/sum(dt),2),round(1000*len(slow)/sum(slow),2),round(dt[int(len(dt)*.99)],3),round(dt[-1],3),max(r[3] for r in part),sum(t>33.3 for t in dt)])
print(stats, '绘制各项独立峰值', [max(r[i] for r in rows) for i in range(3,8)])
print('最慢帧', sorted(rows,key=lambda r:-r[2])[:5])
