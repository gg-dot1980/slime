// Self-test for recording-checks.mjs on synthetic slime-rec-1 runs (no real player data).
// Usage: node scripts/replay/check-recording-checks.mjs   (exit code 1 on failure)
import {checkRun, inferMeal} from './recording-checks.mjs';

const base = () => {
  const ev = [[0, 'start', 'v2.22'], [5, 'ctl', 'joystick'], [10, 'v', 1, 0, 1, 'j']];
  let size = 25, eaten = 0;
  for (let s = 1; s <= 60; s++) {              // 60 game seconds, one food per second, one NPC at 30 s
    eaten++; size += 0.42;
    if (s === 30) { eaten++; size += 6; }
    ev.push([s * 1000, 'h', Math.round(size), eaten, 300 - s]);
  }
  ev.push([60500, 'end', 'eaten']);
  return {id: 'x', version: 'v2.22', result: 'eaten', size: Math.round(size), eaten, events: ev};
};
const cases = [
  ['clean run', r => r, r => r.status === 'clean' && !r.issues.length && r.meals.provable === 1],
  ['missing end', r => (r.events.pop(), r), r => r.status === 'incomplete'],
  ['size shrinks', r => (r.events[20][2] -= 5, r), r => r.issues.some(i => i.startsWith('size-decreased'))],
  ['time backwards', r => ([r.events[10], r.events[11]] = [r.events[11], r.events[10]], r), r => r.issues.some(i => i.startsWith('time-backwards'))],
  ['grew without eating', r => (r.events[40][3] = r.events[39][3], r.events[40][2] += 3, r), r => r.issues.some(i => /growth-impossible|eaten-decreased/.test(i))],
  ['impossible jump', r => { for (let i = 50; i < r.events.length - 1; i++) r.events[i][2] += 60; return r; }, r => r.issues.some(i => i.startsWith('growth-too-large'))],
  ['paused', r => (r.events.splice(31, 0, [28500, 'pause', 1], [28800, 'pause', 0]), r), r => r.status === 'interrupted'],
  ['result mismatch', r => (r.result = 'clear', r), r => r.issues.includes('result-mismatch')],
  ['clear unreachable', r => (r.result = 'clear', r.events.at(-1)[2] = 'clear', r), r => r.issues.includes('clear-unreachable')],
  ['input out of range', r => (r.events.splice(3, 0, [11, 'v', 1, 1, 1, 'j']), r), r => r.issues.some(i => i.startsWith('input-out-of-range'))],
];
let fail = 0;
for (const [name, mutate, ok] of cases) {
  const r = checkRun(mutate(base()));
  const pass = ok(r);
  if (!pass) fail++;
  console.log((pass ? 'ok   ' : 'FAIL ') + name + (pass ? '' : ' -> ' + JSON.stringify({status: r.status, issues: r.issues, meals: r.meals.provable})));
}
// Bounds: a 0.6R prey at R=100 with the extreme digestion losses must fall inside the inferred interval.
for (const loss of [0.1, 0.4]) for (const R of [60.4, 100, 149.6]) {
  const r = 0.6 * R, net = (Math.sqrt(R * R + 0.55 * r * r) - R) * (1 - loss);
  const m = inferMeal({size: Math.round(R), eaten: 10}, {size: Math.round(R + net), eaten: 11});
  const pass = m && r >= m.rLo && r <= m.rHi;
  if (!pass) fail++;
  console.log((pass ? 'ok   ' : 'FAIL ') + `bounds R=${R} loss=${loss}` + (m ? ` [${m.rLo.toFixed(1)}, ${m.rHi.toFixed(1)}] true ${r.toFixed(1)}` : ' not detected'));
}
process.exit(fail ? 1 : 0);
