// Run with Node using only the two public mechanism modules.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path=require('node:path'), vm=require('node:vm');
const dir = __dirname, c=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(dir,'corner.js'),'utf8')+'\n'+fs.readFileSync(path.join(dir,'memory.js'),'utf8'),c);
const retain=c.makeCornerMemory();
function frame(x,y,r=188,color=[90,150,230]){return {threat:{x,y,r,vx:0,vy:0},oColor:color};}
assert.equal(retain([frame(-205,310)],0,0,100).length,0);
assert.equal(retain([],0,15,200).length,0);
assert.equal(retain([frame(-202,280)],0,20,300).length,0);
const carried=retain([],0,40,400);
assert.equal(carried.length,1);
assert.ok(carried[0].x<0&&carried[0].y<280&&carried[0].red);
assert.equal(retain([],0,50,1000).length,0);
const opened=c.makeCornerMemory();
opened([frame(205,270)],0,0,100);opened([frame(215,310)],0,0,200);
assert.equal(opened([],0,0,300).length,0);
const colors=c.makeCornerMemory();
colors([frame(205,310)],0,0,100);colors([frame(205,270,188,[180,150,230])],0,0,200);
assert.equal(colors([],0,0,300).length,0);
assert.equal(c.matchCornerArc({surface:[],signX:1,signY:1,farX:-40,farY:-40},[],140),null);
console.log('ok: single observation, closing repeat, relative camera, expiry, receding hazard, distinct pigment, absent red');
function synthetic(cx,cy,radius) {
  const width=384,height=467,stride=3,columns=Math.ceil(width/stride);
  const data=new Uint8ClampedArray(width*height*4),points=[],edges={loX:width,loY:height,hiX:0,hiY:0};
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=(y*width+x)*4, on=Math.hypot(x+.5-width/2-cx,y+.5-height/2-cy)<=radius;
    const rgb=on?[90,150,230]:[25,42,48]; data.set(rgb,i);data[i+3]=255;
    if(on&&!((x%stride)||(y%stride))){
      points.push((y/stride)*columns+x/stride);
      edges.loX=Math.min(edges.loX,x);edges.loY=Math.min(edges.loY,y);
      edges.hiX=Math.max(edges.hiX,x);edges.hiY=Math.max(edges.hiY,y);
    }
  }
  return c.readCornerArc({width,height,data},points,points.length,columns,stride,edges,150,((Math.floor(points[0]/columns)*stride)*width+points[0]%columns*stride)*4);
}
const arc=synthetic(-217,228,200);
assert.ok(arc&&arc.surface.length>=5);
const dot={red:true,age:0,dx:-243,dy:269,vx:0,vy:0};
const danger=c.matchCornerArc(arc,[dot],150);
assert.ok(danger&&danger.red&&Math.hypot(danger.x+217,danger.y-228)<45);
assert.equal(c.matchCornerArc(arc,[{...dot,dx:243}],150),null);
assert.equal(c.matchCornerArc(arc,[dot,{red:false,age:0,dx:-217,dy:228}],150),null);
assert.equal(synthetic(-80,40,70),null);
console.log('ok: adjacent clipped edges, intact isolated body, same-corner support, opposite red, nearer white');
