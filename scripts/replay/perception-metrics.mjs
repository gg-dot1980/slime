#!/usr/bin/env node
// Perception metrics for the OCR controller, scored against the game's true state.
// Input: batch JSONL rows recorded with OBSERVE=1 PMETRIC=1 (row.pm samples; see scripts/ocr-claude-batch.mjs).
// Output: a summary JSON (no per-game rows). Usage:
//   node scripts/replay/perception-metrics.mjs <private>/games.jsonl [more.jsonl ...] --out summary.json
// The true state is used only here, for scoring; the controller never reads it.
import fs from 'node:fs';

const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const out = outIdx >= 0 ? args[outIdx + 1] : null;
const files = args.filter((a, i) => !a.startsWith('--') && (outIdx < 0 || i !== outIdx + 1));

const band = R => R < 40 ? '<40' : R < 80 ? '40-80' : R < 130 ? '80-130' : R < 185.5 ? '130-185' : 'immune';
const BANDS = ['<40', '40-80', '80-130', '130-185', 'immune', 'all'];
const blank = () => ({
  // on-screen edible prey (r*1.08 <= R, any part in view)
  preyInView: 0, preyUsableClipFit: 0, preyDetected: 0, preyClipped: 0, preyRed: 0, preyUsable: 0, preySizeRatio: [],
  // on-screen lethal NPCs (r >= 1.08R)
  lethalInView: 0, lethalDetected: 0, lethalFlagged: 0, lethalAcceptedClipFit: 0,
  // off-screen edible prey within 2500 px
  preyOff: 0, preyOffWhiteDots: 0, preyOffGrowWhite: 0, preyOffSizeRead: 0, preyOffSizeErr: [], preyOffNear: 0, preyOffNearWhiteDots: 0,
  // off-screen lethal within 2500 px
  lethalOff: 0, lethalOffRed: 0, lethalOffAsWhite: 0,
  // whiteDots precision
  whiteDots: 0, whiteDotsMatched: 0, whiteDotsEdible: 0, whiteDotsLethal: 0,
  samples: 0,
});
const groups = {};
const G = (geom, b) => ((groups[geom] ??= Object.fromEntries(BANDS.map(k => [k, blank()])))[b]);
let games = 0, samples = 0;

for (const f of files) {
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const row = JSON.parse(line);
    if (!Array.isArray(row.pm) || !row.pm.length) continue;
    games++;
    const geom = (row.canvas || []).join('x') || 'unknown';
    for (const s of row.pm) {
      samples++;
      const R = s.R, hw = s.vw / 2, hh = s.vh / 2;
      const tol = Math.max(150, 1.5 * 10400 / (s.mw || 144));
      for (const g of [G(geom, band(R)), G(geom, 'all')]) {
        g.samples++;
        for (const [x, y, r] of s.tru) {
          const d = Math.hypot(x, y);
          const inView = Math.abs(x) - r < hw && Math.abs(y) - r < hh;
          const edible = r * 1.08 <= R, lethal = r >= R * 1.08;
          if (inView) {
            const det = s.det.find(o => Math.hypot(o[0] - x, o[1] - y) < Math.max(60, r));
            if (edible) {
              g.preyInView++;
              if (det) {
                g.preyDetected++; if (det[3]) g.preyClipped++; if (det[4]) g.preyRed++;
                g.preySizeRatio.push(det[2] / r);
                // usable as a meal under the controller's rule: not clipped, not red, upper (reliable +7%) clears 1.08
                if (!det[3] && !det[4] && det[2] * 1.07 * 1.08 <= R) g.preyUsable++;
                // claude-84 clipFit rule (view <700 px): a clipped, non-red body counts if 1.15r clears 1.08
                if (!det[4] && (det[3] ? s.vw < 700 && det[2] * 1.15 * 1.08 <= R - .5 : det[2] * 1.07 * 1.08 <= R)) g.preyUsableClipFit++;
              }
            } else if (lethal) {
              g.lethalInView++;
              if (det) { g.lethalDetected++; if (det[3] || det[4] || det[2] >= R * .93) g.lethalFlagged++; if (!det[4] && det[3] && s.vw < 700 && det[2] * 1.15 * 1.08 <= R - .5) g.lethalAcceptedClipFit++; }
            }
          } else if (d < 2500) {
            const wd = s.wd.find(m => Math.hypot(m[0] - x, m[1] - y) < tol);
            const gw = s.gm.find(m => m[2] === 0 && Math.hypot(m[0] - x, m[1] - y) < tol);
            const gr = s.gm.find(m => m[2] === 1 && Math.hypot(m[0] - x, m[1] - y) < tol);
            if (edible) {
              g.preyOff++; if (wd) g.preyOffWhiteDots++; if (gw) g.preyOffGrowWhite++;
              if (wd && wd[2] != null) { g.preyOffSizeRead++; g.preyOffSizeErr.push(wd[2] / r); }
              if (d < 1000) { g.preyOffNear++; if (wd) g.preyOffNearWhiteDots++; }
            } else if (lethal) {
              g.lethalOff++; if (gr) g.lethalOffRed++; if (wd && !gr) g.lethalOffAsWhite++;
            }
          }
        }
        for (const m of s.wd) {
          if (Math.abs(m[0]) < hw && Math.abs(m[1]) < hh) continue;
          g.whiteDots++;
          const t = s.tru.filter(q => Math.hypot(q[0] - m[0], q[1] - m[1]) < tol).sort((a, b) => Math.hypot(a[0] - m[0], a[1] - m[1]) - Math.hypot(b[0] - m[0], b[1] - m[1]))[0];
          if (t) { g.whiteDotsMatched++; if (t[2] * 1.08 <= R) g.whiteDotsEdible++; if (t[2] >= R * 1.08) g.whiteDotsLethal++; }
        }
      }
    }
  }
}

