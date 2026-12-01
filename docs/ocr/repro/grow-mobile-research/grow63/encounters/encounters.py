"""Summarize visible post-60 decisions, contiguous sightings and displayed gains."""
import json
import statistics
import sys
from collections import Counter
from pathlib import Path

def summarize(paths, gap_ms=500):
    times=Counter()
    longest=[]
    first=[]
    seen=[]
    selected=[]
    matched=set()
    selected_then_matched=set()
    durations=[]
    singletons=set()
    events=unmatched=singleton=censored=empty=0
    for label, path in enumerate(paths):
        data=json.loads(Path(path).read_text())
        s=data['samples']
        assert all(a['at']<=b['at'] for a,b in zip(s,s[1:]))
        start=next((i for i,a in enumerate(s) if a['size']>=60),None)
        if start is None:
            empty+=1
            continue
        s=s[start:]
        for a,b in zip(s,s[1:]):
            state=('eligible' if a['eligible'] else 'escape' if a['escape'] else a['kind'])
            times[state]+=(b['at']-a['at'])/1000
        runs=[]
        for a in s:
            if not a['eligible']:continue
            if not runs or a['at']-runs[-1][-1]['at']>gap_ms:runs.append([])
            runs[-1].append(a)
        if runs:first.append((runs[0][0]['at']-s[0]['at'])/1000)
        # Longest measured time between observations, including the start and end.
        points=[s[0]['at']]+[a['at'] for a in s if a['eligible']]+[s[-1]['at']]
        longest.append(max((b-a)/1000 for a,b in zip(points,points[1:])))
        for i,run in enumerate(runs):
            key=(label,i);seen.append(key)
            if any(a['kind']=='prey' for a in run):selected.append(key)
            if len(run)==1:
                singleton+=1
                singletons.add(key)
            durations.append((run[-1]['at']-run[0]['at'])/1000)
            if run[-1]['at']+500>s[-1]['at']:censored+=1
        for event in data['swallows']:
            t=event['at']
            if not s[0]['at']<t<=s[-1]['at']:continue
            events+=1
            for i in reversed(range(len(runs))):
                prev=[a for a in runs[i] if a['at']<=t]
                if prev and t-prev[-1]['at']<=500:
                    key=(label,i)
                    matched.add(key)
                    if any(a['kind']=='prey' for a in prev):selected_then_matched.add(key)
                    break
            else:unmatched+=1
    return dict(games=len(paths),below60=empty,firstObservedGames=len(first),seconds=dict(times),
                firstWaitMedian=statistics.median(first) if first else None,firstByGame=first,
                longestGapPerGame=longest,episodes=len(seen),once=singleton,
                medianEpisodeSpan=statistics.median(durations) if durations else None,
                selected=len(selected),withSwallow=len(matched),singletonSelected=len(singletons.intersection(selected)),singletonWithSwallow=len(singletons & matched),
                selectedThenSwallow=len(selected_then_matched),swallows=events,unmatched=unmatched,
                incompleteFollowup=censored)

if __name__=='__main__':
    print(json.dumps(summarize(sys.argv[1:]),indent=2))
