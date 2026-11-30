"""Player pursuit episodes from minimap tracks (private inputs; prints aggregates).

For each NPC eat (HUD size jump >= max(2, 0.035R)), find the white minimap dot that vanished
next to the player, track it backwards, and measure the chase: duration, start distance, whether
the prey was on screen (|dx|<201, |dy|<309 world px for the 402x618 view), joystick aim and boost.
"""
import json, math, sys, statistics as st

HALF_W, HALF_H = 201, 309

def at(series, t):
    last = None
    for s in series:
        if s[0] > t: break
        last = s
    return last

def episodes(rec_path, rid):
    run = next(r for r in json.load(open(rec_path))['runs'] if r['id'].startswith(rid))
    mm = json.load(open(f'mm-{rid}.json'))
    off = run['video'].get('offsetMs', 0) / 1000
    ev = run['events']
    vs = [(e[0] / 1000, e[2], e[3], e[4]) for e in ev if e[1] == 'v']
    hs = [(e[0] / 1000, e[2]) for e in ev if e[1] == 'h']
    frames = [dict(f, t=f['t'] + off) for f in mm['frames'] if f['player']]
    def frame_at(t):
        return min(frames, key=lambda f: abs(f['t'] - t))
    eats = [(b[0], a[1], b[1] - a[1]) for a, b in zip(hs, hs[1:]) if b[1] - a[1] >= max(2, .035 * a[1])]
    out = []
    for te, R, gain in eats:
        f0, f1 = frame_at(te - .6), frame_at(te + .6)
        p0 = f0['player']
        cands = []
        for w in f0['white']:
            d = math.hypot(w['x'] - p0['x'], w['y'] - p0['y'])
            if d > 500: continue
            if any(math.hypot(w2['x'] - w['x'], w2['y'] - w['y']) < 110 for w2 in f1['white']): continue
            cands.append((d, w))
        if not cands:
            out.append({'t': round(te, 1), 'R': R, 'gain': round(gain, 1), 'tracked': False}); continue
        _, w = min(cands, key=lambda c: c[0])
        track = [(f0['t'], w['x'], w['y'], p0['x'], p0['y'])]
        idx = frames.index(f0)
        cur = (w['x'], w['y'])
        for f in reversed(frames[max(0, idx - 150):idx]):
            best = min(f['white'], key=lambda q: math.hypot(q['x'] - cur[0], q['y'] - cur[1]), default=None)
            if not best or math.hypot(best['x'] - cur[0], best['y'] - cur[1]) > 160: break
            cur = (best['x'], best['y'])
            track.append((f['t'], cur[0], cur[1], f['player']['x'], f['player']['y']))
        track.reverse()
        # chase start: earliest point of the final stretch where joystick aims at the prey (cos > .7), gaps < .6 s allowed
        aims = []
        for t, x, y, px, py in track:
            v = at(vs, t)
            if not v: aims.append((t, None, 0, 0)); continue
            m = math.hypot(v[1], v[2]); d = math.hypot(x - px, y - py) or 1
            cos = ((x - px) * v[1] + (y - py) * v[2]) / (d * m) if m > .2 else None
            aims.append((t, cos, v[3], m))
        start = len(track) - 1; gap = 0
        for i in range(len(track) - 1, -1, -1):
            c = aims[i][1]
            if c is not None and c > .7: start = i; gap = 0
            else:
                gap += .2
                if gap > .6: break
        t0, x0, y0, px0, py0 = track[start]
        dx, dy = x0 - px0, y0 - py0
        seg = aims[start:]
        out.append({'t': round(te, 1), 'R': round(R), 'gain': round(gain, 1), 'tracked': True,
                    'trackSeconds': round(te - track[0][0], 1), 'chaseSeconds': round(te - t0, 1),
                    'startDist': round(math.hypot(dx, dy)), 'startOnScreen': abs(dx) < HALF_W + R and abs(dy) < HALF_H + R,
                    'firstSeenDist': round(math.hypot(track[0][1] - track[0][3], track[0][2] - track[0][4])),
                    'aimShare': round(sum(1 for a in seg if a[1] is not None and a[1] > .7) / max(1, len(seg)), 2),
                    'boostShare': round(sum(a[2] for a in seg) / max(1, len(seg)), 2),
                    'stickMag': round(st.mean(a[3] for a in seg), 2)})
    return out

res = {}
for rid in ('f9377a14', '860f836e'):
    res[rid] = episodes(sys.argv[1], rid)
json.dump(res, open('pursuit-human.json', 'w'), ensure_ascii=False, indent=1)
for rid, eps in res.items():
    tr = [e for e in eps if e['tracked']]
    print(rid, 'eats', len(eps), 'tracked', len(tr))
    for e in eps: print('  ', e)
    if tr:
        print('  median chase s', st.median(e['chaseSeconds'] for e in tr), 'median start dist', st.median(e['startDist'] for e in tr),
              'start on screen', sum(e['startOnScreen'] for e in tr), '/', len(tr))
