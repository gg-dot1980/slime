"""Build the short scout commitment experiment from the frozen Grow61 source."""
from pathlib import Path
import hashlib
import sys

source, dest = map(Path, sys.argv[1:])
assert hashlib.sha256(source.read_bytes()).hexdigest() == '5648de3a7b646750bed3cb586d87f655daa1de83c589d90d9d96c80654ac080e'
s = source.read_text()
marker = '    scouts.sort((a, b) => b.utility - a.utility);'
assert s.count(marker) == 2
s = s.replace(marker, '''    if (map.scoutFocus62) {
      const focus = map.scoutFocus62;
      const matches = scouts.filter(p => Math.hypot(p.x - focus.x, p.y - focus.y) <= 155);
      if (matches.length === 1) scouts.splice(0, scouts.length, matches[0]);
    }
''' + marker)
s = s.replace('function planGrow47(', 'function planGrowParent61(')
marker = 'let totals46=null;'
assert s.count(marker) == 1
s = s.replace(marker, '''// Short commitment to a visible scouting marker on mobile joystick.
function planGrow47(objects, r, map, speed, velocity, heading, edition, now, toast, analog = false) {
  const plan = observed => planGrowParent61(objects, r, observed, speed, velocity, heading, edition, now, toast, analog);
  const base = plan(map);
  if (!analog || map?.viewWidth !== 384 || map.viewHeight !== 467 || map.pixelRatio !== 1 ||
      !Number.isFinite(now) || map.stale || base.mapStatus !== 'visible' || base.eligibleNpc ||
      base.escaping || base.recovering || heading?.escaping || heading?.escapeHold54?.active ||
      !base.target?.mapOnly || base.target.mobileScout56) return base;

  const originX = map.player.x * 10400 / map.width;
  const originY = map.player.y * 7200 / map.height;
  const prev = heading?.scoutMemory62;
  const recent = prev && now > prev.at && now - prev.at <= 180 && now - prev.since <= 800;
  const remember = (d, since, applied) => ({...d, scoutMemory62: {
    x: originX + d.target.x, y: originY + d.target.y, at: now, since, applied
  }});
  if (!recent) return remember(base, now, false);
  const focus = {x: prev.x - originX, y: prev.y - originY};
  const near = target => target && Math.hypot(target.x - focus.x, target.y - focus.y) <= 155;
  if (near(base.target)) return remember(base, prev.since, false);

  const markers = Array.isArray(map.growMarkers) ? map.growMarkers.filter(m => m.red === false) : map.opportunities || [];
  const matches = markers.filter(m => near({x: m.x * 10400 / map.width - originX,
                                            y: m.y * 7200 / map.height - originY}));
  if (matches.length !== 1) return remember(base, now, false);
  const alt = plan({...map, scoutFocus62: focus});
  if (!alt.target?.mapOnly || alt.target.mobileScout56 || !near(alt.target) ||
      alt.escaping || alt.recovering || !alt.wallOK || (base.spawnWallOK && !alt.spawnWallOK) ||
      alt.immediateGap <= 14 || alt.clearance <= 14 || alt.endGap < 0 ||
      ['gain','discountedGain','immediateGap','clearance','endGap'].some(k => !(alt[k] >= base[k] - 1e-8)) ||
      !(alt.risk <= base.risk + 1e-8 && alt.wallCost <= base.wallCost + 1e-8) ||
      (alt.wall47?.penalty || 0) > (base.wall47?.penalty || 0) + 1e-8 ||
      !(alt.aimEvidence60?.foodGrowth >= base.aimEvidence60?.foodGrowth - 1e-8))
    return remember(base, now, false);
  return remember(alt, prev.since, true);
}

''' + marker)
dest.write_text(s)
