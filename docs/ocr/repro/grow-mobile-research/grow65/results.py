"""Assemble the frozen mobile results from the attempt ledger and reviewed frame indices."""
import json
import sqlite3
import sys
from collections import Counter
from pathlib import Path
parent=Path(__file__).resolve().parents[1]/'grow64'
sys.path.insert(0,str(parent))
from measure import read, sightings, by_edition, sample_metrics, summarize

def window_groups(samples, indices):
    """Classify each complete window by its opening search decision."""
    groups = {k:dict(windows=0,hits=0) for k in ('approach','entry','moving','untracked','neighbors','isolated')}
    end = float('-inf')
    hits = [samples[i]['at'] for i in indices]
    for s in samples:
        q=s.get('search')
        if not q or s['at']<=end or s['at']+2200>samples[-1]['at']: continue
        end=s['at']+2200
        hit=any(s['at']<t<=end for t in hits)
        for k in (q['mode'], 'moving' if q['moving'] else 'untracked', 'neighbors' if q['neighbors'] else 'isolated'):
            groups[k]['windows']+=1
            groups[k]['hits']+=int(hit)
    return groups

def aggregate(folder):
    from_db,=(folder/'batch').glob('*.sqlite3')
    with sqlite3.connect(from_db.resolve().as_uri()+'?mode=ro',uri=True) as db:
        events=[(i,k,json.loads(d)) for i,k,d in db.execute('select slot,stage,data from events order by seq')]
    editions={i:d['version'] for i,k,d in events if k=='start-intent'}
    starts=Counter(i for i,k,_ in events if k=='native-start')
    reviews=read(folder/'review.json')
    rows=[]
    for i,k,d in events:
        if k!='result': continue
        assert starts[i]==1 and d['controlVerified'] and d['releaseVerified'] and not d['error']
        ed=editions[i]
        key=f'{i}-{ed}'
        trace=read(folder/'trace'/(key+'.json'))
        hits=read(folder/(key+'-hits.json'))
        assert reviews[key]['inspected']==len(hits['hits'])
        exc=set(reviews[key]['exclude'])
        assert exc<={h['id'] for h in hits['hits']}
        indices={h['i'] for h in hits['hits'] if h['id'] not in exc}
        samples=trace['samples']
        view=sightings(samples,indices)
        assert hits['frames']==view['observedFrames']
        searches=[s['search'] for s in samples if s.get('search')]
        counts=dict(approach=sum(q['mode']=='approach' for q in searches),entry=sum(q['mode']=='entry' for q in searches),
                    moving=sum(q['moving'] for q in searches),neighbors=sum(q['neighbors']>0 for q in searches),
                    likelySmall=sum(q['likelySmall'] for q in searches))
        assert counts['approach']+counts['entry']==view['searchDecisions']
        groups=window_groups(samples,indices)
        assert sum(groups[k]['windows'] for k in ('approach','entry'))==view['completeSearchWindows']
        assert sum(groups[k]['hits'] for k in ('approach','entry'))==view['windowsWithSighting']
        rows.append(dict(windowGroups=groups,slot=i,edition=ed,outcome=d['outcome'],gameSeconds=d['gameSeconds'],lastSize=d['lastVisible']['size'],
                         view=view,searchCounts=counts,**sample_metrics(trace)))
    assert sorted(r['slot'] for r in rows)==list(range(1,9))
    baseline=read(parent/'exploration.json')
    versions=['v2.13','v2.22']
    stats={ed:summarize([r for r in rows if r['edition']==ed]) for ed in versions}
    motion={}
    for candidate in ('64','65'):
        probes=[{'slot':i,'edition':editions[i],**read(folder/f'maps-{candidate}-{i}.json')} for i in sorted(editions)]
        motion['grow'+candidate]={'rounds':probes,'total':{
            k:sum(s[k] for s in probes) for k in ['tracked','followed','improved','tied','sameVisibleCenter']}}
    return dict(candidateSha256=from_db.stem,outcomesByEdition=stats,sightingsByEdition=by_edition(rows),
                grow64OutcomesByEdition=baseline['outcomesByEdition'],grow64SightingsByEdition=baseline['sightingsByEdition'],
                searchCounts={ed:dict(sum((Counter(r['searchCounts']) for r in rows if r['edition']==ed),Counter())) for ed in versions},
                rounds=rows,positionPrediction=motion,
                historicalReplay={ed:read(folder/f'replay-{ed}.json') for ed in versions},
                qualifiesForConfirmation=all(s['wins']>=2 for s in stats.values()))

if __name__=='__main__':
    print(json.dumps(aggregate(Path(sys.argv[1])),indent=2,allow_nan=False))
