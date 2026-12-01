"""Combine the verified fixed-slot outcome ledger with treatment observations."""
from pathlib import Path
from collections import Counter
import json,runpy,sys
d=Path(__file__).resolve().parent
def collect(root):
    parent=runpy.run_path(str(d.parent/'grow68/results.py'))
    # The shared verifier reads freeze.json beside its entry point.
    parent['collect'].__globals__['__file__']=str(d/'results.py')
    result=parent['collect'](root)
    for r in result['rounds']:
        trace=json.loads((root/'trace'/f"{r['slot']}-{r['edition']}.json").read_text())
        ss=[s for s in trace['samples'] if s['size']>=60]
        q=[s['pursuit'] for s in ss if s['pursuit']]
        r['features']=dict(pairForecast=sum(s['pairValue']>0 for s in ss), pairChange=sum(v['action']=='pair' for v in q),
            edgeMatch=sum(v['edgeMatched'] for v in q),edgeSelected=sum(v['edgeSelected'] for v in q),
            biteSeen=sum(s['bite'] for s in ss),afterCheck=sum(v['after'] for v in q),
            clearanceChange=sum(v['action']=='after-clearance' for v in q))
    for ed,stats in result['editions'].items():
        rows=[r['features'] for r in result['rounds'] if r['edition']==ed]
        stats['features']={k:sum(r[k] for r in rows) for k in rows[0]}
    return result
if __name__=='__main__': print(json.dumps(collect(Path(sys.argv[1])),indent=2,allow_nan=False))
