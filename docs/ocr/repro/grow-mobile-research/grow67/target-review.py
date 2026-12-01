"""Find starts of high modeled-gain NPC selections for private image review."""
import json
import math
import sys
from pathlib import Path

def candidates(trace):
    data=json.loads(trace.read_text())
    previous=False
    events=[]
    for i,s in enumerate(data['samples']):
        t=s.get('target') or {}
        r=s['size']
        # Same midrange digestion-loss assumption as the controller.
        gain=.75*(math.sqrt(r*r+.55*t.get('r',0)**2)-r)
        selected=r>=60 and s['kind']=='prey' and gain>=5
        if selected and not previous:
            later=[e['gain'] for e in data['swallows'] if 0<e['at']-s['at']<=1600]
            events.append(dict(frame=i,size=r,radius=round(t['r'],2),
                               centerDistance=round(math.hypot(t['x'],t['y']),2),
                               modeledGain=round(gain,2),toastGainsWithin1600ms=later))
        previous=selected
    return events

if __name__=='__main__':
    trace=Path(sys.argv[1])
    print(json.dumps(candidates(trace),indent=2))
