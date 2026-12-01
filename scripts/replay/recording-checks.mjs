// Checks for player recordings (format slime-rec-1, the /record export of tools/recording-analysis/client.mjs).
// Check 1: is the record complete and self-consistent? Check 3: what does the HUD prove (player size is exact up to
// rounding; NPC meals give a bounded prey size)? Pure functions; no I/O. Used by validate-recordings.mjs and by the
// local calibration against seeded replays (calibrate-hud.mjs).
//
// Game facts used (src/game.html v2.22 and src/game-v2.13.html, identical in these parts):
//   food:  inc = max(0.38, food.r*0.035), food.r in [7,13]  ->  each food adds 0.38..0.455
//   NPC:   gross = sqrt(R^2 + 0.55 r^2) - R, loss = rand(0.1,0.4), net = gross*(1-loss)   (v2.22 caps R at 200)
//   eat rule: player eats an NPC when R >= 1.08 r; HUD shows Math.round(R), eaten count, remaining mm:ss.
export const FOOD_MIN = 0.38, FOOD_MAX = 0.455, LOSS_MIN = 0.1, LOSS_MAX = 0.4, EAT_RATIO = 1.08;

const preyR = (R, gross) => Math.sqrt(Math.max(0, (R + gross) ** 2 - R * R) / 0.55);
export const maxNet = R => (Math.sqrt(R * R + 0.55 * (R / EAT_RATIO) ** 2) - R) * (1 - LOSS_MIN);

// One HUD step a -> b ([size, eaten, remain] display values). Returns null (no NPC provable), or the bounded meal.
// Assumes at most one NPC in the step (dE-1 foods); 'multi' marks steps whose jump exceeds one NPC's maximum.
export function inferMeal(a, b) {
  const dE = b.eaten - a.eaten, dR = b.size - a.size;
  if (dE < 1) return null;
  const lo = dR - 1, hi = dR + 1;                       // true growth bounds from two roundings (±0.5 each)
  if (lo <= FOOD_MAX * dE) return null;                  // could be all food: no NPC provable
  const foods = dE - 1;
  const netLo = Math.max(1e-6, lo - FOOD_MAX * foods), netHi = hi - FOOD_MIN * foods;
  const Rlo = a.size - 0.5, Rhi = a.size + 0.5 + FOOD_MAX * foods;  // foods may precede the NPC within the step
  const rLo = preyR(Rlo, netLo / (1 - LOSS_MIN)), rHi = Math.min(preyR(Rhi, netHi / (1 - LOSS_MAX)), Rhi / EAT_RATIO);
  const naive = preyR(a.size, Math.max(0, dR - FOOD_MIN * foods)); // prior analysis: no digestion loss, no rounding
  return {R: a.size, dE, dR, rLo, rHi, ratioLo: rLo / Rhi, ratioHi: Math.min(rHi / Rlo, 1 / EAT_RATIO), naive, multi: netLo > maxNet(Rhi)};
}