const q = (xs, p) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return Math.round(s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + .5))] * 100) / 100; };
const rate = (a, b) => b ? Math.round(a / b * 1000) / 1000 : null;
const summary = {format: 'ocr-perception-metrics-1', tool: 'scripts/replay/perception-metrics.mjs', games, samples, groups: {}};
for (const [geom, bs] of Object.entries(groups)) {
  summary.groups[geom] = {};
  for (const [b, g] of Object.entries(bs)) {
    if (!g.samples) continue;
    summary.groups[geom][b] = {
      samples: g.samples,
      onScreenPrey: {n: g.preyInView, detected: rate(g.preyDetected, g.preyInView), clippedOfDetected: rate(g.preyClipped, g.preyDetected),
        redOfDetected: rate(g.preyRed, g.preyDetected), usableAsMeal: rate(g.preyUsable, g.preyInView), usableUnderClipFit: rate(g.preyUsableClipFit, g.preyInView), sizeReadOverTrue: [q(g.preySizeRatio, .1), q(g.preySizeRatio, .5), q(g.preySizeRatio, .9)]},
      onScreenLethal: {n: g.lethalInView, detected: rate(g.lethalDetected, g.lethalInView), flaggedOfDetected: rate(g.lethalFlagged, g.lethalDetected), acceptedAsMealUnderClipFit: rate(g.lethalAcceptedClipFit, g.lethalDetected)},
      offScreenPrey: {n: g.preyOff, whiteDotsRecall: rate(g.preyOffWhiteDots, g.preyOff), growMarkersWhiteRecall: rate(g.preyOffGrowWhite, g.preyOff),
        within1000: g.preyOffNear, whiteDotsRecallWithin1000: rate(g.preyOffNearWhiteDots, g.preyOffNear),
        sizeReadOfFound: rate(g.preyOffSizeRead, g.preyOffWhiteDots), sizeReadOverTrue: [q(g.preyOffSizeErr, .1), q(g.preyOffSizeErr, .5), q(g.preyOffSizeErr, .9)]},
      offScreenLethal: {n: g.lethalOff, redRecall: rate(g.lethalOffRed, g.lethalOff), shownAsWhiteOnly: rate(g.lethalOffAsWhite, g.lethalOff)},
      whiteDotsOffView: {n: g.whiteDots, matched: rate(g.whiteDotsMatched, g.whiteDots), edibleOfMatched: rate(g.whiteDotsEdible, g.whiteDotsMatched), lethalOfMatched: rate(g.whiteDotsLethal, g.whiteDotsMatched)},
    };
  }
}
const text = JSON.stringify(summary, null, 2) + '\n';
if (out) fs.writeFileSync(out, text); else process.stdout.write(text);
