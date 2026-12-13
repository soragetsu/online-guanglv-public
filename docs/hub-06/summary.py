from pathlib import Path
import json, math

root = Path(__file__).resolve().parent

def read(name):
    return json.loads((root / (name + '.json')).read_text('utf8'))

def route(name):
    steps = read(name)
    dt = sorted(x[1] for x in steps)
    n = math.ceil(len(dt) * .01)
    distance = sum(math.hypot(x[2] - y[2], x[4] - y[4]) for x, y in zip(steps, steps[1:]))
    return dict(meters=distance, seconds=sum(dt)/1000, fps=1000*len(dt)/sum(dt),
                low=1000*n/sum(dt[-n:]), worst=dt[-1], end=steps[-1][2:])

report = {}
for name in ['before/solo', 'after/solo']:
    d = read(name)
    assert d['passed'] and d['size'] == [1920, 1080]
    report[name] = dict(build=d['build'], fps=d['spawn']['fps'],
                        calls={k:v['dc'] for k,v in d['cams'].items()})
for name in ['before/walk', 'after/walk', 'after/timing', 'after/film']:
    report[name] = route(name)
    assert 140 < report[name]['end'][0] < 143 and 7 < report[name]['end'][2] < 9
assert len(read('after/collision')) == 4
roads = read('after/roads')
assert sum(k.startswith('bridge') for k in roads) == 6 and not roads['returnSpace']
assert '5 / 5' in read('after/routes')['done']
(root/'summary.json').write_text(json.dumps(report, indent=2), 'utf8')
print(report)
