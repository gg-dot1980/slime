'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');

const [parentFile, candidateFile, traceFile] = process.argv.slice(2);
assert(parentFile && candidateFile, 'Usage: node test-escape.cjs Grow60.html Grow61.html [private-v2.22.jsonl]');

function loadPlanner(file) {
  const html = fs.readFileSync(file, 'utf8');
  for (const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(match[1]);
  const start = html.indexOf('function isPlayerComponent(');
  const end = html.indexOf('let totals46=', start);
  assert(start >= 0 && end > start);
  return Function('performance', 'module', html.slice(start, end) + '\nreturn planGrow47;')(undefined, undefined);
}

const parent = loadPlanner(parentFile);
const candidate = loadPlanner(candidateFile);
const map = {width: 104, height: 72, viewWidth: 384, viewHeight: 467, pixelRatio: 1,
  player: {x: 52, y: 36}, growMarkers: [], threats: []};
const threat = {x: 126, y: 88, r: 82, vx: -100, vy: -121, npc: true, isRed: true,
  labelSeen: true, localReliable: true};
const previous = {x: 1, y: 0, escaping: true, escapeHold54: {active: true, safeFrames: 0}};

function normalDecision(decision) {
  const {finalLegGap, ...rest} = JSON.parse(JSON.stringify(decision));
  return rest;
}

function checkEscape(before, after) {
  assert(before.immediateGap < 0);
  assert.equal(after.escapeGuard61.originalImmediateGap, before.immediateGap);
  assert.equal(after.escapeGuard61.originalClearance, before.clearance);
  assert(after.escaping && after.wallOK && after.wallCost <= before.wallCost);
  assert(after.immediateGap > 14 && after.clearance > 14 && after.finalLegGap > 0 && after.endGap > 0);
}

const fixtures = [
  {name: 'visible contact-free escape', changes: true},
  {name: 'predicted overlap at start', objects: [{...threat, x: 45}]},
  {name: 'no qualifying route', objects: [threat, {...threat, x: -55, y: -75}]},
  {name: 'no nearby threat', objects: []},
  {name: 'no forced retreat', heading: {x: 1, y: 0}},
  {name: 'recovering from a wall', map: {...map, visibleWalls: [34, 900, 900, 900]}},
  {name: 'desktop', map: {...map, viewWidth: 2250, viewHeight: 1308}},
  {name: 'different DPR', map: {...map, pixelRatio: 2}},
  {name: 'stale picture', map: {...map, stale: true}},
  {name: 'no analog joystick', analog: false},
  {name: 'other game branch', edition: 'v2.13'},
  {name: 'lower size boundary', size: 39},
  {name: 'upper size boundary', size: 75}
];
for (const fixture of fixtures) {
  const args = [fixture.objects ?? [threat], fixture.size ?? 62, fixture.map ?? map, 235,
    {x: 142, y: -219}, fixture.heading ?? previous, fixture.edition ?? 'v2.22',
    1000, false, fixture.analog ?? true];
  const before = parent(...args);
  const after = candidate(...args);
  if (fixture.changes) checkEscape(before, after);
  else assert.deepEqual(normalDecision(after), normalDecision(before), fixture.name);
}

const report = {synthetic: {passed: fixtures.length}};
if (traceFile) {
  const trace = fs.readFileSync(traceFile, 'utf8');
  const traceSha256 = createHash('sha256').update(trace).digest('hex');
  assert.equal(traceSha256, '8ae47f290fb168b28fb253be9c30fcf59f510ce3e0756a4cb4460083b0ae8af7');
  const rows = trace.trim().split('\n').map(JSON.parse);
  const close = (a, b) => Math.abs(a - b) <= 1e-8;
  let heading = {x: 1, y: 0};
  let escapeFrames = 0, adjacentEscapePairs = 0, turnsAtLeast90 = 0, priorEarlyEscape = false;
  const changed = [];
  for (const row of rows) {
    const args = [row.objects, row.hud, row.map, row.speed, row.velocity, heading,
      'v2.22', row.capturedAt?.timestamp ?? row.map?.observedAt ?? row.recordAt,
      /^(吞下|Ate )/.test(row.toast || ''), true];
    const before = parent(...args);
    assert(close(before.x, row.direction.x) && close(before.y, row.direction.y) &&
      close(before.clearance, row.clearance) && before.reason === row.reason &&
      before.escaping === row.escaping && before.eligibleNpc === row.eligibleNpc, 'Parent parity');
    const earlyEscape = before.escaping && row.hud >= 40 && row.hud <= 74;
    if (earlyEscape) {
      escapeFrames++;
      if (priorEarlyEscape) {
        adjacentEscapePairs++;
        if (before.x * heading.x + before.y * heading.y <= 1e-8) turnsAtLeast90++;
      }
    }
    priorEarlyEscape = earlyEscape;
    const after = candidate(...args);
    if (after.escapeGuard61) {
      checkEscape(before, after);
      assert.equal(after.gain, before.gain);
      assert.equal(after.aimEvidence60.foodGrowth, before.aimEvidence60.foodGrowth);
      changed.push({immediateGap: [before.immediateGap, after.immediateGap],
        minimumGap: [before.clearance, Math.min(after.clearance, after.finalLegGap)],
        endGap: [before.endGap, after.endGap]});
    } else {
      assert.deepEqual(normalDecision(after), normalDecision(before));
    }
    if (before.mapStatus !== 'lost') heading = before;
  }
  assert.equal(changed.length, 2);
  report.replay = {traceSha256, frames: rows.length, exactParent: rows.length,
    escapeFrames, adjacentEscapePairs, turnsAtLeast90, changed,
    observedScope: 'Fixed observations and parent decision history from one v2.22 diagnostic game'};
}
console.log(JSON.stringify(report, null, 2));
