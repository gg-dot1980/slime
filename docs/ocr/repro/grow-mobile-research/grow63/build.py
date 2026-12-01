"""Build Grow63 from the immutable Grow62 mobile source."""
from pathlib import Path
import hashlib
import sys

source, destination = map(Path, sys.argv[1:])
assert hashlib.sha256(source.read_bytes()).hexdigest() == 'd635576b4e0a92361b619e4c24137799eacc3c8529e87bc3d4d84254ac730edc'
s = source.read_text()
def replace(old, new, count):
    global s
    assert s.count(old) == count, old
    s=s.replace(old, new)

replace('let firstLeg, foodGrowth = 0, earlyNpcGrowth = 0;', 'let firstLeg, foodGrowth = 0, earlyNpcGrowth = 0, visiblePreyGrowth = 0;',2)
replace('if (aim60 && o.food) foodGrowth += g;',
        'if (aim60 && o.food) foodGrowth += g;\n          if (aim60 && aimableBody60(o)) visiblePreyGrowth += g;',2)
replace('{firstLeg, foodGrowth, earlyNpcGrowth}', '{firstLeg, foodGrowth, earlyNpcGrowth, visiblePreyGrowth}',2)
anchor='  const baseline = chooseInward58(chosen, safe, describeChoice58, deferred58, map, r, old,'
replace(anchor,'''  if (aim60 && mapOK && !map.stale && !escaping && !recovering && !old.escaping && !old.escapeHold54?.active)
    chosen = chooseGrowthPhase63(chosen, safe, r);
'''+anchor,2)
anchor='function chooseJoystickAim60('
replace(anchor,'''// Compare only the parent's safe routes; every gain is tied to a modeled contact.
function chooseGrowthPhase63(original, routes, size) {
  const safe = routes.filter(p => p.wallOK && (!original.spawnWallOK || p.spawnWallOK) &&
    p.immediateGap > 14 && p.clearance > 14 && p.endGap >= 0 &&
    p.immediateGap >= original.immediateGap - 1e-8 && p.clearance >= original.clearance - 1e-8 &&
    p.endGap >= original.endGap - 1e-8 && p.risk <= original.risk + 1e-8 &&
    p.wallCost <= original.wallCost + 1e-8 &&
    (p.wall47?.penalty || 0) <= (original.wall47?.penalty || 0) + 1e-8);
  const hunt = size >= 60 && [original, ...safe].some(p => p.aimEvidence60.visiblePreyGrowth > 0);
  const priority = hunt ? 'visiblePreyGrowth' : 'foodGrowth';
  let best = original;
  for (const route of safe) {
    const evidence = route.aimEvidence60;
    // Keep a near-term swallow when farming, including when already on the way to food.
    if (!hunt && evidence.earlyNpcGrowth < original.aimEvidence60.earlyNpcGrowth - 1e-8) continue;
    const improvement = evidence[priority] - best.aimEvidence60[priority];
    if (improvement > 1e-8 || (best !== original && Math.abs(improvement) <= 1e-8 &&
        route.score > best.score)) best = route;
  }
  if (best === original) return original;
  return {...best, growthPhase63: {priority, before: original.aimEvidence60[priority],
    after: best.aimEvidence60[priority], turned: best.first !== original.first}};
}

'''+anchor,1)
destination.write_text(s)
