// Derive controller.js (Claude Fin) from the frozen Claude console page.
//
// Claude Fin is the end of the Claude series: the claude-103 rule set with every game-version and view-size
// switch removed, so one decision path runs for every edition and screen size. Only game physics stays
// edition-specific (whether NPC spawns scale with the player and whether NPCs are capped at 200), because those
// are facts of the game, not strategy choices.
//
// Steps (all mechanical, so the result can be re-derived and audited):
//  1. Take the perception code, the planner module (G46) and the decision body of tick() from src/ocr-claude.html
//     (pinned below).
//  2. Replace the switches: the strategy is fixed to claude-103, "v2.22 path" (gv22) is always on, "small view"
//     (view < 700 px) is always on, planGrow46 always uses planHunt46, and the v2.22-only physics tests
//     (cap 200 immunity, spawn size, cappedGame) read FIN_PHYS instead of the version string.
//  3. Constant-fold the rule flags (G46.C38.*) and drop the code of rules that are off.
//
// Usage: TOOLS_DIR=<dir with node_modules/{acorn,terser}> node src/ocr-claude-fin/derive.mjs
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';

const req = createRequire(process.env.TOOLS_DIR ? process.env.TOOLS_DIR + '/' : import.meta.url);
const acorn = req('acorn'), {minify} = req('terser');
const here = name => new URL(name, import.meta.url);
const SOURCE_SHA256 = '99193eb7ce27dd962b3c1090bc23f268789ac1fe11b206271f937968a059f4fc'; // claude-108 page, ocr @ 4e8006e
const BASE = 'claude-103';

const html = await readFile(here('../ocr-claude.html'), 'utf8');
if (createHash('sha256').update(html).digest('hex') !== SOURCE_SHA256) throw Error('src/ocr-claude.html differs from the pinned source');
const open = '<script>(()=>{const $=id=>document.getElementById(id)';
const scriptStart = html.indexOf(open) + '<script>'.length, scriptEnd = html.indexOf('</script>', scriptStart);
const src = html.slice(scriptStart, scriptEnd);
const ast = acorn.parse(src, {ecmaVersion: 'latest'});
const walk = (n, f) => { if (!n || typeof n.type !== 'string') return; f(n); for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach(x => walk(x, f)); else if (v && typeof v.type === 'string') walk(v, f); } };

let tick; walk(ast, n => { if (n.type === 'FunctionDeclaration' && n.id?.name === 'tick') tick = n; });
let dDecl; walk(tick, n => { if (!dDecl && n.type === 'VariableDeclarator' && n.id.name === 'd' && n.init?.type === 'ConditionalExpression') dDecl = n; });
const body = dDecl.init.consequent.callee.body;
let decide = src.slice(body.start + 1, body.end - 1);

// Perception and planners: from isPlayerComponent up to the UI helpers.
const libStart = src.indexOf('function isPlayerComponent('), libEnd = src.indexOf('let lastVision=0;');
let lib = src.slice(libStart, libEnd);

function replaceAll(text, from, to, min = 1) {
  const n = text.split(from).length - 1;
  if (n < min) throw Error('pattern not found: ' + from);
  return text.split(from).join(to);
}
// Small-view switches become unconditional.
decide = replaceAll(decide, '(mp?.viewWidth||2000)<700', 'true');
decide = replaceAll(decide, '(mp.viewWidth||2000)<700', 'true');
lib = replaceAll(lib, '(map.viewWidth || 1200) < 700', 'true');
// Edition-specific strategy switches: claude-103's v2.13-only switches (port103, lateMeal13) are not needed once
// every edition uses the same path.
decide = replaceAll(decide, "runGameVersion==='v2.13'", 'false');
// Physics: immunity exists only where NPCs are capped at 200; wall spawns use the edition's spawn size.
decide = replaceAll(decide, "runGameVersion==='v2.22'&&hud>=186", 'FIN_PHYS.cap200&&hud>=186');
decide = replaceAll(decide, 'Math.min(200,6.2*hud)', 'FIN_PHYS.spawnMax(hud)');
lib = replaceAll(lib, "/(?:^|\\/)v2\\.22(?:$|[/?#])/.test(String(gameVersion || ''))", 'FIN_PHYS.cap200', 2);
lib = replaceAll(lib, "if (gameVersion === 'v2.22' || C38.port103) return planHunt46(", 'return planHunt46(');

// Pass 1: fold the strategy test and read the flag values set for claude-103.
const pass1 = await minify(`function decideFin(){${decide}}`, {
  compress: {global_defs: {runStrategy: BASE, gv22: true}, passes: 3, unused: false, dead_code: true, side_effects: true, sequences: true},
  mangle: false, format: {beautify: false, comments: false}, toplevel: false
});
const flags = {};
for (const m of pass1.code.matchAll(/G46\.C38\.(\w+)=((?:G46\.C38\.\w+=)*)(!0|!1|true|false)\b/g)) {
  const value = m[3] === '!0' || m[3] === 'true';
  flags[m[1]] = value;
  for (const n of m[2].matchAll(/G46\.C38\.(\w+)=/g)) flags[n[1]] = value;
}
const declared = /const C38=\{([^}]*)\}/.exec(lib)[1].split(',').map(x => x.split(':')[0].trim());
for (const name of declared) if (!(name in flags)) flags[name] = false;
{const bad=[...pass1.code.matchAll(/G46\.C38\.\w+=(?!(?:G46\.C38\.\w+=)*(?:!0|!1|true|false)\b)/g)].map(m=>pass1.code.slice(m.index,m.index+90));if(bad.length){console.log(bad.join("\n"));throw Error("a flag is not constant after folding");}}

