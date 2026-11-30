'use strict';

const MAX_AGE_MS = 250;
const MAX_LINKS = 2;

function visibleBody(part, hud) {
  return part.named && !part.red && part.hue < 360 && part.radius >= 20 &&
    part.width >= .55 * part.height && part.height >= .55 * part.width &&
    part.density >= .52 && Math.hypot(part.x, part.y) > hud + part.radius + 3;
}

function radiusUpper(part) {
  return Math.max(part.radius * 1.1, (part.radius + 6) / .808);
}

function anchor(part, hud) {
  return visibleBody(part, hud) && part.width <= part.height * 1.15 &&
    part.height <= part.width * 1.15 && part.right >= 359 && part.right < 383 &&
    part.top > 2 && part.bottom < 464 && !part.otherBoundary &&
    radiusUpper(part) * 1.08 <= hud - .5;
}

function linked(track, part, hud, dt) {
  const prev = track.last;
  const seed = track.seed;
  const hue = Math.abs(part.hue - prev.hue);
  return visibleBody(part, hud) && part.right === 383 && part.top > 2 &&
    part.bottom < 464 && !part.otherBoundary &&
    part.width <= seed.width - 4 && part.width <= prev.width + 4 &&
    Math.abs(part.height - seed.height) <= Math.max(4, seed.height * .08) &&
    Math.min(hue, 360 - hue) <= 32 &&
    part.left >= prev.left - 6 &&
    Math.hypot(part.left - prev.left, part.y - prev.y) <= 10 + .35 * dt;
}

function selectEdgeContinuations(previous, parts, hud, now) {
  if (hud < 50 || hud > 105 || !Number.isFinite(now)) return {tracks:[], matches:[]};
  const active = previous.filter(track => now > track.lastAt && now - track.seedAt <= MAX_AGE_MS &&
    track.links < MAX_LINKS && track.upper * 1.08 <= hud - .5);
  const options = active.map(track => parts.filter(part => linked(track, part, hud, now-track.lastAt)));
  const useCount = new Map();
  for (const list of options) for (const part of list) useCount.set(part,(useCount.get(part) || 0)+1);
  const tracks = [];
  const matches = [];
  for (const [i,list] of options.entries()) {
    if (list.length !== 1 || useCount.get(list[0]) !== 1) continue;
    const part = list[0];
    const track = active[i];
    const centerX = part.left + track.seed.width / 2 - 192;
    // A second plausible nearby body or overlapping labeled warning invalidates identity.
    if (parts.some(other => other !== part && other.named &&
        Math.hypot(other.x-centerX, other.y-part.y) <
        (other.radius + track.seed.radius) * .85)) continue;
    tracks.push({...track,last:part,lastAt:now,links:track.links+1});
    matches.push({part,centerX,upper:track.upper,links:track.links+1});
  }
  for (const part of parts.filter(candidate => anchor(candidate,hud))) {
    if (parts.some(other => other !== part && other.named &&
        Math.hypot(other.x-part.x, other.y-part.y) < (other.radius+part.radius)*.85)) continue;
    tracks.push({seed:part,last:part,seedAt:now,lastAt:now,links:0,upper:radiusUpper(part)});
  }
  return {tracks,matches};
}

function preservesSafety(route, baseline) {
  return route.wallOK && (!baseline.spawnWallOK || route.spawnWallOK) &&
    route.clearance >= baseline.clearance && route.immediateGap >= baseline.immediateGap &&
    route.endGap >= baseline.endGap && route.risk <= baseline.risk &&
    route.wallCost <= baseline.wallCost &&
    (route.wall47?.penalty ?? 0) <= (baseline.wall47?.penalty ?? 0);
}

function matchedRoutes(baseline, trials) {
  if (baseline.escaping || baseline.recovering || baseline.escapeHold54?.active ||
      baseline.mapStatus !== 'visible' || !baseline.wallOK) return [];
  const key = route => route.first * 8 + route.second;
  return (baseline.__safe59 || []).filter(route =>
    route.first !== baseline.first && preservesSafety(route,baseline) &&
    trials.every(({decision,x,y}) =>
      !decision.escaping && !decision.recovering &&
      (decision.__safe59 || []).some(candidate => key(route)===key(candidate) &&
        candidate.wallOK && candidate.target?.sideBound59Applied &&
        candidate.target.x===x && candidate.target.y===y &&
        candidate.x*x + candidate.y*y>0 &&
        candidate.gain>baseline.gain && candidate.discountedGain>=baseline.discountedGain)));
}

module.exports = {selectEdgeContinuations, preservesSafety, matchedRoutes};
