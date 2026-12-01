from collections import Counter
from pathlib import Path
import json
import sqlite3
import statistics as st
import hashlib
import sys

from episodes import summarize

def opportunities(rows):
    # Cluster returns within a 2 s window and score only complete windows.
    clusters = []
    for i,r in enumerate(rows):
        if not r.get('applied'):
            continue
        t = r['capturedAt']['end']
        if not clusters or t-clusters[-1][1] >= 2000:
            clusters.append((i,t))
    full = [k for k,t in clusters if rows[-1]['capturedAt']['end']-t >= 2000]
    delays = []
    for k in full:
        start=rows[k]['capturedAt']['end']
        for row in rows[k:]:
            lag=row['capturedAt']['end']-start
            if lag>2000:
                break
            if row['eligibleNpc']>0:
                delays.append(lag/1000)
                break
    return dict(complete2s=len(full), sawEdible2s=len(delays), appliedDecisions=sum(bool(r.get('applied')) for r in rows),
                censored=len(clusters)-len(full), medianTimeToEdibleAfterRetention=st.median(delays) if delays else None)

def episode_growth(rows):
    # Delay from each disjoint 5 s boundary to the first visible edible object, when available.
    if not rows:
        return []
    start=rows[0]['capturedAt']['end']
    intervals={}
    for r in rows:
        interval=int((r['capturedAt']['end']-start)//5000)
        intervals.setdefault(interval,[]).append(r)
    out=[]
    for batch in intervals.values():
        if batch[-1]['capturedAt']['end']-batch[0]['capturedAt']['end']>=4700:
            out.append(dict(startSize=batch[0]['hud'],hudGain=batch[-1]['hud']-batch[0]['hud'],
                sawEdible=any(r['eligibleNpc'] for r in batch),hasScout=any(r['kind']=='white-scout' for r in batch)))
    return out

def results(root):
    dbpath,=list((root/'batch').glob('*.sqlite3'))
    with sqlite3.connect(dbpath.resolve().as_uri()+'?mode=ro',uri=True) as db:
        events=[(s,t,json.loads(x)) for s,t,x in db.execute('select slot,stage,data from events order by seq')]
    editions={s:r['version'] for s,t,r in events if t=='start-intent'}
    starts=Counter(s for s,t,r in events if t=='native-start')
    slots=[]
    for s,t,d in events:
        if t!='result':continue
        trace=root/'trace'/f'{s}-{editions[s]}.jsonl'
        if not trace.exists():continue
        rows=[json.loads(x) for x in trace.read_text().splitlines()]
        assert starts[s]==1 and d['releaseVerified'] and d['controlVerified'] and d['error'] is None
        a=summarize(rows)
        windows=[w for w in episode_growth(rows) if w['hasScout']]
        slots.append(dict(slot=s,edition=editions[s],outcome=d['outcome'],seconds=d['gameSeconds'],lastSize=d['lastVisible']['size'],
                          verified=True,decisions=len(rows),sha256=hashlib.sha256(trace.read_bytes()).hexdigest(),
                          scoutEpisodes=a['episodes'],episodesSeeingEdible=a['episodesSeeingEdible'],
                          medianDelayAmongSeen=a['medianDelay'],switches=a['switches'],
                          scoutWindows5s=len(windows),scoutWindowsWithEdible=sum(bool(w['sawEdible']) for w in windows),
                          **opportunities(rows)))
    return slots

if __name__=='__main__':
    print(json.dumps(results(Path(sys.argv[1])),ensure_ascii=False,indent=2))
