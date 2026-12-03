'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const read = file => fs.readFileSync(file, 'utf8');
const parentHTML = read(process.argv[2] || path.join(__dirname, '../../grow-55-public/ocr-grow55.html'));
const candidateHTML = read(path.join(__dirname, 'ocr-grow75.html'));
for (const [, js] of candidateHTML.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(js);
function planner(html) {
  const from = html.indexOf('function planGrow23('), through = html.indexOf('let totals46=', from);
  assert(from >= 0 && through > from);
  return vm.runInNewContext(html.slice(from, through) + '\nplanGrow47');
}
const parent = planner(parentHTML), candidate = planner(candidateHTML);
const crop = (x = 5200, y = 3600, at = 1000) => ({
  width: 144, height: 100, player: {x: x*144/10400, y: y*100/7200},
  observedAt: at, viewWidth: 2250, viewHeight: 1308, growMarkers: []
});
const food = (x, y = 0, radius = 10) => ({x, y, r: radius, npc: false});
const arena = [-225, 700, 770, 830].map(x => food(x));
const normal = {x:1, y:0};
function run(planner, objects = arena, opts = {}) {
  const {r = 195, version = 'v2.22', map = crop(), old = normal, now = 1000} = opts;
  return planner(objects, r, map, 180, {x:0,y:0}, old, version, now, false);
}
function sameDecision(objects, opts) {
  const a = run(parent, objects, opts), b = run(candidate, objects, opts);
  const normalized = d => {
    const {forage75, strategy, ...decision} = d;
    return JSON.stringify(decision);
  };
  assert.equal(normalized(a), normalized(b));
}
const cases = [];
function test(name, check) { check(); cases.push(name); }
test('v2.13 dispatch and planner bytes match the parent', () => {
  function originalPlanner(html) {
    return html.slice(html.indexOf('function planGrow23('), html.indexOf('// Grow46 tracks only'));
  }
  assert.equal(originalPlanner(parentHTML), originalPlanner(candidateHTML));
  for (const r of [25,185,186,195,199,200]) {
    for (const objects of [arena, [], [...arena,{x:350,y:0,r:100,npc:true}]]) {
      assert.equal(JSON.stringify(run(candidate,objects,{version:'v2.13',r})),JSON.stringify(run(parent,objects,{version:'v2.13',r})));
    }
  }
});
test('earlier v2.22 phases match the parent', () => {
  for (const r of [25, 100, 179, 185]) sameDecision(arena, {r});
});
test('looks beyond existing horizon for a visible multi-food direction', () => {
  const before = run(parent), after = run(candidate);
  assert.equal(before.x, -1); assert.equal(after.x, 1);
  assert.equal(after.target.finish43Kind, 'food'); assert.equal(after.target.visibleFood, 3);
  assert.equal(after.target.mapOnly, false); assert.equal(after.target.npc, false);
  assert.equal(after.gain, 0); assert.equal(after.reason, 'forage75-food-route');
});
test('rounded HUD 186 permits a visible route', () => {
  assert.equal(run(candidate, arena, {r:186}).target.finish43Kind, 'food');
});
test('credible interceptable NPC preserves parent selection', () => {
  const objects = [...arena,{x:-260,y:-30,r:100,npc:true,localReliable:true,geometryAccepted:1}];
  assert.equal(run(parent,objects).target.npc, true); sameDecision(objects);
});
test('nearby food sufficient to finish takes precedence', () => {
  const objects = [-230,-237,-248,-285,800,860,899].map(x => food(x));
  sameDecision(objects,{r:199}); sameDecision(arena,{r:200});
});
test('single isolated far food and nearby foods preserve existing decision', () => {
  sameDecision([food(800)]); sameDecision([food(250),food(280)]);
});
test('clipped food, unsupported size and blocked detection are excluded', () => {
  sameDecision([food(-225), food(800), {...food(810),clipped:true}, {...food(840),blocked:true}, food(855,0,21)]);
});
test('minimap white marks cannot supply a food route', () => {
  const map = crop(); map.growMarkers = [{x:88,y:52,area:12,red:false},{x:93,y:55,area:12,red:false}];
  sameDecision([], {map}); sameDecision([food(780)], {map});
});
test('no minimap or unreachable destinations preserve the parent', () => {
  sameDecision(arena,{map:null}); sameDecision([food(800),food(850)],{map:crop(10000,3600)});
});
test('a stalled route is suppressed after lack of progress', () => {
  const foods = [food(745),food(765)];
  let state = run(candidate,foods);
  for (const now of [1750,2300,2600]) state = run(candidate,foods,{map:crop(5200,3600,now),old:state,now});
  assert(!state.target?.finish43Kind); assert(state.forage75.bans.length > 0);
});
console.log(JSON.stringify({device:'desktop',mode:'offline-synthetic',formalStarts:0,passed:cases.length,cases},null,2));
