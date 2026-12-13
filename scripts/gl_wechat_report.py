"""汇总单次本机巡检。页面回调频率不等同 GPU 帧率。"""
import json
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1] / 'docs/verify-gl-world-05/wechat/runs'
path = Path(sys.argv[1]) if len(sys.argv)>1 else max(root.glob('*.jsonl'),key=lambda p:p.stat().st_mtime,default=None)
if not path:
    raise SystemExit('尚无实测记录')
rows = [json.loads(line)[1] for line in path.read_text('utf8').splitlines()]
print(path.name, '微信' if any(r.get('wx') for r in rows) else '非微信或未知')
valid = [r for r in rows if r.get('ms',0)>0 and not r.get('hidden') and min(r['size'])>2]
for stage in ['码头','漂流','上岸','徒步','返程']:
    group=[r for r in valid if r['stage']==stage]
    if group:
        hz=1000*sum(r['frames'] for r in group)/sum(r['ms'] for r in group)
        print(stage,round(hz,2),'Hz，最长间隔',round(max(r['peak'] for r in group),1),'ms')
errors=[r['error'] for r in rows if 'error' in r]
print('漂流最大里程',max((r.get('m') or 0 for r in rows),default=0),'米')
print('路线完成' if any(r.get('stage')=='完成' and r.get('idx')==57 for r in rows) else '未跑完')
for error in errors:
    print('异常',error)
