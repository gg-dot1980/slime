"""Extract minimap state from a /record gameplay video (private; writes only numbers).

Usage: python3 -I minimap.py VIDEO OUT.json [fps]
Field geometry is for record-2 iPhone videos (720x1106, game 402x618 css px).
"""
import json, subprocess, sys
import numpy as np
from scipy import ndimage

video, out = sys.argv[1], sys.argv[2]
fps = float(sys.argv[3]) if len(sys.argv) > 3 else 5
X0, X1, Y0, Y1 = 506, 692, 125.5, 255.0          # minimap field in video px
CX, CY, CW, CH = 500, 118, 200, 144                # crop
W, H = 10400, 7200
sx, sy = W / (X1 - X0), H / (Y1 - Y0)

proc = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-vf', f'fps={fps},crop={CW}:{CH}:{CX}:{CY}',
                       '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True)
frames = np.frombuffer(proc.stdout, np.uint8).reshape(-1, CH, CW, 3).astype(int)

def comps(mask):
    lab, n = ndimage.label(mask)
    out = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        m = lab[sl] == i
        area = int(m.sum())
        if area < 3: continue
        yy, xx = np.nonzero(m)
        cx, cy = xx.mean() + sl[1].start + CX, yy.mean() + sl[0].start + CY
        if not (X0 - 2 <= cx <= X1 + 2 and Y0 - 2 <= cy <= Y1 + 2): continue
        out.append({'x': round((cx - X0) * sx), 'y': round((cy - Y0) * sy), 'area': area,
                    'w': int(sl[1].stop - sl[1].start), 'h': int(sl[0].stop - sl[0].start)})
    return out

res = []
for k, f in enumerate(frames):
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    red = (r > 200) & (g < 170) & (b < 160) & (r - g > 60)           # #ff8a7e
    white = (r > 185) & (g > 205) & (b > 195) & (np.abs(g - b) < 25)  # #d3eee1
    mint = (r > 130) & (r < 185) & (g > 215) & (b > 180) & (g - r > 50)  # #a3f3d1 (view rect + player dot)
    m = comps(mint)
    player = max(m, key=lambda c: c['area']) if m else None
    res.append({'t': round(k / fps, 3), 'player': player, 'red': comps(red), 'white': comps(white)})
json.dump({'video': video.split('/')[-1], 'fps': fps, 'scale': [sx, sy], 'frames': res}, open(out, 'w'))
print(len(res), 'frames;', sum(1 for x in res if x['player']), 'with player;',
      'median red', np.median([len(x['red']) for x in res]), 'white', np.median([len(x['white']) for x in res]))
