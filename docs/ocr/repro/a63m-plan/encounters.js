// Offline observer. No data is returned to the planner.
const ident63=new WeakMap(),seen63=new Map(),bites63=[],tail63=[];
let next63=0,last63='',danger63=null,prior63=null;
const turns63=Array.from({length:5},()=>({turns:0,brakes:0,guard:0,unmatched:0,duplicates:0,observations:0,near:0,ticks:0}));
function id63(s){
 if(!ident63.has(s))ident63.set(s,++next63);
 return ident63.get(s);
}
function meal63(s,net){
 const id=id63(s),a=seen63.get(id);
 if(a)a.ate=elapsed;
 bites63.push({id,t:elapsed,net,after:player.r,first:a?.first??null});
}
function cause63(s){danger63={id:id63(s),t:elapsed,r:s.r,player:player.r}}
function record63(i,objects,d,move){
 const t=i/10,b=Math.floor(t/30),bin=turns63[b];
 if(!bin)return;
 bin.ticks++;if(d?.shield)bin.guard++;
 if(last63!==move)bin.turns++;
 if(last63&&!move)bin.brakes++;last63=move;
 if(i%3 && !(i>=1200&&i%50===0))return;
 const all=objects.filter(o=>o.npc&&!o.mapOnly),used=new Set();
 let meals=0,chosen=0,near=0;
 const truth=slimes.map(s=>({s,x:s.x-player.x,y:s.y-player.y,dist:Math.hypot(s.x-player.x,s.y-player.y)})).sort((a,b)=>a.dist-b.dist);
 for(const {s,x,y,dist} of truth){
  const id=id63(s),good=player.r>=s.r*1.08,bad=s.r>=1.08*player.r;
  const primary=good&&s.r>=.3*player.r;
  if(dist>400)continue;
  let a=seen63.get(id);
  if(!a){
   a={id,first:t,enter:null,allFood:false,primary:null,visible:false,full:false,hit:false,safe:false,selected:false,closest:null,ate:null,threat:false,dangerHit:false,falseSafe:false};
   seen63.set(id,a)
  }
  if(good)a.allFood=true;
  if(primary){
   meals++;
   a.primary??=t;
   if(dist<=300)a.enter??=t;
   a.closest=Math.min(a.closest??Infinity,dist);
  }
  if(bad){a.threat=true;if(dist<.72*(player.r+s.r)+35){near++;bin.near++}}
  const visible=Math.abs(x)<=vw/2+s.r&&Math.abs(y)<=vh/2+s.r;
  if(!visible)continue;
  const full=Math.abs(x)+s.r<=vw/2&&Math.abs(y)+s.r<=vh/2;
  const matches=all.filter(o=>!used.has(o)&&Math.hypot(o.x-x,o.y-y)<Math.max(18,s.r*.55));
  matches.sort((u,v)=>Math.hypot(u.x-x,u.y-y)-Math.hypot(v.x-x,v.y-y));
  const obj=matches[0];
  if(obj)used.add(obj);
  bin.observations++;bin.duplicates+=Math.max(0,matches.length-1);
  if(!obj)bin.unmatched++;
  const accepted=obj&&!obj.isRed&&!obj.mapRed&&obj.r*1.08<=player.r;
  if(primary){
   a.visible=true;if(full)a.full=true;
   if(obj)a.hit=true;if(accepted)a.safe=true;
   const target=d?.target;
   if(obj&&target?.npc&&!target.mapOnly&&Math.hypot(target.x-obj.x,target.y-obj.y)<Math.max(12,s.r*.35)){
    if(a.selected===false)a.selected=t;
    chosen=id;
   }
  }
  if(bad&&obj){a.dangerHit=true;if(accepted)a.falseSafe=true}
 }
 if(i>=1200&&i%50===0)tail63.push({t,size:player.r,meals,near,chosen,move,reason:d?.reason||'unknown',guard:!!d?.shield});
 prior63=chosen;
}
window.observe63=record63;
window.report63=()=>({objects:Array.from(seen63.values()),bites:bites63,tail:tail63,bins:turns63,death:danger63});
