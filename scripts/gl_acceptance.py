"""在独立预览上按顺序跑双峡验收，不把并发负载混入性能结果。"""
import os
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1]).resolve()
port = str(int(sys.argv[2]))
cases = {
    'startup': ('startup', port),
    'arrival': ('startup', port, 'arrival'),
    'scan': ('scan', port),
    'gate': ('gate', port),
    'stairs': ('gate', port, 'stairs'),
    'walk': ('tongling', 'walk'),
    'wetreverse': ('tongling', 'wetreverse'),
    'run': ('north', 'run'),
    'short': ('north', 'short'),
    'wet': ('north', 'wet'),
    'spots': ('north', 'spots'),
    'shuttle': ('tongling', 'shuttle'),
    'photos': ('tongling', 'photos'),
    'touch': ('north', 'touch'),
    'group': ('tongling', 'group'),
    'loop': ('loop', port),
    'roads': ('tongling_roads',),
    'switch': ('check', 'switch', '1'),
    'views': ('tongling', 'views'),
    'sample': ('tongling', 'sample'),
    'final': ('check', 'final', '5'),
}
selected = sys.argv[3:] or list(cases)
if any(name not in cases or (out/name).exists() for name in selected):
    raise SystemExit('请使用已登记的测试项和新的输出目录，保留已有实测记录。')
out.mkdir(exist_ok=True,parents=True)
failed = []
for name in selected:
    tool, *args = cases[name]
    print('开始', name, flush=True)
    with (out/(name+'.txt')).open('w',encoding='utf8') as log:
        result = subprocess.run([sys.executable, '-u', 'scripts/gl_'+tool+'.py', str(out/name), *args],
            cwd=root, env={**os.environ,'GL_PORT':port,'PYTHONUTF8':'1'},stdout=log,stderr=subprocess.STDOUT)
    if result.returncode:
        failed.append(name)
    print(name, result.returncode, flush=True)
if failed:
    raise SystemExit('需要复核 '+', '.join(failed))
