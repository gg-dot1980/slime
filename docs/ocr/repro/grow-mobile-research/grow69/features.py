"""Count post-60 feature opportunities and distinct episodes in the fixed cohort."""
import json
import sys
from pathlib import Path

def summarize(trace):
    groups = {}
    for path in sorted(trace.glob('*-v2.*.json')):
        data = json.loads(path.read_text())
        samples = data['samples']
        events = data['swallows']
        edition = path.stem.split('-',1)[1]
        g = groups.setdefault(edition, dict(postFrames=0,eligibleFrames=0,twoEligibleFrames=0,
            postSwallows=0,priorPreyTarget=0,priorEligible=0,
            pairForecastEpisodes=0,edgeEpisodes=0,edgeFollowedByToast=0,
            biteFrames=0,biteDuringEscape=0,afterEscapeFrames=0))
        prev_edge = prev_pair = False
        for s in samples:
            if s['size'] < 60: continue
            q = s['pursuit'] or {}
            edge = q.get('edgeSelected',False)
            pair = s['pairValue']>0
            g['postFrames'] += 1
            g['eligibleFrames'] += s['eligible']>0
            g['twoEligibleFrames'] += s['eligible']>=2
            g['pairForecastEpisodes'] += pair and not prev_pair
            if edge and not prev_edge:
                g['edgeEpisodes'] += 1
                g['edgeFollowedByToast'] += any(0<e['at']-s['at']<=1600 for e in events)
            if s['bite']:
                g['biteFrames'] += 1
                g['biteDuringEscape'] += bool(s['escape'])
            g['afterEscapeFrames'] += bool(q.get('after') and s['escape'])
            prev_edge,prev_pair = edge,pair
        post = [s for s in samples if s['size']>=60]
        if post:
            for event in events:
                if not post[0]['at'] < event['at'] <= post[-1]['at']: continue
                g['postSwallows'] += 1
                window = [s for s in post if 0 < event['at']-s['at'] <= 1000]
                g['priorEligible'] += any(s['eligible'] for s in window)
                g['priorPreyTarget'] += any(s['kind']=='prey' for s in window)
    return groups
if __name__=='__main__': print(json.dumps(summarize(Path(sys.argv[1])),indent=2))
