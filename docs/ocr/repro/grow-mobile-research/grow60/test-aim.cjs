'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {createHash} = require('node:crypto');

const [baseFile, candidateFile, trace213, trace222] = process.argv.slice(2);
assert(baseFile && candidateFile, 'Usage: node test-aim.cjs Grow59.html Grow60.html [v2.13.jsonl v2.22.jsonl]');
assert(Boolean(trace213) === Boolean(trace222), 'Supply both private traces or neither.');

const digest = value => createHash('sha256').update(value).digest('hex');
const readPlanner = file => {
  const source = fs.readFileSync(file, 'utf8');
  for (const match of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))
    new vm.Script(match[1]);
  const first = source.indexOf('function isPlayerComponent(');
  const last = source.indexOf('let totals46=', first);
  assert(first >= 0 && last > first);
  return vm.runInNewContext(source.slice(first, last) + '\nplanGrow47');
};
const comparison = (decision) => {
  const {aimEvidence60, ...rest} = JSON.parse(JSON.stringify(decision));
  return rest;
};
const approx = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;
const assertRoute = (base, next) => {
  const delta = (Math.atan2(next.y, next.x) - Math.atan2(base.y, base.x) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
  assert(approx(Math.abs(delta), Math.PI / 8));
  assert(approx(Math.hypot(next.x, next.y), 1));
  for (const key of ['clearance', 'immediateGap', 'endGap', 'gain', 'discountedGain'])
    assert(next[key] >= base[key] - 1e-6, key);
  for (const key of ['risk', 'wallCost'])
    assert(next[key] <= base[key] + 1e-6, key);
  assert((next.wall47?.penalty || 0) <= (base.wall47?.penalty || 0) + 1e-6);
  assert(next.wallOK && next.clearance > 14 && next.immediateGap > 14 && next.endGap >= 0);
  assert(!base.spawnWallOK || next.spawnWallOK);
  assert(next.aimEvidence60.foodGrowth >= next.joystickAim60.originalFoodGrowth - 1e-6);
  assert(!base.escaping && !base.recovering && !next.escaping && !next.recovering);
  if (next.joystickAim60.kind === 'same-scout') {
    assert.equal(next.target.x, base.target.x);
    assert.equal(next.target.y, base.target.y);
    assert(next.target.mapOnly && next.joystickAim60.benefit >= 4);
  } else {
    assert.equal(next.joystickAim60.kind, 'local-intercept');
    assert(next.joystickAim60.benefit >= .45);
  }
};

const base = readPlanner(baseFile), candidate = readPlanner(candidateFile);
const map = {width: 104, height: 72, viewWidth: 384, viewHeight: 467, pixelRatio: 1,
  player: {x: 52, y: 36}, growMarkers: [], threats: [], mobileScoutDots56: []};
const heading = {x: 1, y: 0}, still = {x: 0, y: 0};
const angle = Math.PI / 8;
const scout = {x: 52 + 6 * Math.cos(angle), y: 36 + 6 * Math.sin(angle), area: 7, red: false};
const prey = {x: 159 * Math.cos(angle), y: 159 * Math.sin(angle), r: 30, visualR: 30,
  npc: true, labelSeen: true, geometryAccepted: 1, localReliable: true};
const threat = {x: 14, y: 0, r: 150, npc: true, isRed: true, labelSeen: true, localReliable: true};
const cases = {
  scout: {map: {...map, growMarkers: [scout]}, kind: 'same-scout'},
  intercept: {objects: [prey], kind: 'local-intercept'},
  noTarget: {},
  noName: {objects: [{...prey, labelSeen: false}]},
  threat: {objects: [prey, threat], map: {...map, growMarkers: [scout]}},
  clippedBody: {objects: [{...prey, clipped: true}]},
  weakDot: {map: {...map, mobileScoutDots56: [{...scout, mobileScout56: true}]}},
  wallRecovery: {map: {...map, player: {x: 1, y: 36}, growMarkers: [scout]}},
  previousEscape: {map: {...map, growMarkers: [scout]}, heading: {...heading, escaping: true}},
  desktop: {map: {...map, viewWidth: 2250, viewHeight: 1308, growMarkers: [scout]}},
  wrongRatio: {map: {...map, pixelRatio: 2, growMarkers: [scout]}},
  stale: {map: {...map, stale: true, growMarkers: [scout]}}
};

const synthetic = {};
for (const edition of ['v2.13', 'v2.22']) {
  const out = synthetic[edition] = {};
  for (const [name, fixture] of Object.entries(cases)) {
    const args = [fixture.objects ?? [], 65, fixture.map ?? map, 230, still, fixture.heading ?? heading, edition, 1000, false];
    const previous = base(...args);
    assert.deepEqual(comparison(candidate(...args)), comparison(previous), 'Fallback ' + edition + ':' + name);
    const actual = candidate(...args, true);
    if (fixture.kind) {
      assert.equal(actual.joystickAim60?.kind, fixture.kind, edition + ':' + name);
      assertRoute(previous, actual);
    } else {
      assert.deepEqual(comparison(actual), comparison(previous), edition + ':' + name);
    }
    out[name] = actual.joystickAim60 ? Number(actual.joystickAim60.benefit.toFixed(3)) : 'baseline';
  }
}

const traces = {};
for (const [edition, file] of [['v2.13', trace213], ['v2.22', trace222]]) {
  if (!file) continue;
  const data = fs.readFileSync(file, 'utf8');
  const samples = data.trim().split('\n').map(JSON.parse);
  let originalHeading = {...samples[0].direction};
  let parity = 0, localIntercept = 0, sameScout = 0;
  const localEpisodes = new Set(), scoutEpisodes = new Set();
  let lastLocal = -Infinity, lastScout = -Infinity;
  const timing = {baseline: [], candidate: []};
  for (const sample of samples) {
    const args = [sample.objects, sample.hud, sample.map, sample.speed, sample.velocity, originalHeading, edition,
      sample.map?.observedAt ?? sample.recordAt, /^(?:吞下|Ate )/.test(sample.toast || '')];
    let now = performance.now();
    const original = base(...args);
    timing.baseline.push(performance.now() - now);
    const exact = original.reason === sample.reason && original.eligibleNpc === sample.eligibleNpc &&
      original.threats === sample.threats && original.escaping === sample.escaping &&
      approx(original.x, sample.direction.x) && approx(original.y, sample.direction.y) &&
      approx(original.clearance, sample.clearance);
    if (exact) parity++;
    assert.deepEqual(comparison(candidate(...args)), comparison(original), 'Analog off ' + edition + ':' + sample.i);
    now = performance.now();
    const output = candidate(...args, true);
    timing.candidate.push(performance.now() - now);
    if (!output.joystickAim60) {
      assert.deepEqual(comparison(output), comparison(original), 'Unrefined ' + edition + ':' + sample.i);
    } else {
      assertRoute(original, output);
      if (output.joystickAim60.kind === 'local-intercept') {
        if (sample.i !== lastLocal + 1) localEpisodes.add(sample.i);
        lastLocal = sample.i;
        localIntercept++;
      } else {
        if (sample.i !== lastScout + 1) scoutEpisodes.add(sample.i);
        lastScout = sample.i;
        sameScout++;
      }
    }
    if (original.mapStatus !== 'lost') originalHeading = original;
  }
  const p95 = values => +values.sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1].toFixed(2);
  assert.equal(parity, samples.length, edition + ': retained replay parity');
  traces[edition] = {sha256: digest(data), frames: samples.length, originalParity: parity,
    localIntercept, localEpisodes: localEpisodes.size, sameScout, scoutEpisodes: scoutEpisodes.size,
    baselinePlannerP95Ms: p95(timing.baseline), refinedPlannerP95Ms: p95(timing.candidate)};
}

console.log(JSON.stringify({baselineSha256: digest(fs.readFileSync(baseFile)), candidateSha256: digest(fs.readFileSync(candidateFile)), synthetic, traces}, null, 2));
