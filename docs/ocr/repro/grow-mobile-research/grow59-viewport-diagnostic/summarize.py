"""Pair consecutive visual detections without consulting game state."""
import argparse
from collections import Counter
import json
from math import hypot
from pathlib import Path
from statistics import median


def same_frame(a, b):
    return (hypot(a['x']-b['x'], a['y']-b['y']) <= 12 and
            abs(a['r']-b['r']) <= max(3, a['r']*.12))


def adjacent(a, b, dt):
    hue_gap = abs(a['hue']-b['hue'])
    return (a['hue'] < 360 and b['hue'] < 360 and min(hue_gap, 360-hue_gap) <= 25 and
            abs(a['r']-b['r']) <= max(4, a['r']*.13) and
            hypot(a['x']-b['x'], a['y']-b['y']) <= 18+dt*.43)


def summarize(rows):
    windows = {}
    previous = []
    last_at = None
    tracks = []
    for row in rows:
        at = row['at']
        dt = at-last_at if last_at is not None else 0
        last_at = at
        stage = ['under50','50to79','80to110','over110'][
            sum(row['size'] >= bound for bound in (50,80,111))]
        window = windows.setdefault(stage, Counter())
        window.update({'frames':1,'widePositive':bool(row['wide']),
                       'cropPositive':bool(row['narrow']), 'extraAtBoundary':bool(row['clippedByCrop']),
                       'wideDetections':len(row['wide']),'cropDetections':len(row['narrow']),
                       'boundaryExtraDetections':len(row['clippedByCrop'])})
        current = row['wide']
        links = [[i for i,(old,_) in enumerate(previous) if adjacent(old,p,dt)]
                 for p in current] if 0<dt<=450 else [[] for p in current]
        uses = Counter(i for choices in links for i in choices)
        latest = []
        for p,choices in zip(current,links):
            if len(choices)==1 and uses[choices[0]]==1:
                track = previous[choices[0]][1]
            else:
                track = {'samples':0,'firstWide':at,'cropAt':None,'wideOnlyBeforeCrop':0}
                tracks.append(track)
            track['samples'] += 1
            if track['cropAt'] is None:
                if any(same_frame(p,q) for q in row['narrow']):
                    track['cropAt']=at
                elif any(same_frame(p,q) for q in row['clippedByCrop']):
                    track['wideOnlyBeforeCrop'] += 1
            latest.append((p,track))
        previous=latest
    repeat = [t for t in tracks if t['samples']>=2 and t['wideOnlyBeforeCrop']]
    shared = [t for t in repeat if t['cropAt'] is not None]
    lead = [t['cropAt']-t['firstWide'] for t in shared]
    return {'frames':len(rows),'windows':windows,'repeatedWideFirstTracks':len(repeat),
            'laterReachedCrop':len(shared),'observedLeadMs':[round(x) for x in lead],
            'medianObservedLeadMs':round(median(lead)) if lead else None,
            'trackMethod':'Mutually unique adjacent detections, same hue/radius and bounded motion'}


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('pairs',type=Path)
    args=parser.parse_args()
    with args.pairs.open() as source:
        print(json.dumps(summarize([json.loads(line) for line in source]),indent=2))
