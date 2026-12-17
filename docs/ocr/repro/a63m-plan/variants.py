"""Two independent changes for fresh, held-aside diagnostic blocks."""
from run import D,load,json,sha,os,Path
def candidate():
 s=load().replace("version==='v2.22' && r>=186","FIN_PHYS.cap200 && r>=186").replace("version==='v2.22'?200:Infinity","FIN_PHYS.cap200?200:Infinity")
 s=s.replace('function guard(plan,',"""function adjust63(value,arm,when,override){
  if(window.variant!==arm||!when)return value;
  if(value!==override)window.changes63=(window.changes63||0)+1;
  return override;
 }
 function guard(plan,""")
 start=s.index('function planHunt46(')
 a,b=s[:start],s[start:]
 def sub(x,y):
  nonlocal b
  assert b.count(x)==1,x
  b=b.replace(x,y)
 sub('g.utility *= .15','g.utility *= adjust63(.15,"yield",g.npc && !g.mapOnly && !g.clipped && !g.clipWhite70 && g.localReliable && g.r>=.45*r,.75)')
 sub('Math.max(114, 1.12 * r, areaRadius) + 25','Math.max(114, 1.12 * r, adjust63(areaRadius,"large",areaRadius>=96,Math.max(areaRadius,.7*FIN_PHYS.spawnMax(r)))) + 25')
 return a+b
if __name__=='__main__':
 from playwright.sync_api import sync_playwright
 code=candidate().replace(' _decide: decideFin,',' probe:G46.planGrow46, _decide: decideFin,')
 with sync_playwright() as pw:
  b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--no-sandbox','--disable-gpu'])
  p=b.new_page();p.add_script_tag(content=code)
  rows=p.evaluate("""()=>{
    const rows=[];
    for(const arm of ['yield','large'])for(let i=0;i<12;i++){
     const type=['target','counter','irrelevant'][Math.floor(i/4)],j=i%4;
     const run=(variant,edition)=>{
      ClaudeFin.reset(edition);window.variant=variant;window.changes63=0;
      const npc=(x,y,r,conf)=>({x,y,r,visualR:r,npc:true,localReliable:true,labelSeen:true,confidence:conf,geometryAccepted:1,vx:0,vy:0,clipped:false});
      const map={player:{x:52,y:36},width:104,height:72,pixelRatio:1,growMarkers:[],threats:[],claudeWhites:[]};
      let objects=[];
      if(arm==='yield'){
       objects=[npc(460+j*20,0,47,.4),npc(0,435-j*15,70,type==='target'?.97:.6)];
       if(type==='counter')objects[1].isRed=true;
      }else{
       if(type!=='irrelevant')map.threats=[{x:55+j*.35,y:36,area:type==='target'?28:4,red:true}];
       objects=[npc(225,-165,48,.9)];
      }
      if(type==='irrelevant')objects=[];
      const d=ClaudeFin.probe(objects,100,map,245,{x:0,y:0},{x:1,y:0},edition,10000,false);
      if(!Number.isFinite(d.x+d.y))throw Error('nonfinite');
      return {direction:[d.x,d.y],trigger:changes63,target:d.target?.npc||false,escape:d.escaping||false};
     };
     const base=run('base','v2.20'),test=run(arm,'v2.20');
     if(JSON.stringify(test)!==JSON.stringify(run(arm,'v2.21')))throw Error('same physical parameters, different label');
     if(type!=='target'&&JSON.stringify(base)!==JSON.stringify(test))throw Error('regression');
     rows.push({arm,i,type,base,test});
    }
    return rows
  }""")
  print([(r['arm'],r['i'],r['test']['trigger'],r['base']['direction']!=r['test']['direction']) for r in rows if r['type']=='target'])
  (D/'candidate-tests.json').write_text(json.dumps(rows,indent=1))
  b.close()
