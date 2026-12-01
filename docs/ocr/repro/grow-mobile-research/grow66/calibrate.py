"""Measure the visible minimap blind area on the eight archived Grow65 games."""
import json, math, statistics, sys
from pathlib import Path
from PIL import Image
from scipy.ndimage import label
import numpy as np

def measure(root,slot,ed):
    key=f'{slot}-{ed}'
    samples=json.loads((root/'trace'/(key+'.json')).read_text())['samples']
    hits={h['i'] for h in json.loads((root/(key+'-hits.json')).read_text())['hits']}
    excl=json.loads((root/'review.json').read_text())[key]['exclude']
    assert not excl
    rows=[json.loads(l) for l in (root/f'maps-65-{slot}.jsonl').read_text().splitlines()]
    late=[i for i,s in enumerate(samples) if s['size']>=60]
    assert len(late)==len(rows)
    count={'valid':0,'inCamera':0,'namedFrames':0,'namedWithWhiteInCamera':0,'losses':0,'entryWithin1s':0}
    diam=[]; distances=[]; prev=None; prevprev=None
    def dist(p,q):return math.hypot(p['x']-q['x'],p['y']-q['y'])
    for j,(i,r) in enumerate(zip(late,rows)):
        m=r['map']
        if not m:prev=prevprev=None;continue
        player=m['player'];ws=[d for d in m['growMarkers'] if not d['red']]
        inside=any(abs(w['x']-player['x'])<=1.8432 and abs(w['y']-player['y'])<=2.2416 for w in ws)
        count['valid']+=1;count['inCamera']+=int(inside)
        if i in hits:count['namedFrames']+=1;count['namedWithWhiteInCamera']+=int(inside)
        if j%25==0:
            with Image.open(root/'trace'/key/f'{i}.png') as im:
                a=np.asarray(im.convert('RGB').crop((269,70,369,140)),dtype=float)
            mask=(abs(a-np.array([163,243,209])).max(axis=2)<=18)
            labs,_=label(mask,np.ones((3,3)));y,x=int(player['y']),int(player['x'])
            k=labs[y,x]
            if k and 4<=x<96 and 4<=y<66:
                yy,xx=np.where(labs==k);diam.append((int(np.ptp(xx))+1,int(np.ptp(yy))+1))
        if prev and prevprev and r['recordAt']-prev['t']<240:
            for w in prev['ws']:
                before=dist(w,prevprev['p']);near=dist(w,prev['p'])
                if (2.5<=near<=7 and before-near>=.5 and dist(w,player)<=near+.4
                    and sum(dist(w,v)<1.25 for v in prevprev['ws'])==1
                    and not any(dist(w,v)<1.5 for v in ws)):
                    # Follow the last *fixed* visible center with subsequent observed player positions.
                    until=r['recordAt']+1000
                    future=[]
                    for q in rows[j:]:
                        if q['recordAt']>until or not q['map']:break
                        pp=q['map']['player'];future.append(abs(w['x']-pp['x'])<=1.8432 and abs(w['y']-pp['y'])<=2.2416)
                    if rows[-1]['recordAt']>=until:
                        count['losses']+=1;distances.append(near);count['entryWithin1s']+=int(any(future))
        prevprev,prev=prev,dict(t=r['recordAt'],ws=ws,p=player)
    count['medianLastDistanceMiniPx']=statistics.median(distances) if distances else None
    count['greenSamples']=len(diam);count['medianGreenExtentPx']=[statistics.median(x) for x in zip(*diam)] if diam else []
    return {'slot':slot,'edition':ed,**count}

if __name__=='__main__':
    print(json.dumps([measure(Path(sys.argv[1]),i,'v2.13' if i%2 else 'v2.22') for i in range(1,9)],indent=2))
