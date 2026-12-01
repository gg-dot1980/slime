// Validate a /record export (slime-rec-1) and summarise what its HUD proves. Local tool; the export stays private.
// Usage: node scripts/replay/validate-recordings.mjs <recordings.json> [--out summary.json] [--detail local-detail.json]
//   --out     aggregate summary only (no per-run ids, events or per-meal lists): safe to publish under the ocr rules
//   --detail  per-run results including the inferred meals: keep in a private folder
import {readFile, writeFile} from 'node:fs/promises';
import {checkRun, quant} from './recording-checks.mjs';

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--out' && args[args.indexOf(a) - 1] !== '--detail');
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
if (!file) throw Error('usage: validate-recordings.mjs <recordings.json> [--out summary.json] [--detail detail.json]');
const data = JSON.parse(await readFile(file, 'utf8'));
if (data.format !== 'slime-rec-1' || !Array.isArray(data.runs)) throw Error('not a slime-rec-1 export');

const rows = data.runs.map(checkRun);
const med = xs => quant(xs.filter(x => x != null), [0.5])[0];
const tally = xs => xs.reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {});
const groups = {};
for (const r of rows) (groups[r.version + ' / ' + (r.result ?? 'none')] ||= []).push(r);

const summary = {
  format: 'slime-rec-check-1', tool: 'scripts/replay/validate-recordings.mjs', runs: rows.length,
  status: tally(rows.map(r => r.status)),
  issues: tally(rows.flatMap(r => r.issues.map(i => i.split(':')[0]))),
  warnings: tally(rows.flatMap(r => r.warn.map(i => i.split(':')[0]))),
  clockRatio: quant(rows.map(r => r.clockRatio).filter(x => x != null)),
  groups: Object.fromEntries(Object.entries(groups).map(([k, rs]) => {
    const clean = rs.filter(r => r.status === 'clean');
    const all = clean.flatMap(r => r._meals.filter(m => !m.multi));
    return [k, {
      runs: rs.length, clean: clean.length,
      sizeAtMedian: Object.fromEntries([30, 60, 90, 120, 150].map(s => [s, med(clean.map(r => r.sizeAt[s]))])),
      finalSecMedian: med(clean.map(r => r.final?.sec)),
      mealsPerRunMedian: med(clean.map(r => r.meals.provable)),
      preyRatioMid: quant(all.map(m => (m.ratioLo + m.ratioHi) / 2)).map(x => x && Math.round(x * 100) / 100),
      preyRatioWidth: quant(all.map(m => m.ratioHi - m.ratioLo)).map(x => x && Math.round(x * 100) / 100),
      naiveOverMid: quant(all.map(m => m.naive / ((m.rLo + m.rHi) / 2))).map(x => x && Math.round(x * 100) / 100),
    }];
  })),
};
console.log(JSON.stringify(summary, null, 1));
if (opt('--out')) await writeFile(opt('--out'), JSON.stringify(summary, null, 1) + '\n');
if (opt('--detail')) await writeFile(opt('--detail'), JSON.stringify(rows), {mode: 0o600});