// Pass 2: replace flag reads by constants, drop the flag object and assignments.
let decide2 = pass1.code.replace(/^function decideFin\(\)\{/, '').replace(/\}$/, '');
decide2 = decide2.replace(/G46\.C38\.(\w+)=(?:G46\.C38\.\w+=)*(?:!0|!1|true|false)\b[;,]?/g, '');
decide2 = decide2.replace(/G46\.C38\.(\w+)/g, (_, f) => { if (!(f in flags)) throw Error('unknown flag ' + f); return String(flags[f]); });
lib = lib.replace(/const C38=\{[^}]*\};/, '');
lib = lib.replace(/return \{growMarkers,planGrow46,C38\};/, 'return {growMarkers,planGrow46};');
lib = lib.replace(/\bC38\.(\w+)\b(?!\s*=[^=])/g, (_, f) => { if (!(f in flags)) throw Error('unknown flag ' + f); return String(flags[f]); });
if (/\bC38\s*[.\[=]/.test(lib + decide2)) throw Error('flag reference left');

const on = Object.entries(flags).filter(([, v]) => v).map(([k]) => k).sort();
const wrapper = `
const ClaudeFin = (() => {

const out = document.createElement('canvas'), ctx = out.getContext('2d', {willReadFrequently: true});
const timing = {capture() {}}; // the console page's capture timing log is not kept here
// Game physics by edition (not strategy): spawn scaling with the player (v2.20+) and the NPC size cap of 200 (v2.22+).
function physicsFor(edition) {
  const m = /^v?(\\d+)\\.(\\d+)/.exec(String(edition || '')), n = m ? Number(m[1]) * 100 + Number(m[2]) : 222;
  const scaled = n >= 220, cap = n >= 222 ? 200 : null;
  return {edition: String(edition || ''), scaled, cap, cap200: cap === 200,
    spawnMax: R => scaled ? (cap ? Math.min(cap, 6.2 * R) : 6.2 * R) : 155};
}
let FIN_PHYS = physicsFor('v2.22');
${lib}
function decideFin(analysis, doc, hud, speed, velocity, heading, imageState, runGameVersion) {
  const objects = analysis.objects;
  ${decide2}
}
const STATE_KEYS = ['__c35mem', '__c66tags', '__c85hist', '__c87', '__c92', '__m104'];
let velocity = {x: 0, y: 0}, heading = {x: 1, y: 0}, last = 0, overruns = 0, edition = 'v2.22';
function reset(nextEdition) {
  edition = String(nextEdition || 'v2.22'); FIN_PHYS = physicsFor(edition);
  for (const k of STATE_KEYS) window[k] = /mem|tags|hist/.test(k) ? [] : null;
  imageState = null; velocity = {x: 0, y: 0}; heading = {x: 1, y: 0}; last = performance.now(); overruns = 0;
}
// One decision. moving: whether direction keys are held now. Returns null when the screen cannot be read,
// {discard: true} when the decision took longer than 200 ms (keys are released and the next frame is read fresh),
// otherwise the planner's decision ({x, y, name, reason, escaping, threats, mapStatus, ...}).
function step({canvas, hud, mixText, doc, now = performance.now(), moving}) {
  const speed = hudSpeed(hud, mixText), dt = Math.max(0, Math.min(.2, (now - last) / 1000)), follow = 1 - Math.exp(-4.2 * dt);
  if (moving) { velocity.x += (heading.x * speed - velocity.x) * follow; velocity.y += (heading.y * speed - velocity.y) * follow; }
  else velocity = {x: 0, y: 0};
  const analysis = readImage(canvas, hud, now, velocity);
  last = now;
  if (!analysis) return null;
  velocity = analysis.velocity;
  const d = decideFin(analysis, doc, hud, speed, velocity, heading, imageState, edition);
  if (performance.now() - now > 200) { overruns++; imageState = null; velocity = {x: 0, y: 0}; last = performance.now(); return {discard: true, overruns}; }
  overruns = 0;
  if (d.mapStatus !== 'lost') heading = d;
  return d;
}
return {step, reset, hudSpeed, physicsFor, _decide: decideFin, rules: ${JSON.stringify(on)}, base: '${BASE}', source: '${SOURCE_SHA256}'};
})();`;

const result = await minify(wrapper, {
  compress: {global_defs: {runStrategy: BASE}, passes: 3, dead_code: true, unused: true, keep_fnames: true, keep_fargs: true, toplevel: false, side_effects: true},
  mangle: false, format: {beautify: true, indent_level: 1, comments: false, max_line_len: false}, toplevel: false
});
const header = `// Claude Fin controller — generated by derive.mjs from src/ocr-claude.html (sha256 ${SOURCE_SHA256}).
// Do not edit by hand; change derive.mjs and re-run it. Base rule set: ${BASE}. One decision path for every
// edition and view size. Rules on: ${on.join(', ')}.
`;
await writeFile(here('controller.js'), header + result.code.replace(/^const ClaudeFin/, 'var ClaudeFin') + '\n');
await writeFile(here('rules.json'), JSON.stringify({base: BASE, source: SOURCE_SHA256, on, off: Object.keys(flags).filter(k => !flags[k]).sort()}, null, 1) + '\n');
console.log('rules on:', on.join(' '));
console.log('controller.js bytes:', (header + result.code).length);
