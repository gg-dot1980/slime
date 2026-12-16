let state63=0;
window.lab={
 begin(seed){
  Math.random=()=>{let a=state63=(state63+0x6D2B79F5)>>>0;a=Math.imul(a^a>>>15,a|1);a^=a+Math.imul(a^a>>>7,a|61);return ((a^a>>>14)>>>0)/4294967296};
  state63=seed;startGame();
 },
 active:()=>running,
 advance(h){
  if(running)update(1/60);
  let ax=0,ay=0,ar=0,bx=0,by=0;
  for(let s of slimes){ax+=s.x;ay+=s.y;ar+=s.r}
  for(let s of foods){bx+=s.x;by+=s.y}
  for(let v of [elapsed,player.x,player.y,player.r,player.vx,player.vy,slimes.length,foods.length,ax,ay,ar,bx,by,+running])h=Math.imul(h^(v*1e6|0),16777619);
  return Math.imul(h^state63,16777619);
 },
 render:()=>draw(),
 visible:()=>slimes.map(o=>[o.x-player.x,o.y-player.y,o.r,player.r]).filter(([x,y])=>Math.abs(x)<vw/2&&Math.abs(y)<vh/2),
 score:()=>({size:+player.r.toFixed(3),elapsed:+elapsed.toFixed(6),eaten,end:running?'cutoff':ui.title.textContent})
};
