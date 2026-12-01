"""Build the public cohort summary from the private native-start ledger and screen trace."""
import json
import sqlite3
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'grow63'))
from metrics import sample_metrics, summarize

def read(path):
    return json.loads(path.read_text())

def remaining_game_seconds(sample):
    minutes, seconds = map(int, sample['clock'].strip().split(':'))
    assert 0 <= minutes <= 5 and 0 <= seconds < 60
    return minutes * 60 + seconds

def collect(root):
    pin = read(Path(__file__).with_name('freeze.json'))['candidateSha256']
    db = root / 'batch' / (pin + '.sqlite3')
    with sqlite3.connect(db.resolve().as_uri()+'?mode=ro', uri=True) as conn:
        events = [(i, k, json.loads(d)) for i, k, d in conn.execute(
            'select slot,stage,data from events order by seq')]
    versions = {i: d['version'] for i,k,d in events if k == 'start-intent'}
    native = {i for i,k,_ in events if k == 'native-start'}
    rows = []
    for slot, stage, result in events:
        if stage != 'result':
            continue
        edition = versions[slot]
        key = f'{slot}-{edition}'
        row = dict(slot=slot,edition=edition,outcome=result['outcome'],
                   gameSeconds=result.get('gameSeconds'),lastSize=(result.get('lastVisible') or {}).get('size'),
                   nativeStart=slot in native,touchVerified=bool(result.get('controlVerified')),
                   releaseVerified=bool(result.get('releaseVerified')))
        rows.append(row)
        trace_path = root / 'trace' / (key + '.json')
        if not trace_path.is_file():
            continue
        trace = read(trace_path)
        samples = trace['samples']
        if not samples:
            continue
        row.update(sample_metrics(trace))
        post = [s for s in samples if s['size'] >= 60]
        assert len(post) == len(list((root/'trace'/key).glob('*.png')))
        assert all('outlines' in s for s in samples)
        assert not any(s['outlines'] for s in samples if s['size'] < 60)
        marked = [bool(s['outlines']) for s in post]
        if post:
            at_threshold = remaining_game_seconds(post[0])
            row['visibleGameSecondsTo60'] = 300-at_threshold
            row['visiblePostGameSeconds'] = at_threshold - remaining_game_seconds(post[-1])
        row.update(peakObservedSize=max([s['size'] for s in samples] + ([row['lastSize']] if row['lastSize'] is not None else [])),
                   markedFrames=sum(marked),
                   markedRuns=sum(v and (i == 0 or not marked[i-1]) for i,v in enumerate(marked)),
                   markedObjects=sum(len(s['outlines']) for s in post))
    assert [r['slot'] for r in rows] == list(range(1,9))
    editions = {}
    valid_outcomes = {'win', 'deadline', 'death', 'game-timeout', 'late-win'}
    for edition in ('v2.13', 'v2.22'):
        group = [r for r in rows if r['edition'] == edition]
        assert len(group) == 4
        traced = [r for r in group if 'frames' in r and r['lastSize'] is not None]
        stats = summarize(traced) if traced else {}
        stats.update(planned=4, attempts=len(group), nativeStarts=sum(r['nativeStart'] for r in group),
                     validResults=sum(r['outcome'] in valid_outcomes and r['nativeStart'] and
                                      r['touchVerified'] and r['releaseVerified'] for r in group),
                     tracedResults=len(traced), outcomes=dict(Counter(r['outcome'] for r in group)),
                     wins=sum(r['outcome']=='win' for r in group),
                     markedFrames=sum(r['markedFrames'] for r in traced),
                     markedRuns=sum(r['markedRuns'] for r in traced),
                     markedObjects=sum(r['markedObjects'] for r in traced),
                     peakObservedSize=max((r['peakObservedSize'] for r in traced),default=None))
        editions[edition] = stats
    return dict(candidateSha256=pin,editions=editions,rounds=rows,
                qualifiesForConfirmation=all(v['validResults']==4 and v['wins']>=2 for v in editions.values()))

if __name__ == '__main__':
    print(json.dumps(collect(Path(sys.argv[1])), indent=2, allow_nan=False))
