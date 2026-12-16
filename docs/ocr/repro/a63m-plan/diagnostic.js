// Offline lab only. Keep the game and the controller in separate windows.
async ({version,seed,seconds,at,arm,tape,lags})=>{
 const pending=[];let time=100000;
 Object.defineProperty(performance,'now',{value:()=>time});
 let f=document.querySelector('iframe'),doc=f.contentDocument,w=f.contentWindow;
 const c=doc.querySelector('canvas'),q=k=>doc.getElementById(k);
 const dims=[c.width,c.height],held=new Set;
 ClaudeFin.reset(version);
 w.lab.begin(seed);
 let samples=[],trace=[],moves=[],measure=[],last='',stats={turns:0,shield:0,miss:0,edible:0,detected:0,falseSafe:0,danger:0,near:0},digest=0;
 function steer(str){
  let keys=[' ','ArrowRight','ArrowLeft','ArrowDown','ArrowUp'];
  keys.forEach((k,j)=>{let b=str.includes(String(j));if(b!==held.has(k)){w.dispatchEvent(new w.KeyboardEvent(b?'keydown':'keyup',{key:k,bubbles:true}));if(b)held.add(k);else held.delete(k)}});
 }
 for(let i=0;i<seconds*10&&w.lab.active();i++){
  time=100000+i*100;
  window.variant=i>=at*10?arm:'base';
  let r=+q('size').textContent, str;
  if(tape)str=tape[i];else{
   const d=ClaudeFin.step({canvas:c,hud:r,mixText:q('mix').textContent,doc,now:time,moving:held.size>0});
   if(!d||d.discard||d.mapStatus==='lost'){stats.miss++;str=''}
   else{
    str=(d.x||d.y?'0':'')+(Math.abs(d.x)>.25?(d.x>0?'1':'2'):'')+(Math.abs(d.y)>.25?(d.y>0?'3':'4'):'');
    if(d.shield)stats.shield++;
   }
   if(i%3===0){
    const objs=(window.seenObjects||[]).filter(o=>o.npc),used=new Set;
    for(let [x,y,z,R] of w.lab.visible()){
     let good=z>=.3*R&&z*1.08<=R,bad=z>=R*1.08;
     if(!good&&!bad)continue;
     let dist=Math.max(18,z*.55),match=null;
     for(let o of objs){if(used.has(o))continue;let e=Math.hypot(x-o.x,y-o.y);if(e<dist){match=o;dist=e}}
     if(match)used.add(match);
     if(good){stats.edible++;if(match)stats.detected++}
     if(bad){stats.danger++;if(match&&!match.isRed&&match.r*1.08<=r)stats.falseSafe++}
    }
    measure.push([i,r,stats.edible,stats.detected]);
   }
  }
  if(str!==last)stats.turns++;last=str;moves.push(str);
  if(lags?.length && (arm==='A'||arm==='B')){
   pending.push([6*i+Math.round(lags[i%lags.length]*.06),str]);
  }else steer(str);
  for(let j=0;j<6;j++){
   while(pending.length&&pending[0][0]<=6*i+j)steer(pending.shift()[1]);
   digest=w.lab.advance(digest);
  }
  w.lab.render();trace.push(digest);
  if(i%300===299)samples.push(+q('size').textContent);
 }
 steer('');
 return {dims,samples,stats,...w.lab.score(),trace,moves,measure};
}
