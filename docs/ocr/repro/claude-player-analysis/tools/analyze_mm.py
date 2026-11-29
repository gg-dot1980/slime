"""Relate joystick direction to minimap red/white dots. Private inputs; prints aggregate numbers only."""
import json, math, sys
import numpy as np

def load(rec_path, mm_path, rec_id):
    rec = next(r for r in json.load(open(rec_path))['runs'] if r['id'].startswith(rec_id))
    mm = json.load(open(mm_path))
    off = rec['video'].get('offsetMs', 0)
    ev = rec['events']
    vs = [(e[0], e[2], e[3], e[4]) for e in ev if e[1] == 'v']
    hs = [(e[0], e[2]) for e in ev if e[1] == 'h']
    ps = [(e[0], e[2]) for e in ev if e[1] == 'pause']
    return rec, mm, off, vs, hs, ps

def at(series, t, default=None):
    last = default
    for s in series:
        if s[0] > t: break
        last = s
    return last

def analyze(rec_path, mm_path, rec_id):
    rec, mm, off, vs, hs, ps = load(rec_path, mm_path, rec_id)
    rows = []
    for f in mm['frames']:
        t = f['t'] * 1000 + off
        p = f['player']
        if not p: continue
        pz = at(ps, t)
        if pz and pz[1]: continue
        v = at(vs, t); h = at(hs, t)
        if not v or not h: continue
        dx, dy, boost = v[1], v[2], v[3]
        mag = math.hypot(dx, dy)
        if mag < .2: continue
        ux, uy = dx / mag, dy / mag
        R = h[1]
        def near(lst):
            best = None
            for c in lst:
                n = max(1, round(c['area'] / 64))
                d = math.hypot(c['x'] - p['x'], c['y'] - p['y'])
                if d < 1: continue
                if best is None or d < best[0]: best = (d, (c['x'] - p['x']) / d, (c['y'] - p['y']) / d, n)
            return best
        r, w = near(f['red']), near(f['white'])
        # red pressure ahead vs behind within 2500 px
        ahead = behind = 0
        for c in f['red']:
            n = max(1, round(c['area'] / 64)); ddx, ddy = c['x'] - p['x'], c['y'] - p['y']; d = math.hypot(ddx, ddy)
            if 1 < d < 2500:
                cos = (ddx * ux + ddy * uy) / d
                if cos > .5: ahead += n
                elif cos < -.5: behind += n
        wa = sum(1 for c in f['white'] if 1 < math.hypot(c['x'] - p['x'], c['y'] - p['y']) < 2500 and
                 ((c['x'] - p['x']) * ux + (c['y'] - p['y']) * uy) / math.hypot(c['x'] - p['x'], c['y'] - p['y']) > .5)
        rows.append({'t': t / 1000, 'R': R, 'dR': r[0] if r else None, 'cosR': (r[1] * ux + r[2] * uy) if r else None,
                     'dW': w[0] if w else None, 'cosW': (w[1] * ux + w[2] * uy) if w else None,
                     'ahead': ahead, 'behind': behind, 'whiteAhead': wa, 'ux': ux, 'uy': uy})
    return rec, rows

def summary(rows, label):
    out = {'label': label, 'samples': len(rows)}
    dR = np.array([r['dR'] for r in rows if r['dR'] is not None])
    out['nearestRedPx'] = {q: round(float(np.percentile(dR, q))) for q in (5, 25, 50, 75)}
    out['timeRedWithin'] = {d: round(float((dR < d).mean()), 3) for d in (400, 700, 1000, 1500)}
    bins = [(0, 500), (500, 800), (800, 1200), (1200, 2000), (2000, 99999)]
    out['cosToNearestRedByDist'] = {}
    for a, b in bins:
        sel = [r['cosR'] for r in rows if r['dR'] is not None and a <= r['dR'] < b]
        if sel: out['cosToNearestRedByDist'][f'{a}-{b}'] = {'n': len(sel), 'meanCos': round(float(np.mean(sel)), 2),
                                                            'awayShare': round(float(np.mean([c < -.3 for c in sel])), 2),
                                                            'towardShare': round(float(np.mean([c > .3 for c in sel])), 2)}
    cw = [r['cosW'] for r in rows if r['cosW'] is not None]
    out['towardNearestWhiteShare'] = round(float(np.mean([c > .8 for c in cw])), 2)
    out['meanCosNearestWhite'] = round(float(np.mean(cw)), 2)
    out['redAheadMean'] = round(float(np.mean([r['ahead'] for r in rows])), 2)
    out['redBehindMean'] = round(float(np.mean([r['behind'] for r in rows])), 2)
    out['whiteAheadMean'] = round(float(np.mean([r['whiteAhead'] for r in rows])), 2)
    # direction changes > 90 deg between consecutive samples (0.2 s)
    turns = sum(1 for a, b in zip(rows, rows[1:]) if b['t'] - a['t'] < .3 and a['ux'] * b['ux'] + a['uy'] * b['uy'] < 0)
    out['reversalsPerMin'] = round(turns / (len(rows) / 5 / 60), 1)
    return out

if __name__ == '__main__':
    res = []
    for rid in sys.argv[2:]:
        rec, rows = analyze(sys.argv[1], f'mm-{rid}.json', rid)
        s = summary(rows, rid); s['clearSeconds'] = rec['seconds']
        # by phase
        for name, lo, hi in (('R<60', 0, 60), ('60-120', 60, 120), ('R>=120', 120, 999)):
            sub = [r for r in rows if lo <= r['R'] < hi]
            if len(sub) > 30: s[name] = summary(sub, name)
        res.append(s)
    print(json.dumps(res, ensure_ascii=False, indent=1))
