const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'ocr-grow67.html'),'utf8');
const source=fs.readFileSync(path.join(__dirname,'food-pair.js'),'utf8');
assert(html.includes(source));
const detect=Function(source+'\nreturn foodPair67;')();
function fixture(circles, color=[158,102,210]) {
  const width=120,height=100,data=new Uint8ClampedArray(width*height*4);
  let sx=0,sy=0,area=0,x0=width,y0=height,x1=0,y1=0;
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    if(!circles.some(([cx,cy,r])=>Math.hypot(x+.5-cx,y+.5-cy)<=r))continue;
    data.set(color,4*(y*width+x));area++;sx+=x+.5;sy+=y+.5;
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
  }
  return [{width,height,data},{x:sx/area,y:sy/area,area,r:(Math.max(x1-x0,y1-y0)+3)/2}];
}
const [image,part]=fixture([[45,40,12],[67,40,9]]);
assert.equal(detect(image,part).length,2);
assert.equal(detect(image,{...part,clipped:true}),null);
for(const [bodies,fill] of [
  [[[45,40,12],[76,40,9]]], [[[45,40,12],[59,40,9]]],
  [[[50,40,22]]], [[[45,40,12],[67,40,9]],[120,120,130]]
]) assert.equal(detect(...fixture(bodies,fill)),null);
const inherited=fs.readFileSync(path.join(__dirname,'../grow66/test.cjs'),'utf8')
  .replaceAll('ocr-grow66.html','ocr-grow67.html').replace("'occlusion.js'","'../grow66/occlusion.js'");
vm.runInNewContext(inherited,{require,__dirname,console});
console.log('Passed food-pair geometry, palette, clipping and inherited mobile planner checks.');
