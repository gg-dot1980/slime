"""Measure consecutive pursuit of white minimap markers in automated records."""
import json
import math
import statistics
import sys
from collections import Counter

def world(row):
    target, m = row['target'], row['map']
    return (target['x'] + m['player']['x'] / m['width'] * 10400,
            target['y'] + m['player']['y'] / m['height'] * 7200)

def summarize(rows):
    episodes = []
    current = []
    previous = None
    for i, r in enumerate(rows):
        timestamp = r['capturedAt']['end']
        tracking = (r['kind'] == 'white-scout' and not r['escaping'] and
                    r['mapStatus'] == 'visible' and not r['map'].get('stale'))
        point = world(r) if tracking else None
        if current and (not tracking or timestamp - last_time > 180 or math.dist(point, previous) > 155):
            episodes.append(current)
            current = []
        if tracking:
            current.append(i)
        previous, last_time = point, timestamp
    if current:
        episodes.append(current)
    switches = still_visible = 0
    for a,b in zip(rows,rows[1:]):
        if not all(r['kind']=='white-scout' and not r['escaping'] and
                   r['mapStatus']=='visible' and not r['map'].get('stale') for r in (a,b)):
            continue
        if b['capturedAt']['end']-a['capturedAt']['end']>180 or math.dist(world(a),world(b))<=155:
            continue
        switches += 1
        m = b['map']
        if 'growMarkers' in m or 'opportunities' in m:
            markers = m.get('growMarkers') if isinstance(m.get('growMarkers'),list) else m.get('opportunities') or []
            nearby = sum(not x.get('red') and math.dist(world(a),(x['x']*10400/m['width'],x['y']*7200/m['height']))<=155 for x in markers)
            still_visible += nearby==1
    counts = Counter()
    durations, delays, stalled = [], [], []
    for episode in episodes:
        first,last=episode[0],episode[-1]
        t0=rows[first]['capturedAt']['end']
        duration=(rows[last]['capturedAt']['end']-t0)/1000
        durations.append(duration)
        distances=[math.hypot(rows[j]['target']['x'],rows[j]['target']['y']) for j in episode]
        if duration>=1.5:
            counts['long']+=1
        stop=next((k for k in range(len(episode))
                   if rows[episode[k]]['capturedAt']['end']-t0>=1500 and
                   distances[0]-distances[k]<155 and not any(rows[j]['eligibleNpc'] for j in episode[:k+1])),None)
        if stop is not None:
            counts['stalled']+=1
            start=episode[stop]
            end=rows[start]['capturedAt']['end']+2000
            if rows[-1]['capturedAt']['end']>=end:
                obs=[r for r in rows[start:] if r['capturedAt']['end']<=end]
                stalled.append(any(r['eligibleNpc']>0 for r in obs))
        window=rows[first:]
        seen=next((r for r in window if r['capturedAt']['end']<=rows[last]['capturedAt']['end']+1000 and r['eligibleNpc']>0),None)
        if seen:
            delays.append((seen['capturedAt']['end']-t0)/1000)
    return dict(switches=switches,stillVisible=still_visible if any((r.get('map') or {}).get('growMarkers') is not None for r in rows) else None,episodes=len(episodes), frames=sum(map(len,episodes)), medianDuration=statistics.median(durations) if durations else None,
                over1p5s=counts['long'], stalled=counts['stalled'], stalledWith2s=len(stalled), stalledSeeNpc2s=sum(stalled),
                episodesSeeingEdible=len(delays), medianDelay=statistics.median(delays) if delays else None,
                maxDuration=max(durations,default=0))

if __name__=='__main__':
    for path in sys.argv[1:]:
        with open(path) as fh:
            print(json.dumps(summarize([json.loads(line) for line in fh])))
