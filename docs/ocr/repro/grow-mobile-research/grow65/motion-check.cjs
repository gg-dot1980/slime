'use strict';
const fs=require('node:fs'),path=require('node:path');
const track=Function(fs.readFileSync(path.join(__dirname,'search.js'),'utf8')+'\nreturn mapTracks65')();
const rows=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(JSON.parse);
const at=r=>r.map?.observedAt ?? r.recordAt;
const valid=r=>r.hud>=60 && !r.map?.stale && Array.isArray(r.map?.growMarkers) && r.map?.player;
const whites=r=>r.map.growMarkers.filter(m=>m.red===false);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function neighbor(d,dots){
  const sorted=dots.map(p=>({p,d:distance(p,d)})).sort((a,b)=>a.d-b.d);
  if(!sorted.length || sorted[0].d>1.7 || (sorted[1] && sorted[1].d-sorted[0].d<.6)) return null;
  return sorted[0].p;
}
function observed(i,d){
  let old=d;
  for(let j=i+1;j<rows.length;j++){
    if(!valid(rows[j]) || at(rows[j])-at(rows[j-1])>180 || at(rows[j])<=at(rows[j-1])) break;
    const next=neighbor(old,whites(rows[j]));
    const back=next && neighbor(next,whites(rows[j-1]));
    if(!back || distance(old,back)>.01 || Math.max(old.area,next.area)>2.4*Math.min(old.area,next.area)+1) break;
    const dt=(at(rows[j])-at(rows[i]))/1000;
    if(dt>=.5) return {next,dt};
    old=next;
  }
}
let memory, lastProbe=-Infinity, tracked=0, wins=0, ties=0;
const stationary=[],moving=[];
for(let i=0;i<rows.length;i++){
  const r=rows[i];
  if(!valid(r)){ memory=null;continue; }
  const current=track(r.map,at(r),memory);memory=current.memory;
  if(at(r)-lastProbe<700)continue;
  lastProbe=at(r);
  for(const d of current.dots.filter(d=>Number.isFinite(d.vx))){
    tracked++;
    const future=observed(i,d);if(!future)continue;
    const {next,dt}=future;
    const dx=(next.x-d.x)*10400/r.map.width,dy=(next.y-d.y)*7200/r.map.height;
    const e0=Math.hypot(dx,dy),e1=Math.hypot(dx-d.vx*dt,dy-d.vy*dt);
    stationary.push(e0);moving.push(e1);wins+=Number(e1<e0-1e-6);ties+=Number(Math.abs(e1-e0)<=1e-6);
  }
}
function median(v){
  if(!v.length)return null;
  const a=v.slice().sort((x,y)=>x-y);
  return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
}
console.log(JSON.stringify({tracked,followed:moving.length,sameVisibleCenter:stationary.filter(v=>v<1e-6).length,improved:wins,tied:ties,
 stationaryMedianError:median(stationary),movingMedianError:median(moving),
 medianPairedReduction:median(stationary.map((v,i)=>v-moving[i]))}));
