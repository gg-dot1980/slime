"""Summarize observed HUD growth during fixed non-overlapping intervals."""
import json
import sys
from collections import defaultdict
from statistics import median
from analyze import episode_growth

def summarize_windows(files):
    bins=defaultdict(list)
    for fname in files:
        with open(fname) as fh:
            rows=[json.loads(line) for line in fh]
        for w in episode_growth(rows):
            group = 'under50' if w['startSize'] < 50 else '50to99' if w['startSize'] <100 else '100plus'
            bins[(group,'edible' if w['sawEdible'] else 'none')].append(w['hudGain'])
    return {f'{key[0]}.{key[1]}':{'windows':len(v),'medianHudGain':median(v),'sumHudGain':sum(v)} for key,v in sorted(bins.items())}

if __name__=='__main__':
    print(json.dumps(summarize_windows(sys.argv[1:]),indent=2))
