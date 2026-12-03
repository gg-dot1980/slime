// Exact replay of a seeded game logged by scripts/ocr-claude-batch.mjs (SEED=… REPLAY_DIR=…). Local testing only.
// The game runs on a virtual clock (the logged rAF timestamps) with the logged per-frame input; after every update()
// the game state digest is compared with the live run. Prints one JSON line per log; no images are written.
// Usage: [PLAYWRIGHT_DIR=…] [HUDCAL=<dir>] node scripts/replay/replay-game.mjs <controller-url> <log.json> [more logs…]
// HUDCAL=<dir> (private): also emulate the /record HUD sampler (every 3rd frame ≈ 50 ms, record on change, game-time ms)
// and log the true NPC meals, one <log>.hudcal.json per game, for scripts/replay/calibrate-hud.mjs.
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {patchGameBody} from './seed-hook.mjs';
const req = createRequire(process.env.PLAYWRIGHT_DIR ? process.env.PLAYWRIGHT_DIR + '/' : import.meta.url);
const {chromium} = req('playwright');
const [url, ...files] = process.argv.slice(2);
if (!url || !files.length) throw Error('usage: replay-game.mjs <controller-url> <log.json>…');

// Same window/canvas geometry as the batch runner (OCR_GEOMETRY of the logged run).
const GEO = {
  qhd: {viewport: {width: 2560, height: 1440}, touch: false},
  mobile: {viewport: {width: 402, height: 753}, touch: true},
  iphone: {viewport: {width: 420, height: 900}, touch: true},
  standard: {viewport: {width: 2000, height: 1163}, touch: false},
};
async function applyGeometry(page, geometry) {
  if (geometry === 'qhd') await page.evaluate(() => { const g = document.getElementById('game'); document.documentElement.style.setProperty('--view-scale', 2250 / g.parentElement.clientWidth); });
  if (geometry === 'iphone') await page.evaluate(() => { const g = document.getElementById('game'); Object.assign(g.style, {width: '402px', height: '618px', maxWidth: 'none', aspectRatio: 'auto'}); });
  await page.waitForTimeout(700);
}

