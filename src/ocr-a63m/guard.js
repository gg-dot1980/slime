// A63M: keep recently seen threats through brief occlusion, then
// compare inertial trajectories before committing to a keyboard turn.
let tracks=[], stamp=0;
function guard(plan,scene,r,speed,v,old,now,version){
 if(version==='v2.22' && r>=186)return plan;
 const dt=Math.min(.22,(now-stamp)/1000);stamp=now;
 const cap=version==='v2.22'?200:Infinity;
 const bodies=scene.objects.filter(o=>o.npc&&!o.clipped);
 const next=[];
 for(const a of tracks){
   a.x+=(a.vx-v.x)*dt;a.y+=(a.vy-v.y)*dt;
   if(now-a.seen>490 || a.r<1.04*r)continue;
   if(!bodies.some(b=>Math.hypot(a.x-b.x,a.y-b.y)<Math.max(42,a.r*.45)))next.push(a);
 }
 for(const o of bodies){
   const upper=Math.min(cap,Math.max(o.r*(o.geometryAccepted?1.035:1.11),o.visualR*(o.geometryAccepted?.92:1.22),o.isRed?1.13*r:0));
   if(upper<1.055*r || Math.hypot(o.x,o.y)>speed*1.6+r+upper)continue;
   next.push({...o,r:upper,seen:now});
 }
 tracks=next;
 if(!tracks.length)return plan;
 function risk(d){
   let worst=0;
   for(const a of next){
     const contact=.72*(a.r+r), margin=23+.055*speed;
     for(let k=1;k<=10;k++){
       const t=k*.09, lag=(1-Math.exp(-4.2*t))/4.2;
       const x=a.x+a.vx*t-lag*v.x-speed*(t-lag)*d.x;
       const y=a.y+a.vy*t-lag*v.y-speed*(t-lag)*d.y;
       worst=Math.max(worst,(contact+margin+t*27-Math.hypot(x,y))*(1.25-t*.74));
     }
   }
   return worst;
 }
 let best=plan, cost=risk(plan);
 if(cost<=0)return plan;
 for(let i=0;i<8;i++){
   const x=Math.cos(i*Math.PI/4),y=Math.sin(i*Math.PI/4);
   const score=risk({x,y})+15*(1-x*plan.x-y*plan.y)+3*(1-x*old.x-y*old.y);
   if(score<cost){cost=score;best={...plan,x,y,name:['東','東南','南','西南','西','西北','北','東北'][i],escaping:true,shield:true};}
 }
 return best;
}
