"""Also sample the player's clearance halfway through each v2.22 movement step."""
from hashlib import sha256
from pathlib import Path
import sys

parent, output = map(Path, sys.argv[1:])
if sha256(parent.read_bytes()).hexdigest() != '220334d06d7770e822fa957a2dcc28ab18507765006aae5eeaa3d6b94c096c27':
    raise ValueError('Unexpected Grow81 candidate')
source = parent.read_text()
start = source.index('function planHunt47(')
end = source.index('function planGrow47(', start)
planner = source[start:end]
def change(old, new):
    global planner
    if planner.count(old) != 1:
        raise ValueError('Unexpected parent movement planner')
    planner = planner.replace(old, new)

anchor = '  const sixFrames = retention ** 6;'
change(anchor, anchor + '\n  const halfCarryDistance = frameDt * retention * (1 - retention ** 3) / (1 - retention);')
anchor = '      if (cappedGame) {\n        const targetX = d.x * speed, targetY = d.y * speed;'
change(anchor, '      let midX, midY;\n' + anchor + '''
        midX = x + targetX * dt / 2 + (vx - targetX) * halfCarryDistance;
        midY = y + targetY * dt / 2 + (vy - targetY) * halfCarryDistance;''')
anchor = '''          if (t <= 1.6) clearance = Math.min(clearance, gap);
          if (t <= .6) immediateGap = Math.min(immediateGap, gap);'''
change(anchor, '''          let sweptGap = gap;
          if (cappedGame && t <= 1.6) {
            const dx = hx - (h.vx || 0) * dt / 2 - midX;
            const dy = hy - (h.vy || 0) * dt / 2 - midY;
            sweptGap = Math.min(gap, hypot(dx, dy) - .72 * (playerHigh + h.upper) - h.buffer);
          }
          if (t <= 1.6) clearance = Math.min(clearance, sweptGap);
          if (t <= .6) immediateGap = Math.min(immediateGap, sweptGap);''')
output.write_text(source[:start] + planner + source[end:])
