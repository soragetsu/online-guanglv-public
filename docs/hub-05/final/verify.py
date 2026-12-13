from pathlib import Path
import re,json
p=Path(__file__).resolve().parent
refs=re.findall(r'\]\(([^)]+)\)',(p/'README.md').read_text('utf8'))
refs+=[n+'.jpg' for n in re.findall(r"\['([a-zA-Z0-9-]+)','",(p/'index.html').read_text('utf8'))]
print('缺少的附件',[n for n in refs if '://' not in n and not (p/n).exists()])
def load(name):return json.loads((p/(name+'.json')).read_text('utf8'))
assert len({load(n)['build'] for n in ['mobile','climate','solo','single']})==1
a=load('mobile')
assert a['bus']==['driving','bus'] and a['drive']['end'][2]>a['drive']['pos'][2]+40
assert a['interaction1'][0]=='bagui-match3' and a['interaction2'][0]=='fruit-merge' and 'qilou-stall-liubao-tea' in a['interaction3'][1]
assert all(a[k]['focus'] and a[k]['size'][0]>a[k]['size'][1] for k in ['spawn','market','drive'])
assert all(load('routes')['swap'+str(i)]['disposed'] for i in range(1,11))
assert not load('climate')['errors']
assert load('solo')['violations']==0
assert len([k for k in load('bridges') if k.startswith('bridge')])==6
print('通过')
