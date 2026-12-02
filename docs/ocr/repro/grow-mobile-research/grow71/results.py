import json
import runpy
import sys
from pathlib import Path

here=Path(__file__).resolve().parent
collect=runpy.run_path(str(here.parent/'grow68/results.py'))['collect']
collect.__globals__['__file__']=__file__
if __name__=='__main__':
    root=Path(sys.argv[1])
    data=collect(root)
    for r in data['rounds']:
        path=root/'trace'/f"{r['slot']}-{r['edition']}.json"
        ss=json.loads(path.read_text())['samples']
        r['edgeFits71']=sum(s['edgeFits71'] for s in ss)
        r['edgeTargets71']=sum(s['edgeTarget71'] for s in ss)
    print(json.dumps(data,indent=2,allow_nan=False))
