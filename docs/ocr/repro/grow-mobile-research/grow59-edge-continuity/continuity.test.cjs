'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {selectEdgeContinuations,matchedRoutes}=require('./continuity.cjs');

const body={named:true,red:false,hue:77,radius:44.5,width:89,height:89,
  density:.75,left:294,right:382,top:369,bottom:457,x:149.5,y:179.5,otherBoundary:false};
const crop={...body,left:313,right:383,top:359,bottom:447,width:71,x:162,y:169,hue:77};
const follow={...crop,left:333,top:353,bottom:441,width:51,x:171,y:165,hue:50};
const seed = (part=body)=>selectEdgeContinuations([],[part],96,1000).tracks;

test('one full observation, two uniquely matched crops, then expire',()=>{
  const start=seed();
  assert.equal(start.length,1);
  const first=selectEdgeContinuations(start,[crop],96,1100);
  assert.equal(first.matches.length,1);
  const second=selectEdgeContinuations(first.tracks,[follow],97,1200);
  assert.equal(second.matches.length,1);
  assert(second.matches[0].upper > body.radius);
  assert.equal(selectEdgeContinuations(second.tracks,[follow],97,1240).matches.length,0);
});

test('no anchoring from a crop, large/elongated body, red marker or overlay',()=>{
  for(const object of [crop,{...body,radius:85},{...body,height:51},
      {...body,red:true},{...body,otherBoundary:true},{...body,bottom:466},{...body,named:false}])
    assert.equal(seed(object).length,0);
});

test('ambiguous, enlarged, overlapping, absent and stale bodies are rejected',()=>{
  const track=seed();
  for(const list of [[crop,{...crop,y:crop.y+1}], [{...crop,height:105}], 
      [crop,{...body,x:crop.x-8,y:crop.y+4,radius:90,red:true}], [{...crop,red:true}],
      [{...crop,hue:190}], [{...crop,bottom:466}], []])
    assert.equal(selectEdgeContinuations(track,list,96,1100).matches.length,0);
  assert.equal(selectEdgeContinuations(track,[crop],96,1251).matches.length,0);
  const gap=selectEdgeContinuations(track,[],96,1100).tracks;
  assert.equal(selectEdgeContinuations(gap,[crop],96,1180).matches.length,0);
});

test('route must also preserve original safety, improve gain and change actual direction',()=>{
  const route={first:1,second:2,x:1,y:0,wallOK:true,clearance:150,
    immediateGap:160,endGap:250,risk:0,wallCost:0,gain:.4,discountedGain:.3};
  const baseline={...route,first:0,mapStatus:'visible',__safe59:[route]};
  const response={x:200,y:20,decision:{__safe59:[{...route,gain:3,discountedGain:1,
    target:{x:200,y:20,sideBound59Applied:true}}]}};
  assert.equal(matchedRoutes(baseline,[response]).length,1);
  assert.equal(matchedRoutes({...baseline,escaping:true},[response]).length,0);
  assert.equal(matchedRoutes({...baseline,clearance:151},[response]).length,0);
  assert.equal(matchedRoutes({...baseline,first:1},[response]).length,0);
  assert.equal(matchedRoutes(baseline,[response,{...response,decision:{__safe59:[]}}]).length,0);
});
