"""Measure transitions from a lost, resolved white marker to a visible NPC."""
import json
import math
import sys
from collections import Counter
from episodes import world

def inspect(rows):
    counts=Counter()
    last_selected=-float('inf')
    for idx,(a,b) in enumerate(zip(rows,rows[1:])):
        if a['kind']!='white-scout' or a['target'].get('mobileScout56') or a['escaping']:
            continue
        def reliable(row):
            m=row.get('map')
            return row['mapStatus']=='visible' and m and m.get('player') and not m.get('stale')
        if not reliable(a) or not reliable(b):continue
        point=world(a)
        if math.hypot(a['target']['x'],a['target']['y'])>650:continue
        if a['eligibleNpc'] or b['escaping']:continue
        now=a['capturedAt']['end']
        if now-last_selected<1600 or rows[-1]['capturedAt']['end']-now<1200:continue
        if b['capturedAt']['end']-now>180:continue
        m=b['map']
        if any(not c['red'] and math.dist(point,(c['x']*10400/m['width'],c['y']*7200/m['height']))<=155 for c in m.get('growMarkers') or []):continue
        counts['disappearances']+=1
        last_selected=now
        reached = []
        for r in rows[idx+1:]:
            dt = (r['capturedAt']['end']-now)/1000
            if dt>1.2: break
            if not reliable(r): continue
            m=r['map']
            ox=m['player']['x']*10400/m['width']; oy=m['player']['y']*7200/m['height']
            reached.append(math.dist(point,(ox,oy)))
        if reached and min(reached)<=200:
            counts['oldPositionWithin200']+=1
        # Score reappearance independently of seeing a body in the main viewport.
        for r in rows[idx+2:]:
            dt=(r['capturedAt']['end']-now)/1000
            if dt>1.2:break
            if not reliable(r):continue
            m=r['map']
            nearby=[c for c in m.get('growMarkers') or [] if not c['red'] and
                    math.dist(point,(c['x']*10400/m['width'],c['y']*7200/m['height']))<=155]
            if len(nearby)==1:
                counts['whiteReturnsWithin1p2']+=1
                if dt<=.45:counts['whiteReturnsWithin0p45']+=1
                break
        for r in rows[idx+1:]:
            dt=(r['capturedAt']['end']-now)/1000
            if dt>1.2:break
            if not reliable(r):continue
            m=r['map']
            ox=m['player']['x']*10400/m['width'];oy=m['player']['y']*7200/m['height']
            def near(x,y):
                return math.dist(point,(ox+x,oy+y))<=105+200*dt
            candidates=[o for o in r['objects'] if o.get('npc') and not o.get('playerOutline57') and
                        o.get('labelSeen') and o.get('localReliable') and not o.get('clipped') and near(o['x'],o['y'])]
            if len(candidates)!=1:continue
            counts['nearbyBody']+=1
            t=r['target']
            if t and t.get('npc') and not t.get('mapOnly') and math.dist((t['x'],t['y']),(candidates[0]['x'],candidates[0]['y']))<1e-4:
                counts['firstBodyIsSelectedPrey']+=1
            break
    return counts

if __name__=='__main__':
    for fname in sys.argv[1:]:
        with open(fname) as f: print(json.dumps(inspect([json.loads(line) for line in f])))
