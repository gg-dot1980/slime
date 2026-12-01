"""Summarize the fixed starts and reviewed sightings without exporting individual frames."""
import argparse
import json
import sqlite3
import statistics
import sys
from collections import Counter
from pathlib import Path

parent = Path(__file__).resolve().parents[1] / "grow63"
sys.path.insert(0, str(parent))
from metrics import sample_metrics, summarize


def read(path):
    return json.loads(path.read_text())


def sightings(samples, indices):
    late = [s for s in samples if s["size"] >= 60]
    times = sorted({samples[i]["at"] for i in indices})
    result = {"observedFrames": len(late), "verifiedFrames": len(times), "episodes": 0,
              "firstWaitSeconds": None, "rightCensored": not times,
              "observedSeconds": 0, "longestGapSeconds": None,
              "verifiedFramesWithEligibleSignal": sum(bool(samples[i].get("eligible")) for i in set(indices)),
              "verifiedFramesWithPreyTarget": sum(samples[i].get("kind")=="prey" for i in set(indices)),
              "searchDecisions": 0, "completeSearchWindows": 0, "windowsWithSighting": 0}
    if not late:
        return result
    a, b = late[0]["at"], late[-1]["at"]
    assert all(a <= t <= b for t in times)
    assert all(s["size"] >= 60 for s in samples if s["at"] >= a)
    bounds = [a, *times, b]
    result.update(observedSeconds=(b-a)/1000, firstWaitSeconds=((times[0] if times else b)-a)/1000,
                  longestGapSeconds=max(y-x for x,y in zip(bounds,bounds[1:]))/1000,
                  episodes=sum(i==0 or t-times[i-1]>500 for i,t in enumerate(times)))
    starts = [s["at"] for s in late if s.get("search")]
    result["searchDecisions"] = len(starts)
    end = float("-inf")
    for start in starts:
        if start <= end or start+2200 > b:
            continue
        end = start+2200
        result["completeSearchWindows"] += 1
        result["windowsWithSighting"] += any(start < t <= end for t in times)
    return result


def by_edition(rounds):
    out = {}
    for ed in ("v2.13","v2.22"):
        rows = [r for r in rounds if r["edition"] == ed]
        obs = [r["view"] for r in rows if r["view"]["observedFrames"]]
        counts = Counter()
        for r in obs:
            for k in ("observedSeconds","observedFrames","verifiedFrames","episodes",
                      "searchDecisions","completeSearchWindows","windowsWithSighting","rightCensored",
                      "verifiedFramesWithEligibleSignal","verifiedFramesWithPreyTarget"):
                counts[k] += r[k]
        out[ed] = dict(games=len(rows), **counts,
                       medianLongestGapSeconds=statistics.median(r["longestGapSeconds"] for r in obs) if obs else None)
    return out


def collect(folder, baseline):
    db, = (folder/"batch").glob("*.sqlite3")
    with sqlite3.connect(db.resolve().as_uri()+"?mode=ro",uri=True) as conn:
        events = [(i,k,json.loads(d)) for i,k,d in conn.execute("select slot,stage,data from events order by seq")]
    editions = {i:d["version"] for i,k,d in events if k=="start-intent"}
    starts = Counter(i for i,k,d in events if k=="native-start")
    reviews = read(folder/"review.json")
    rows = []
    for i,k,d in events:
        if k != "result":
            continue
        assert d["controlVerified"] and d["releaseVerified"] and not d["error"] and starts[i]==1
        key = f"{i}-{editions[i]}"
        trace = read(folder/"trace"/(key+".json"))
        hits = read(folder/(key+"-hits.json"))
        assert reviews[key]["inspected"] == len(hits["hits"])
        reject = set(reviews[key]["exclude"])
        assert reject <= {h["id"] for h in hits["hits"]}
        indices = {h["i"] for h in hits["hits"] if h["id"] not in reject}
        view = sightings(trace["samples"],indices)
        assert view["observedFrames"] == hits["frames"]
        rows.append(dict(slot=i,edition=editions[i],outcome=d["outcome"],gameSeconds=d["gameSeconds"],
                         lastSize=d["lastVisible"]["size"],view=view,**sample_metrics(trace)))
    assert sorted(r["slot"] for r in rows)==list(range(1,9))
    old = []
    for ed in ("v2.13","v2.22"):
        samples = read(baseline/ed/"compact.json")["samples"]
        indices = {r["i"] for r in read(baseline/ed/"pixel-results.json") if r["hits"]}
        old.append(dict(edition=ed,view=sightings(samples,indices)))
    stats = {ed:summarize([r for r in rows if r["edition"]==ed]) for ed in ("v2.13","v2.22")}
    return dict(candidateSha256=db.stem, rounds=rows, outcomesByEdition=stats, sightingsByEdition=by_edition(rows),
                grow63OutcomesByEdition=read(parent/"exploration.json")["grow63"]["editions"],
                grow63ArchivedDiagnostic=old, replay={ed:read(folder/("replay-"+ed+".json")) for ed in stats},
                qualifiesForConfirmation=all(d["wins"]>=2 for d in stats.values()))


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("grow63_diagnostics", type=Path)
    args=parser.parse_args()
    print(json.dumps(collect(args.run,args.grow63_diagnostics),indent=2,allow_nan=False))
