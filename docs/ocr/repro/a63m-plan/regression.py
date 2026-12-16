"""Exercise the actual injected guard against a synthetic head-on hazard."""
from run import load,D,json,os
from playwright.sync_api import sync_playwright
s=load()
guard=s[s.index('function guard('):]
guard=guard[:guard.index('\n}')+2]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ['CHROME'],args=['--disable-gpu','--no-sandbox'])
 p=b.new_page()
 result=p.evaluate("""()=>{let tracks=[],stamp=0;"""+guard+"""
 const run=(arm,x,age)=>{
   tracks=[];stamp=0;window.variant=arm;
   const obs={npc:true,x,y:0,vx:0,vy:0,r:60,visualR:60,geometryAccepted:true};
   const test=(objects,t)=>guard({x:1,y:0},{objects},35,185,{x:0,y:0},{x:1,y:0},t,'v2.13');
   let first=test([obs],1000);
   const d=age?test([],1000+age):first;
   if(!Number.isFinite(d.x+d.y)||Math.abs(Math.hypot(d.x,d.y)-1)>1e-6)throw Error('direction');
   return [d.x,d.y,tracks.length];
 };
 let a=[];
 for(const arm of ['memory','margin'])for(let j=0;j<12;j++){
   let x=arm==='memory'?130:239+j*1.5,age=arm==='memory'?400+40*j:0;
   const base=run('base',x,age),candidate=run(arm,x,age);
   if(arm==='memory'&&candidate[2]!==Number(age<=750))throw Error('expiry');
   if(JSON.stringify(candidate)!==JSON.stringify(run(arm,x,age)))throw Error('unstable');
   a.push({arm,x,age,base,candidate})
 }
 return a}""")
 (D/'regression.json').write_text(json.dumps(result))
 print([sum(r['candidate']!=r['base'] for r in result if r['arm']==a) for a in ['memory','margin']])
 b.close()
