"""只重定向第二阶段道路脚本的本地预览地址，保留既有断言和车辆参数。"""
from pathlib import Path
import os,subprocess,sys,json

source=Path(__file__).with_name('gl_drive.py').read_text(encoding='utf8')
assert source.count('127.0.0.1:5299/')==1
source=source.replace('127.0.0.1:5299/','127.0.0.1:5303/')
for kind in ('bus','suv','convertible','taxi','escooter'):
    target=Path(sys.argv[1]).resolve()/kind
    if (target/'physics.json').exists():
        raise FileExistsError(target)
    result=subprocess.run([sys.executable,'-',str(target),'physics',kind],input=source.encode('utf8'),
                          cwd=Path(__file__).parent,env={**os.environ,'PYTHONUTF8':'1'},stdout=subprocess.PIPE)
    if result.returncode:
        print(result.stdout.decode('utf8')[-600:])
        result.check_returncode()
    runs,errors=json.loads((target/'physics.json').read_text(encoding='utf8'))
    assert len(runs)==4 and all(r['done'] for r in runs) and not errors
    print(kind, '长短环双向全部通过',flush=True)
