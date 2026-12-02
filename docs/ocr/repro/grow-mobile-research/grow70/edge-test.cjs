// Test the actual plan wrapper at two CSS widths, with independent negative controls.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'ocr-grow70.html'),'utf8');
const core=html.slice(html.indexOf('function isPlayerComponent('),html.indexOf('let totals46='));
const run=Function('width','enabled','variant','analog','edition',
  'const performance={now:()=>1100};'+core+`
const x=-width/2+27;
const body={npc:true,x:x-10,y:14,r:35,visualR:35,originalRadius:35,edge69:true,
  clipped:true,labelSeen:true,localReliable:false,fill69:[95,125,88],isRed:false,vx:0,vy:0,dangerRadius:85};
if(variant==='red')body.isRed=true;
const objects=variant==='double'?[body,{...body,x:body.x-7}]:[body];
const anchor={x,y:14,r:35,visualR:35,upper:40,fill:[95,125,88],seen:900,at:1000};
const heading={x:-1,y:0,pursuit69:{anchor,biteAt:-Infinity}};
const map={width:100,height:69,player:{x:50,y:35},viewWidth:width,viewHeight:width===384?467:618,
  pixelRatio:width===384?1:503/402,growMarkers:[],threats:[],mobilePursuit70:enabled};
return planGrow47(objects,85,map,260,{x:0,y:0},heading,edition,1100,false,analog).review69||{};
`);
for(const ed of ['v2.13','v2.22']){
 for(const width of [384,402]){
    assert(run(width,true,'clear',true,ed).edgeMatched);
    assert(!run(width,true,'red',true,ed).edgeMatched);
    assert(!run(width,true,'double',true,ed).edgeMatched);
 }
 assert(!run(402,false,'clear',true,ed).edgeMatched);
 assert(!run(402,true,'clear',false,ed).edgeMatched);
}
console.log('Side tracking verified at both widths and editions. Red, ambiguous, desktop and non-joystick controls passed.');
