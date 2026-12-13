"""复用上一阶段的五车型长短环双向物理断言，限定通灵独立预览。"""
from pathlib import Path
import os
port=int(os.getenv('GL_PORT','5304'))
source = Path(__file__).with_name('gl_north_roads.py').read_text(encoding='utf8')
assert source.count('127.0.0.1:5303/') == 1
exec(source.replace('127.0.0.1:5303/', f'127.0.0.1:{port}/'))
