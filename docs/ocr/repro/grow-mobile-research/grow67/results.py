"""Summarize fixed mobile slots without publishing per-frame data."""
import json
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'grow63'))
from metrics import sample_metrics, summarize

def collect(root):
    pin = json.loads(Path(__file__).with_name('freeze.json').read_text())['candidateSha256']
    db = root / 'batch' / (pin + '.sqlite3')
    with sqlite3.connect(db.resolve().as_uri()+'?mode=ro',uri=True) as conn:
        events = [(i,k,json.loads(d)) for i,k,d in conn.execute('select slot,stage,data from events order by seq')]
    versions = {i:d['version'] for i,k,d in events if k=='start-intent'}
    rows = []
    for slot,stage,result in events:
        if stage!='result':
            continue
        edition=versions[slot]
        assert sum(i==slot and k=='native-start' for i,k,_ in events)==1
        assert result['controlVerified'] and result['releaseVerified'] and not result['error']
        data=json.loads((root/'trace'/f'{slot}-{edition}.json').read_text())
        s=data['samples']
        m=sample_metrics(data)
        post=[p for p in s if p['size']>=60]
        pair_frames=[p for p in post if p['pairs']]
        # Group adjacent positive decisions. A missed frame ends a run.
        eligible_starts=sum(p['eligible']>0 and (i==0 or not post[i-1]['eligible']) for i,p in enumerate(post))
        after=[e for e in data['swallows'] if post and post[0]['at']<e['at']<=post[-1]['at']]
        recent=sum(any(q['eligible'] and 0<=e['at']-q['at']<=800 for q in post) for e in after)
        episodes=sum(bool(p['pairs']) and (i==0 or not post[i-1]['pairs']) for i,p in enumerate(post))
        # A new episode starts after a negative decision. Repeated frames are correlated.
        rows.append(dict(slot=slot,edition=edition,outcome=result['outcome'],
            gameSeconds=result['gameSeconds'],lastSize=result['lastVisible']['size'],
            peakObservedSize=max(result['lastVisible']['size'],max(p['size'] for p in s)),
            pairFrames=len(pair_frames),pairEpisodes=episodes,eligibleRuns=eligible_starts,
            swallowsWithRecentEligible=recent,**m))
    assert [r['slot'] for r in rows]==list(range(1,9))
    editions={}
    for edition in ('v2.13','v2.22'):
        group=[r for r in rows if r['edition']==edition]
        assert len(group)==4
        stats=summarize(group)
        stats.update(pairFrames=sum(r['pairFrames'] for r in group),
                     pairEpisodes=sum(r['pairEpisodes'] for r in group),
                     eligibleRuns=sum(r['eligibleRuns'] for r in group),
                     swallowsWithRecentEligible=sum(r['swallowsWithRecentEligible'] for r in group),
                     peakObservedSize=max(r['peakObservedSize'] for r in group),
                     validResults=sum(r['outcome'] in ('win','deadline','death','game-timeout','late-win') for r in group))
        editions[edition]=stats
    return dict(candidateSha256=pin,editions=editions,rounds=rows,
                qualifiesForConfirmation=all(v['validResults']==4 and v['wins']>=2 for v in editions.values()))

if __name__=='__main__':
    print(json.dumps(collect(Path(sys.argv[1])),indent=2,allow_nan=False))
