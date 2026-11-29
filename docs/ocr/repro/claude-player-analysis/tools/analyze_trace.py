"""Same metrics as analyze_mm.py, from Claude observer traces (true positions, 5 Hz)."""
import json, math, sys
sys.path.insert(0, __import__('os').path.dirname(__file__))
from analyze_mm import summary

def rows_of(trace):
    rows = []
    for a, b in zip(trace, trace[1:]):
        t, x, y, R, red, white = b
        dx, dy = x - a[1], y - a[2]
        mag = math.hypot(dx, dy)
        if mag < 5 or b[0] - a[0] > .5: continue
        ux, uy = dx / mag, dy / mag
        def near(lst):
            best = None
            for q in lst:
                d = math.hypot(q[0] - x, q[1] - y)
                if d < 1: continue
                if best is None or d < best[0]: best = (d, (q[0] - x) / d, (q[1] - y) / d)
            return best
        r, w = near(red), near(white)
        ahead = behind = wa = 0
        for q in red:
            d = math.hypot(q[0] - x, q[1] - y)
            if 1 < d < 2500:
                c = ((q[0] - x) * ux + (q[1] - y) * uy) / d
                ahead += c > .5; behind += c < -.5
        for q in white:
            d = math.hypot(q[0] - x, q[1] - y)
            if 1 < d < 2500 and ((q[0] - x) * ux + (q[1] - y) * uy) / d > .5: wa += 1
        rows.append({'t': t, 'R': R, 'dR': r[0] if r else None, 'cosR': (r[1] * ux + r[2] * uy) if r else None,
                     'dW': w[0] if w else None, 'cosW': (w[1] * ux + w[2] * uy) if w else None,
                     'ahead': ahead, 'behind': behind, 'whiteAhead': wa, 'ux': ux, 'uy': uy})
    return rows

res = []
for line in open(sys.argv[1]):
    g = json.loads(line)
    if not g.get('trace'): continue
    rows = rows_of(g['trace'])
    s = summary(rows, f"claude {g['version']} #{g['index']} {g['outcome']} {g['gameSeconds']}s size {g['size']}")
    for name, lo, hi in (('R<60', 0, 60), ('60-120', 60, 120), ('R>=120', 120, 999)):
        sub = [r for r in rows if lo <= r['R'] < hi]
        if len(sub) > 30: s[name] = summary(sub, name)
    res.append(s)
print(json.dumps(res, ensure_ascii=False, indent=1))