const q = (xs, p) => { if (!xs.length) return null; const s = [...xs].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
export const quant = (xs, ps = [0.1, 0.5, 0.9]) => ps.map(p => q(xs, p));
const r2 = x => x == null ? null : Math.round(x * 100) / 100;

// HUD events of a run: [ms, 'h', size, eaten, remain] -> [{ms,size,eaten,remain}]
export const hudOf = events => events.filter(e => e[1] === 'h').map(e => ({ms: e[0], size: e[2], eaten: e[3], remain: e[4]}));

export function checkRun(run) {
  const ev = Array.isArray(run.events) ? run.events : [];
  const issues = [], warn = [];
  // --- check 1: completeness and consistency ---
  if (!ev.length) issues.push('no-events');
  const start = ev.find(e => e[1] === 'start'), end = [...ev].reverse().find(e => e[1] === 'end');
  // Real /record exports (2026-12-01): 42 of 44 runs begin with a ['ui', ...] event (the start button) before 'start'.
  const firstGame = ev.find(e => e[1] !== 'ui');
  if (!start || firstGame?.[1] !== 'start') issues.push('no-start');
  if (start && run.version && start[2] !== run.version) issues.push('version-mismatch');
  if (!end) warn.push('no-end');
  const result = end?.[2] ?? run.result ?? null;
  if (end && run.result && end[2] !== run.result) issues.push('result-mismatch');
  // Pointer events (pm/pd/pu/lostcapture) carry the browser's coalesced pointer timestamps, which are not ordered with the
  // recorder's own clock (real exports: 162,506 of 266,367 pm events behind the running maximum). They are checked apart.
  const POINTER = new Set(['pm', 'pd', 'pu', 'lostcapture']);
  let back = 0, tMax = -Infinity, pBack = 0, pLast = -Infinity;
  for (const e of ev) {
    if (POINTER.has(e[1])) { if (e[0] < pLast) pBack++; pLast = Math.max(pLast, e[0]); continue; }
    if (e[0] < tMax) back++; tMax = Math.max(tMax, e[0]);
  }
  if (back) issues.push('time-backwards:' + back);
  if (pBack) warn.push('pointer-time-unordered');
  const hud = hudOf(ev);
  if (!hud.length) issues.push('no-hud');
  let shrink = 0, eatBack = 0, clockUp = 0, tooBig = 0, impossible = 0;
  for (let i = 1; i < hud.length; i++) {
    const a = hud[i - 1], b = hud[i];
    if (b.size < a.size) shrink++;
    if (b.eaten < a.eaten) eatBack++;
    if (a.remain != null && b.remain != null && b.remain > a.remain) clockUp++;
    const dE = b.eaten - a.eaten, dR = b.size - a.size;
    if (dE > 0 && dR + 1 < FOOD_MIN * dE - 1e-9 && b.size < 200) impossible++;              // grew less than dE foods allow
    if (dR - 1 > dE * Math.max(FOOD_MAX, maxNet(a.size + 0.5 + FOOD_MAX * dE))) tooBig++;   // grew more than dE NPCs allow
    if (dE === 0 && dR > 1) impossible++;                                                        // grew without eating
  }
  if (shrink) issues.push('size-decreased:' + shrink);
  if (eatBack) issues.push('eaten-decreased:' + eatBack);
  if (clockUp) issues.push('clock-increased:' + clockUp);
  if (impossible) issues.push('growth-impossible:' + impossible);
  if (tooBig) issues.push('growth-too-large:' + tooBig);
  const last = hud.at(-1);
  if (last && run.size != null && Math.abs(run.size - last.size) > 0.5) warn.push('meta-size-differs');
  if (last && run.eaten != null && run.eaten !== last.eaten) warn.push('meta-eaten-differs');
  if (result === 'clear' && last && last.size + maxNet(last.size + 0.5) + 1 < 200) issues.push('clear-unreachable');
  if (result === 'timeout' && last && last.remain > 1) issues.push('timeout-clock-left');
  const count = t => ev.filter(e => e[1] === t).length;
  const interruptions = {pause: ev.filter(e => e[1] === 'pause' && e[2]).length, blur: count('blur'), hidden: ev.filter(e => e[1] === 'hid' && e[2] === 1).length};
  // Game clock vs wall clock while running (game time only advances in unpaused frames, dt capped at 40 ms).
  let pausedMs = 0, pauseAt = null; for (const e of ev) if (e[1] === 'pause') { if (e[2]) pauseAt = e[0]; else if (pauseAt != null) { pausedMs += e[0] - pauseAt; pauseAt = null; } }
  const h0 = hud[0], hN = last;
  let clockRatio = null;
  if (h0 && hN && hN.remain != null && h0.remain != null && hN.ms - h0.ms > 20000) clockRatio = ((h0.remain - hN.remain)) / ((hN.ms - h0.ms - pausedMs) / 1000);
  if (clockRatio != null && Math.abs(clockRatio - 1) > 0.05) warn.push('game-clock-ratio:' + r2(clockRatio));
  let gap = 0; for (let i = 1; i < hud.length; i++) gap = Math.max(gap, hud[i].ms - hud[i - 1].ms);
  if (gap > 2500 && !(interruptions.pause || interruptions.hidden)) warn.push('hud-gap-ms:' + gap);
  const vecs = ev.filter(e => e[1] === 'v');
  const badVec = vecs.filter(e => Math.hypot(e[2], e[3]) > 1.02 || ![0, 1].includes(e[4])).length;
  if (badVec) issues.push('input-out-of-range:' + badVec);
  const controls = [...new Set(ev.filter(e => e[1] === 'ctl').map(e => e[2]))];
  const status = issues.length ? 'inconsistent' : !end ? 'incomplete' : result === 'aborted' ? 'aborted'
    : (interruptions.pause || interruptions.blur || interruptions.hidden) ? 'interrupted' : 'clean';
  // --- check 3: what the HUD proves ---
  const gameSec = h => h.remain == null ? null : 300 - h.remain;
  const sizeAt = s => { let v = null; for (const h of hud) { const g = gameSec(h); if (g != null && g <= s) v = h.size; } return v; };
  const meals = []; for (let i = 1; i < hud.length; i++) { const m = inferMeal(hud[i - 1], hud[i]); if (m) meals.push({...m, sec: gameSec(hud[i])}); }
  const single = meals.filter(m => !m.multi);
  return {
    id: run.id, version: run.version, result, status, issues, warn, interruptions, controls,
    client: {w: run.client?.w ?? run.client?.vw ?? null, h: run.client?.h ?? run.client?.vh ?? null},
    events: ev.length, hudSteps: hud.length, clockRatio: r2(clockRatio), maxHudGapMs: gap,
    final: last ? {size: last.size, eaten: last.eaten, sec: gameSec(last)} : null,
    sizeAt: {30: sizeAt(30), 60: sizeAt(60), 90: sizeAt(90), 120: sizeAt(120), 150: sizeAt(150)},
    meals: {provable: meals.length, multi: meals.length - single.length,
      ratioMid: quant(single.map(m => (m.ratioLo + m.ratioHi) / 2)).map(r2),
      ratioWidth: quant(single.map(m => m.ratioHi - m.ratioLo)).map(r2),
      naiveOverMid: quant(single.map(m => m.naive / ((m.rLo + m.rHi) / 2))).map(r2)},
    _meals: meals, // detail for local use only; validate-recordings.mjs drops it from the public summary
  };
}
