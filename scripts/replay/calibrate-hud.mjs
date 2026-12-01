// Calibrate check 3 (HUD-proved NPC meals) against ground truth from exact seeded replays (replay-game.mjs HUDCAL=…).
// Each input holds the emulated /record HUD samples and the true NPC meals of one game. Prints an aggregate only.
// Usage: node scripts/replay/calibrate-hud.mjs <game.hudcal.json>… [--out calibration.json]
import {readFile, writeFile} from 'node:fs/promises';
import {inferMeal, checkRun, quant} from './recording-checks.mjs';

const args = process.argv.slice(2), outAt = args.indexOf('--out'), out = outAt >= 0 ? args[outAt + 1] : null;
const files = args.filter((a, i) => outAt < 0 || (i !== outAt && i !== outAt + 1));
const bands = [[0, .3], [.3, .5], [.5, .7], [.7, 1]], bandOf = x => bands.findIndex(([a, b]) => x >= a && x < b);
const tot = {games: 0, exactReplays: 0, check1Issues: 0, trueMeals: 0, detected: 0, byBand: bands.map(() => ({n: 0, hit: 0})),
  inferred: 0, falsePos: 0, multi: 0, singleChecked: 0, covered: 0, width: [], naiveOverTrue: [], midOverTrue: []};
for (const f of files) {
  const c = JSON.parse(await readFile(f, 'utf8'));
  tot.games++; if (c.exact) tot.exactReplays++;
  const hud = c.hud.map(h => ({ms: h[0], size: h[2], eaten: h[3], remain: h[4]}));
  const run = checkRun({version: c.version, events: [[0, 'start', c.version], ...c.hud, [c.hud.at(-1)[0], 'end', 'timeout']]});
  tot.check1Issues += run.issues.filter(i => !/^timeout-clock-left/.test(i)).length; // emulation ends wherever the log ends
  const eats = c.eats.map(([t, R, r]) => ({ms: t * 1000, R, r, ratio: r / R})), seen = new Set();
  tot.trueMeals += eats.length;
  for (let i = 1; i < hud.length; i++) {
    const a = hud[i - 1], b = hud[i], inStep = eats.filter(e => e.ms > a.ms && e.ms <= b.ms + 1e-6), m = inferMeal(a, b);
    for (const e of inStep) { if (seen.has(e)) throw Error('meal matched twice'); seen.add(e); const k = bandOf(e.ratio); tot.byBand[k].n++; if (m) { tot.byBand[k].hit++; tot.detected++; } }
    if (!m) continue;
    tot.inferred++;
    if (!inStep.length) { tot.falsePos++; continue; }
    if (m.multi) { tot.multi++; continue; }
    if (inStep.length === 1) {
      const e = inStep[0]; tot.singleChecked++;
      if (e.r >= m.rLo - 1e-9 && e.r <= m.rHi + 1e-9) tot.covered++;
      tot.width.push(m.ratioHi - m.ratioLo); tot.naiveOverTrue.push(m.naive / e.r); tot.midOverTrue.push((m.rLo + m.rHi) / 2 / e.r);
    }
  }
}
const p = x => Math.round(x * 1000) / 10, q2 = xs => quant(xs).map(x => x == null ? null : Math.round(x * 100) / 100);
const result = {
  format: 'slime-hud-calibration-1', games: tot.games, exactReplays: tot.exactReplays, check1IssuesOnCleanData: tot.check1Issues,
  trueNpcMeals: tot.trueMeals, detectedPct: p(tot.detected / tot.trueMeals),
  detectedPctByPreyRatio: Object.fromEntries(bands.map(([a, b], k) => [a + '-' + b, {meals: tot.byBand[k].n, pct: tot.byBand[k].n ? p(tot.byBand[k].hit / tot.byBand[k].n) : null}])),
  inferredSteps: tot.inferred, falsePositiveSteps: tot.falsePos, multiSteps: tot.multi,
  singleMealSteps: tot.singleChecked, truthInsideBoundsPct: tot.singleChecked ? p(tot.covered / tot.singleChecked) : null,
  ratioBoundWidth_p10_50_90: q2(tot.width), midOverTrue_p10_50_90: q2(tot.midOverTrue), naiveOverTrue_p10_50_90: q2(tot.naiveOverTrue),
};
console.log(JSON.stringify(result, null, 1));
if (out) await writeFile(out, JSON.stringify(result, null, 1) + '\n');
