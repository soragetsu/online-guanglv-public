"""让两个本地预览依次运行同一套 668 米输入，保留第二阶段的测量口径。"""
from pathlib import Path
import os,subprocess,sys

source=Path(__file__).with_name('gl_check.py').read_text(encoding='utf8')
entry="boot('gulongshan&stop=launch')"
assert entry in source
source=source.replace(entry,"boot('gulongshan&stop=launch&route=short')")
for port in ['5299','5303']:
    target=Path(sys.argv[1])/port
    if (target/'trip.json').exists():
        raise FileExistsError(target)
    subprocess.run([sys.executable,'-',str(target),'ride','3'],input=source.encode('utf8'),
                   env={**os.environ,'GL_PORT':port,'PYTHONUTF8':'1'},check=True)
