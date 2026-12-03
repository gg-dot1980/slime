"""Build the v2.22 red-marker association diagnostic from frozen Grow78."""
from hashlib import sha256
from pathlib import Path
import sys

source, output = map(Path, sys.argv[1:])
html = source.read_bytes()
assert sha256(html).hexdigest() == '6891782e4a82cabe620d93c4e05e4805673791a22e77cda8d9220c2d941f154f'
before, planner = html.split(b'function planHunt47(', 1)
old = b'      const match = bodies.map(o => ({o, d: hypot(o.x - p.x, o.y - p.y)}))'
new = b'''      // A red minimap marker requires radius > 1.12 times the player.
      // A well-resolved smaller body cannot account for this marker.
      const compatible = bodies.filter(o => !(o.geometryAccepted === 1 &&
        o.localReliable && !o.clipped && !o.isRed && o.upper <= playerLow * 1.12));
      const match = compatible.map(o => ({o, d: hypot(o.x - p.x, o.y - p.y)}))'''
assert planner.count(old) == 1
output.write_bytes(before + b'function planHunt47(' + planner.replace(old, new))
