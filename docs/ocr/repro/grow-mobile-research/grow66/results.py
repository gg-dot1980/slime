"""Summarize Grow66 with the historical sighting definition and a fixed-waypoint camera check."""
import json,math,sqlite3,statistics,sys
from collections import Counter
from pathlib import Path
parent=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(parent/'grow64'))
from measure import read,sightings,by_edition,sample_metrics,summarize

def windows(samples,points,swallows,mode=None):
    out=[];end=-math.inf
    for i,s in enumerate(samples):
        q=s.get('search');start=s['at']
        if not q or (mode and q['mode']!=mode) or start<=end or start+2200>samples[-1]['at']:continue
        end=start+2200
        subsequent=[(j,a) for j,a in enumerate(samples[i:i+45],i) if start<a['at']<=end]
        # Production decisions are about 100 ms apart; detect a truncated slice.
        if len(samples)>i+45:assert samples[i+45]['at']>end
        coord=s.get('waypoint')
        row=dict(mode=q['mode'],swallows=sum(start<e['at']<=end for e in swallows),named=any(j in points for j,a in subsequent),projectedSeconds=q.get('entry'),
                 cameraObserved=False,firstInsideSeconds=None,outsideAtETA=None,
                 nearestNamedCenterError=None,firstCompatibleNamedSeconds=None)
        series=[(i,s),*subsequent]
        if coord and subsequent and all(a.get('player') for _,a in series) and all(
            b['at']-a['at']<=300 for (_,a),(_,b) in zip(series,series[1:])) and end-series[-1][1]['at']<=300:
            row['cameraObserved']=True
            margins=[]
            for j,a in series:
                dx=abs(coord['x']-a['player']['x'])*10400/99.84
                dy=abs(coord['y']-a['player']['y'])*7200/69.12
                outside=math.hypot(max(0,dx-192),max(0,dy-233.5))
                t=(a['at']-start)/1000
                margins.append((t,outside))
                if j>i and j in points:
                    x=(coord['x']-a['player']['x'])*10400/99.84
                    y=(coord['y']-a['player']['y'])*7200/69.12
                    error=min(math.hypot(x-h['x'],y-h['y']) for h in points[j])
                    if row['nearestNamedCenterError'] is None or error<row['nearestNamedCenterError']:
                        row['nearestNamedCenterError']=error
                    if error<=10400/99.84 and row['firstCompatibleNamedSeconds'] is None:
                        row['firstCompatibleNamedSeconds']=t
                if outside==0 and row['firstInsideSeconds'] is None:row['firstInsideSeconds']=t
            if q.get('entry') is not None:
                tt,dist=min(margins,key=lambda v:abs(v[0]-q['entry']))
                if abs(tt-q['entry'])<=.20:row['outsideAtETA']=dist
        out.append(row)
    return out

def cam_summary(rows):
    allw=[w for r in rows for w in r['searchWindows']]
    out={}
    for k in ['entry','approach','occluded']:
        ww=[w for w in allw if w['mode']==k]
        measured=[w for w in ww if w['cameraObserved']]
        at=[w['outsideAtETA'] for w in ww if w['outsideAtETA'] is not None]
        delta=[w['firstInsideSeconds']-w['projectedSeconds'] for w in measured
               if w['firstInsideSeconds'] is not None and w['projectedSeconds'] is not None]
        out[k]=dict(windows=len(ww),named=sum(w['named'] for w in ww),cameraObserved=len(measured),
                   entered=sum(w['firstInsideSeconds'] is not None for w in measured),
                   atETA=len(at),insideAtETA=sum(x==0 for x in at),
                   compatibleNamed=sum(w['firstCompatibleNamedSeconds'] is not None for w in measured),
                   medianOutsideAtETA=statistics.median(at) if at else None,
                   medianTimingDifferenceIfEntered=statistics.median(delta) if delta else None)
    return out

def collect(root):
    db,=(root/'batch').glob('*.sqlite3')
    with sqlite3.connect(db.resolve().as_uri()+'?mode=ro',uri=True) as conn:
        events=[(i,k,json.loads(d)) for i,k,d in conn.execute('select slot,stage,data from events order by seq')]
    editions={i:d['version'] for i,k,d in events if k=='start-intent'}
    rows=[]; reviews=read(root/'review.json')
    recovery=read(root/'recovery.json') if (root/'recovery.json').exists() else {'prior':[]}
    reserved={r['slot']:r for r in recovery['prior']}
    for i,k,d in events:
        if k!='result':continue
        if i in reserved:
            assert d.get('priorSummary')==reserved[i] and d['outcome']=='unknown'
            continue
        assert sum(j==i and t=='native-start' for j,t,_ in events)==1
        assert d['controlVerified'] and d['releaseVerified'] and not d['error']
        key=f'{i}-{editions[i]}'
        trace=read(root/'trace'/(key+'.json'));hits=read(root/(key+'-hits.json'));review=reviews[key]
        assert review['inspected']==len(hits['hits'])
        assert set(review['exclude'])<={h['id'] for h in hits['hits']}
        indices={h['i'] for h in hits['hits'] if h['id'] not in review['exclude']}
        points={i:[h for h in hits['hits'] if h['i']==i and h['id'] not in review['exclude']] for i in indices}
        sm=trace['samples'];v=sightings(sm,indices);ww=windows(sm,points,trace['swallows'])
        assert hits['frames']==v['observedFrames'] and len(ww)==v['completeSearchWindows'] and sum(w['named'] for w in ww)==v['windowsWithSighting']
        rows.append(dict(slot=i,edition=editions[i],outcome=d['outcome'],gameSeconds=d['gameSeconds'],lastSize=d['lastVisible']['size'],
                    view=v,searchWindows=ww,occlusionWindows=windows(sm,points,trace['swallows'],'occluded'),searchModes=dict(Counter(s['search']['mode'] for s in sm if s['search'])),**sample_metrics(trace)))
    assert sorted([r['slot'] for r in rows]+list(reserved))==list(range(1,9))
    base=read(parent/'grow65/exploration.json')
    eds=['v2.13','v2.22'];stats={e:summarize([r for r in rows if r['edition']==e]) for e in eds}
    return dict(candidateSha256=db.stem,rounds=rows,verifiedOutcomesByEdition=stats,recovery=recovery,sightingsByEdition=by_edition(rows),
          camerasByEdition={e:cam_summary([r for r in rows if r['edition']==e]) for e in eds},
          grow65Outcomes=base['outcomesByEdition'],grow65Sightings=base['sightingsByEdition'],
          calibration=read(root/'calibration.json'),historicalReplay={e:read(root/f'replay-{e}.json') for e in eds},
          qualifiesForConfirmation=not reserved and all(v['wins']>=2 for v in stats.values()))

if __name__=='__main__': print(json.dumps(collect(Path(sys.argv[1])),indent=2,allow_nan=False))
