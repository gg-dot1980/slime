// For deterministic diagnostics, reproduce pointer handler calls on a virtual clock.
// No browser gesture recognition or hardware delay is inferred from these events.
let stickActive=false;
const joy=q('joy'),boost=q('boost');
joy.setPointerCapture=()=>{}; // synthetic pointer IDs are not real captured devices
function steer(str){
 const active=str.includes('0'),angleX=Number(str.includes('1'))-Number(str.includes('2')),angleY=Number(str.includes('3'))-Number(str.includes('4'));
 const norm=Math.hypot(angleX,angleY)||1;
 const send=(el,name,id,x=0,y=0)=>{
  const b=el.getBoundingClientRect();
  el.dispatchEvent(new w.PointerEvent(name,{pointerId:id,pointerType:'touch',bubbles:true,cancelable:true,clientX:b.left+b.width*(.5+.36*x),clientY:b.top+b.height*(.5+.36*y)}));
 };
 if(active){
  send(joy,stickActive?'pointermove':'pointerdown',1,angleX/norm,angleY/norm);
  if(!stickActive)send(boost,'pointerdown',2);
 }else if(stickActive){send(joy,'pointerup',1);send(boost,'pointerup',2)}
 stickActive=active;held.clear();if(active)held.add('touch');
}
