"""Predict six native 60 Hz movement updates per 100 ms planning step on v2.22."""
import hashlib
from pathlib import Path
import sys
parent, output = map(Path, sys.argv[1:])
if hashlib.sha256(parent.read_bytes()).hexdigest()!='ee256e3f18077da84b7656ad3ace874daa943129e691b5309ceb96b8ccf27f6d':
    raise ValueError('Unexpected Grow79 HTML')
source=parent.read_text()
start=source.index('function planHunt47(')
end=source.index('function planGrow47(',start)
planner=source[start:end]
old='  for (let first = 0; first < 8; first++)'
assert planner.count(old)==1
planner=planner.replace(old,'''  const frameDt = 1 / 60;
  const retention = 1 - 4.2 * frameDt;
  const sixFrames = retention ** 6;
  const carryDistance = frameDt * retention * (1 - sixFrames) / (1 - retention);
'''+old)
old='''      vx += (d.x * speed - vx) * follow; vy += (d.y * speed - vy) * follow;
      x += vx * dt; y += vy * dt;'''
assert planner.count(old)==1
planner=planner.replace(old,'''      if (cappedGame) {
        const targetX = d.x * speed, targetY = d.y * speed;
        x += targetX * dt + (vx - targetX) * carryDistance;
        y += targetY * dt + (vy - targetY) * carryDistance;
        vx = targetX + (vx - targetX) * sixFrames;
        vy = targetY + (vy - targetY) * sixFrames;
      } else {
        vx += (d.x * speed - vx) * follow; vy += (d.y * speed - vy) * follow;
        x += vx * dt; y += vy * dt;
      }''')
output.write_text(source[:start]+planner+source[end:])
