'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'ocr-grow68.html'),'utf8');
const source=fs.readFileSync(path.join(__dirname,'self-outline.js'),'utf8');
assert(html.includes(source));
const detect=Function(source+'\nreturn selfOutline68;')();
function screen(bodyOutside=false, whiteRim=true) {
  const width=384,height=467,data=new Uint8ClampedArray(width*height*4);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
    const dx=x-width/2, dy=y-height/2, d=Math.hypot(dx,dy);
    let rgb=[25,42,48,255];
    if (bodyOutside && Math.hypot(dx-96,dy)<19) rgb=[105,185,140,255];
    if (d<=80) rgb=d>77 && whiteRim ? [235,237,241,255] : [125,133,151,255];
    data.set(rgb,4*(y*width+x));
  }
  return {width,height,data};
}
const part={r:54,bw:103,bh:41};
const body={x:62,y:0,r:54,npc:true,geometryAccepted:0,localReliable:false};
const clean=screen();
assert.equal(detect(clean,80,part,body),true);
assert.equal(detect(screen(true),80,part,body),false);
assert.equal(detect(screen(false,false),80,part,body),false);
for(const attr of [{isRed:true},{clipped:true},{localReliable:true},{geometryAccepted:1},
                  {foodPair67:true},{npc:false},{x:0},{x:100}]) {
  assert.equal(detect(clean,80,part,{...body,...attr}),false);
}
assert.equal(detect(clean,80,{...part,bw:60,bh:55},body),false);

const inherited=fs.readFileSync(path.join(__dirname,'../grow67/test.cjs'),'utf8')
  .replaceAll('ocr-grow67.html','ocr-grow68.html')
  .replace("'food-pair.js'","'../grow67/food-pair.js'");
vm.runInNewContext(inherited,{require,__dirname,console});
console.log('Passed the player-rim, exposed-body, color, geometry and protected-object controls.');
