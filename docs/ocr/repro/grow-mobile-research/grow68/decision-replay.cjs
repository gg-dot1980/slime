// For marked natural frames, compare both policies on the same captured inputs.
// Count heading changes only when the candidate also reproduces the live decision.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

function planner(filename) {
  const html = fs.readFileSync(path.join(__dirname,filename),'utf8');
  const code = html.slice(html.indexOf('function isPlayerComponent('),html.indexOf('let totals46='));
  return Function('performance',code+'\nreturn planGrow47;')(undefined);
}

const previous = planner('../grow67/ocr-grow67.html');
const current = planner('ocr-grow68.html');
const folder = process.argv[2];
const editions = {};
const rounds = [];
const sameHeading = (a,b) => Math.hypot(a.x-b.x,a.y-b.y) < 1e-7;
const sameTarget = (a,b) => {
  if (!a || !b) return !a && !b;
  return !!a.npc===!!b.npc && !!a.mapOnly===!!b.mapOnly &&
    Math.hypot(a.x-b.x,a.y-b.y) < 1e-6 && Math.abs((a.r??0)-(b.r??0)) < 1e-6;
};

for (const file of fs.readdirSync(folder).filter(f=>/^\d+-v2\.(13|22)\.json$/.test(f)).sort()) {
  const edition = file.slice(file.indexOf('-')+1,-5);
  const trace = JSON.parse(fs.readFileSync(path.join(folder,file),'utf8'));
  const stats = {markedFrames:0,reproduced:0,loweredEligible:0,changedHeading:0,
    changedTarget:0,parentTargetWasMarked:0,changedEscapeMode:0};
  for (const s of trace.samples.filter(s=>s.outlines?.length)) {
    stats.markedFrames++;
    const i = s.frameInput;
    const args = [i.hud,i.map,i.speed,i.velocity,i.heading,edition,s.observedAt,!!s.npcToast,true];
    const a = current(i.objects,...args);
    const live = s.frameOutput;
    // Serialized headings can omit the scout memory. Exclude divergent frames.
    if (!sameHeading(a,s.direction) || !sameTarget(a.target,live.target) ||
        a.reason!==live.reason || a.eligibleNpc!==live.eligibleNpc || a.escaping!==live.escaping ||
        a.recovering!==live.recovering || Math.abs(a.clearance-live.clearance)>1e-6) continue;
    stats.reproduced++;
    const b = previous(i.objects,...args);
    stats.loweredEligible += Number(a.eligibleNpc < b.eligibleNpc);
    stats.changedHeading += Number(!sameHeading(a,b));
    stats.changedTarget += Number(!sameTarget(a.target,b.target));
    stats.changedEscapeMode += Number(a.escaping!==b.escaping);
    stats.parentTargetWasMarked += Number(!!b.target?.npc && s.outlines.some(o=>
      Math.hypot(o.x-b.target.x,o.y-b.target.y)<1e-6 && Math.abs(o.r-b.target.r)<1e-6));
  }
  rounds.push({slot:Number.parseInt(file),edition,...stats});
  const total = editions[edition] ??= {};
  for (const [key,value] of Object.entries(stats)) total[key]=(total[key]??0)+value;
}
console.log(JSON.stringify({rounds,editions},null,2));
