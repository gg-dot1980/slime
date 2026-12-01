'use strict';
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'ocr-grow65.html'),'utf8');
function extract(start,end){
  return Function(html.slice(html.indexOf('function '+start+'('),html.indexOf('function '+end+'('))+'\nreturn '+start+';')();
}
const detect=extract('detectMinimap','hasSlimeLabel'),markers=extract('growMarkers','mobileScoutDots56');
const data=fs.readFileSync(0), stride=16+100*70*4;
if (data.length%stride) throw Error('Incomplete minimap stream');
const image={data:Buffer.alloc(384*467*4)};
for(let pos=0;pos<data.length;pos+=stride){
  const at=data.readDoubleLE(pos),hud=data.readDoubleLE(pos+8);
  for(let y=0;y<70;y++){
    const start=pos+16+y*400;
    data.copy(image.data,((70+y)*384+269)*4,start,start+400);
  }
  const m=detect(image,384,467,1);
  const map=m?{width:m.width,height:m.height,player:m.player,observedAt:at,growMarkers:markers(image,384,467,m)}:null;
  console.log(JSON.stringify({hud,map,recordAt:at}));
}