const browser = await chromium.launch({channel: 'chrome', headless: true});
for (const file of files) {
  const log = JSON.parse(await readFile(file, 'utf8'));
  const g = GEO[log.geometry] || GEO.standard;
  const ctx = await browser.newContext({viewport: g.viewport, deviceScaleFactor: 1, hasTouch: g.touch});
  // DEATHCTX=<dir> (private, local analysis): also expose a read-only state getter and keep the world around the player
  // every 0.25 s over the last 10 s of the game (NPCs within 1200 px: offset, radius, velocity, chasing flag).
  const DC = process.env.DEATHCTX;
  await ctx.route(u => u.href.startsWith(url), async route => { const res = await route.fetch(); let b = await res.text();
    if (DC) { const anchor = "(()=>{'use strict';"; b = b.split(anchor).join(anchor + "window.__dbg=()=>({player,slimes,elapsed});"); }
    await route.fulfill({response: res, body: patchGameBody(b)}); });
  await ctx.addInitScript(L => { if (window === window.top) { window.__rpMode = 'play'; window.__rpLog = L; window.__rpCal = L.cal; } }, {seed: log.seed, head: log.head, frames: log.frames, dig: log.dig, cal: !!process.env.HUDCAL});
  const page = await ctx.newPage();
  const out = {file: file.split('/').pop(), version: log.version, geometry: log.geometry, seed: log.seed, frames: log.frames.length, liveOutcome: log.outcome};
  const t0 = Date.now();
  try {
    await page.goto(url);
    await page.selectOption('#gameChoice', '/' + log.version);
    await page.waitForFunction(v => document.getElementById('gameVersion').textContent.includes(v) && !document.getElementById('go').disabled, log.version, {timeout: 30000});
    await applyGeometry(page, log.geometry);
    const frame = await (await page.$('#game')).contentFrame();
    // Start exactly as the controller does (joystick button first if present, then the start button); no controller tick runs.
    await frame.evaluate(() => {
      const bs = [...document.querySelectorAll('button')];
      bs.find(b => /^(改用螢幕搖桿|Use joystick)$/i.test(b.textContent.trim()))?.click();
      bs.find(b => /^(開始遊戲|再玩一次|play|play again)$/i.test(b.textContent.trim())).click();
    });
    const ts = log.frames.map(f => f[0]);
    if (DC) await frame.evaluate(e => { window.__dcEnd = e; }, Number(log.dig.at(-1)?.[0] ?? 0));
    for (let i = 0; i < ts.length; i += 300) {
      const r = await frame.evaluate(chunk => {
        const R = window.__rp, H = R.hud ||= [], txt = id => document.getElementById(id)?.textContent || '';
        for (const t of chunk) {
          window.__rpStep(t);
          if (window.__dcEnd != null && R.i % 15 === 0 && typeof window.__dbg === 'function') { const d = window.__dbg();
            if (d.elapsed >= window.__dcEnd - 10) { const P = d.player; (R.dc ||= []).push({t: Math.round(d.elapsed * 100) / 100, R: Math.round(P.r * 10) / 10, pv: [Math.round(P.vx || 0), Math.round(P.vy || 0)],
              n: d.slimes.filter(q => Math.hypot(q.x - P.x, q.y - P.y) - q.r - P.r < 1200).map(q => [Math.round(q.x - P.x), Math.round(q.y - P.y), Math.round(q.r * 10) / 10, Math.round(q.vx || 0), Math.round(q.vy || 0), q.target && q.target.chase ? 1 : 0])}); } }
          if (R.eats && R.i % 3 === 0) {
            const m = txt('time').match(/(\d+):(\d+)/), h = [Number(R.dig[R.i - 1]?.[0] ?? 0) * 1000, 'h', Number(txt('size')), Number(txt('eaten')), m ? Number(m[1]) * 60 + Number(m[2]) : null];
            const prev = H.at(-1); if (!prev || prev[2] !== h[2] || prev[3] !== h[3] || prev[4] !== h[4]) H.push(h);
          }
        }
        return {i: R.i, div: R.div};
      }, ts.slice(i, i + 300));
      if (r.div) break;
    }
    const R = await frame.evaluate(() => { const R = window.__rp; return {i: R.i, div: R.div, last: R.dig.at(-1)}; });
    out.replayed = R.i;
    out.divergence = R.div;
    // Strict: every logged frame must match. stopAt (frame index when the runner pressed stop at the 150 s cutoff) is
    // kept only as information; the pause it causes is replayed through the game's own setPaused().
    out.stopAt = log.stopAt ?? null;
    out.exact = !R.div && R.i === log.frames.length;
    if (DC) { const dc = await frame.evaluate(() => window.__rp.dc || []); await mkdir(DC, {recursive: true, mode: 0o700});
      await writeFile(DC + '/' + out.file.replace(/\.json$/, '') + '.death.json', JSON.stringify({version: log.version, strategy: log.strategy, outcome: log.outcome, exact: out.exact, dc}), {mode: 0o600}); out.deathctx = dc.length; }
    if (process.env.HUDCAL) {
      const cal = await frame.evaluate(() => ({hud: window.__rp.hud || [], eats: window.__rp.eats || []}));
      await mkdir(process.env.HUDCAL, {recursive: true, mode: 0o700});
      await writeFile(process.env.HUDCAL + '/' + out.file.replace(/\.json$/, '') + '.hudcal.json', JSON.stringify({version: log.version, exact: out.exact, ...cal}), {mode: 0o600});
      out.hudcal = {hud: cal.hud.length, npcMeals: cal.eats.length};
    }
  } catch (e) { out.error = String(e).slice(0, 300); }
  out.wallSeconds = Math.round((Date.now() - t0) / 1000);
  console.log(JSON.stringify(out));
  await ctx.close();
}
await browser.close();
