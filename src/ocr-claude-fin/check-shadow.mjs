// Shadow check: Claude Fin makes the same decisions as claude-103 where claude-103 already used one path
// (the iPhone view, v2.22 and v2.13). The claude console page plays claude-103 on a virtual clock (DET); after
// each claude-103 decision, Claude Fin's decision function runs on the same screen reading, speed and time, with its
// own memory, and the two directions are compared. Desktop views are expected to differ (Fin removes the switches).
//
// Usage (server from `npm run build && npm run dev` on port 4173):
//   PLAYWRIGHT_DIR=<dir> node src/ocr-claude-fin/check-shadow.mjs <out.json> [seeds=2] [gameSeconds=90] [geometry=iphone]
import {readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const req = createRequire(process.env.PLAYWRIGHT_DIR ? process.env.PLAYWRIGHT_DIR + '/' : import.meta.url);
const {chromium} = req('playwright');
const [out, seedsArg = '2', secondsArg = '90', geometry = 'iphone'] = process.argv.slice(2);
const base = process.env.BASE_URL || 'http://localhost:4173';
let fin = (await readFile(new URL('controller.js', import.meta.url), 'utf8'))
  .replace(/__(c35mem|c66tags|c85hist|c87|c92|m104)\b/g, '__fin_$1');
// SHADOW_SPAWN=v222 (diagnosis): use claude-103's wall-spawn size on every edition, to isolate that physics change.
if (process.env.SHADOW_SPAWN === 'v222') { const a = 'spawnMax: R => scaled ? cap ? Math.min(cap, 6.2 * R) : 6.2 * R : 155'; if (!fin.includes(a)) throw Error('spawn anchor'); fin = fin.replace(a, 'spawnMax: R => Math.min(200, 6.2 * R)'); }
const vclock = fileURLToPath(new URL('../../scripts/replay/vclock.js', import.meta.url));
const {patchGameBody} = await import('../../scripts/replay/seed-hook.mjs');
const VIEW = {iphone: {vp: {width: 420, height: 900}, frame: [402, 618]}, qhd: {vp: {width: 2560, height: 1440}, frame: null}}[geometry];
const browser = await chromium.launch({channel: 'chrome', headless: true});
const results = [];
for (const version of (process.env.VERSIONS || 'v2.22,v2.13').split(',')) for (let s = 0; s < Number(seedsArg); s++) {
  const ctx = await browser.newContext({viewport: VIEW.vp, deviceScaleFactor: 1});
  await ctx.addInitScript({path: vclock});
  await ctx.addInitScript(() => { if (window === window.top) window.__rpMode = 'rec'; });
  const url = base + '/ocr-gui-design/claude/';
  await ctx.route(u => u.href.startsWith(url), async route => { const res = await route.fetch(); await route.fulfill({response: res, body: patchGameBody(await res.text())}); });
  const page = await ctx.newPage();
  await page.goto(url);
  await page.selectOption('#gameChoice', '/' + version);
  await page.waitForFunction(v => document.getElementById('gameVersion').textContent.includes(v) && !document.getElementById('go').disabled, version, {timeout: 120000});
  await page.selectOption('#strategy', 'claude-103');
  if (VIEW.frame) await page.evaluate(([w, h]) => { Object.assign(document.getElementById('game').style, {width: w + 'px', height: h + 'px', maxWidth: 'none', aspectRatio: 'auto'}); }, VIEW.frame);
  else await page.evaluate(() => { const g = document.getElementById('game'); document.documentElement.style.setProperty('--view-scale', 2250 / g.parentElement.clientWidth); });
  await page.waitForTimeout(700);
  await page.addScriptTag({content: fin});
  if (process.env.SHADOW_PHYS) await page.evaluate(p => { window.__SHADOW_PHYS = p; }, process.env.SHADOW_PHYS);
  await page.evaluate(v => {
    ClaudeFin.reset(window.__SHADOW_PHYS || v);
    const S = window.__shadow = {n: 0, same: 0, sameReason: 0, sameEscape: 0, diffs: [], errors: 0, heading: {x: 1, y: 0}};
    window.ocrTestRecord = r => {
      try {
        const doc = document.getElementById('game').contentDocument;
        const analysis = {objects: r.objects, map: r.map, velocity: r.velocity};
        const d = ClaudeFin._decide(analysis, doc, r.hud, r.speed, r.velocity, S.heading, {timestamp: r.ms}, v);
        if (d.mapStatus !== 'lost') S.heading = d;
        const o = r.planOutput; S.n++;
        if (d.name === o.name) S.same++; else if (S.diffs.length < 40) S.diffs.push([r.hudTime, r.hud, o.name, d.name, o.reason, d.reason]);
        if (d.reason === o.reason) S.sameReason++;
        if (!!d.escaping === !!o.escaping) S.sameEscape++;
      } catch (e) { S.errors++; S.lastError = String(e).slice(0, 200); }
    };
  }, version);
  await page.evaluate(seed => { window.__rpSeed = seed; window.__vc.manual(); document.getElementById('go').onclick(); }, 70001 + s);
  const stop = Number(secondsArg);
  for (let i = 0; i < 400; i++) {
    const st = await page.evaluate(async () => { const rt = window.__vc.real.setTimeout; for (let k = 0; k < 60; k++) { window.__vc.run(1000 / 60); await new Promise(r => rt(r, 0)); }
      const d = document.getElementById('game').contentDocument, t = (d.getElementById('time')?.textContent || '').match(/(\d+):(\d+)/);
      return {left: t ? Number(t[1]) * 60 + Number(t[2]) : null, ended: !!d.querySelector('#gameEnding.visible') || document.querySelectorAll('#runs li').length > 0, size: Number(d.getElementById('size')?.textContent) || null}; });
    if (st.ended || (st.left !== null && 300 - st.left >= stop)) { const S = await page.evaluate(() => window.__shadow); results.push({version, seed: 70001 + s, geometry, gameSeconds: st.left === null ? null : 300 - st.left, size: st.size, ended: st.ended, ...S, heading: undefined}); break; }
  }
  const r = results.at(-1);
  console.log(version, r?.seed, 'decisions', r?.n, 'same direction', r?.same, 'same reason', r?.sameReason, 'errors', r?.errors, r?.lastError || '');
  await ctx.close();
}
await browser.close();
await writeFile(out, JSON.stringify({format: 'claude-fin-shadow-1', base: 'claude-103', results}, null, 1));
