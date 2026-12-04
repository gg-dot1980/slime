// Live batch runner for the static ocr-claude page (Playwright + Chrome).
// Reads only the visible controller/game DOM text (HUD + result screen). No images saved.
// Usage: [STRATEGY=grow-6|claude-1|claude-2] node scripts/ocr-claude-batch.mjs <url> <out.jsonl> <versions,comma> <gamesPerVersion> [label]
import {appendFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
// Resolve Playwright from the project, or from PLAYWRIGHT_DIR (a directory containing node_modules/playwright).
const req=createRequire(process.env.PLAYWRIGHT_DIR?process.env.PLAYWRIGHT_DIR+'/':import.meta.url);
const {chromium}=req('playwright');
const [url,out,versionList,perVersion,label='run']=process.argv.slice(2);
const versions=versionList.split(','),n=Number(perVersion);
// STRATEGIES=a,b interleaves strategies game by game (paired comparison); order is fixed before start.
const strategies=(process.env.STRATEGIES||process.env.STRATEGY||'').split(',').filter(Boolean);
const order=[];for(let i=0;i<n;i++)for(const v of versions)for(const st of (strategies.length?strategies:[null]))order.push([v,st]);
const browser=await chromium.launch({channel:'chrome',headless:true});
// OCR_GEOMETRY=qhd: window 2560×1440 and the game canvas set to 2250 CSS px wide (2250×1308), the Grow QHD desktop
// geometry. Default: window 2000×1163 with the page's own 1050×610 canvas.
// OCR_GEOMETRY=mobile: the Grow mobile joystick cohort (d283cb8): portrait window 402×753, touch, DPR 1, native
// 384×467 canvas. The controller's key output is captured by scripts/ocr-claude-touch-bridge.js inside the game frame
// and replayed as trusted CDP touches: one contact on the visible joystick, a second on the boost button.
// OCR_GEOMETRY=iphone (added 2026-11-30 with the user's approval): same touch bridge as mobile, but the game iframe is set to
// 402×618 CSS px, the game view of the players' iPhone recordings (iOS Safari, /record). Window 420×900 so the iframe fits; DPR 1.
const IPHONE=process.env.OCR_GEOMETRY==='iphone';
const MOBILE=process.env.OCR_GEOMETRY==='mobile'||IPHONE;
const QHD=process.env.OCR_GEOMETRY==='qhd',VIEWPORT=QHD?{width:2560,height:1440}:IPHONE?{width:420,height:900}:MOBILE?{width:402,height:753}:{width:2000,height:1163};
const applyGeometry=async page=>{if(IPHONE){await page.evaluate(()=>{const g=document.getElementById('game');Object.assign(g.style,{width:'402px',height:'618px',maxWidth:'none',aspectRatio:'auto'});});await page.waitForTimeout(700);
  const f=await (await page.$('#game')).contentFrame();return f.evaluate(()=>{const c=document.querySelector('canvas').getBoundingClientRect();return [Math.round(c.width),Math.round(c.height)];});}
 if(!QHD)return null;await page.evaluate(()=>{const g=document.getElementById('game');document.documentElement.style.setProperty('--view-scale',2250/g.parentElement.clientWidth);});await page.waitForTimeout(700);
 const f=await (await page.$('#game')).contentFrame();return f.evaluate(()=>{const c=document.querySelector('canvas').getBoundingClientRect();return [Math.round(c.width),Math.round(c.height)];});};
const ctx=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,hasTouch:MOBILE});
const {fileURLToPath}=await import('node:url');
// DET=1 (local testing, 2026-12-02): one shared virtual clock for the controller page and the game frame
// (scripts/replay/vclock.js); the runner advances game time itself, so a run depends only on seed + strategy.
// The touch bridge is skipped: the controller's key events reach the game directly (same 8 directions + boost).
const DET=!!process.env.DET;
if(DET)await ctx.addInitScript({path:fileURLToPath(new URL('./replay/vclock.js',import.meta.url))});
// NOBRIDGE=1 (2026-12-03): real-time run on a phone-sized view without the CDP touch bridge, as when the controller page
// runs in the phone's own browser: key events (and claude-98's joystick pointer events) go straight to the game.
const NOBRIDGE=!!process.env.NOBRIDGE;
if(MOBILE&&!DET&&!NOBRIDGE)await ctx.addInitScript({path:fileURLToPath(new URL('./ocr-claude-touch-bridge.js',import.meta.url))});
const TOUCH_GEOMETRY=([x,y])=>{const frame=document.querySelector('#game'),win=frame?.contentWindow,doc=frame?.contentDocument;
 if(!doc||!win.__growTouchBridge)throw Error('Touch bridge missing from #game');const r=frame.getBoundingClientRect(),left=r.left+frame.clientLeft,top=r.top+frame.clientTop;
 const point=(id,dx,dy)=>{const el=doc.getElementById(id),b=el.getBoundingClientRect(),dist=Math.hypot(dx,dy)||1,rad=Math.min(b.width,b.height)*.36,px=b.left+b.width/2+dx/dist*rad,py=b.top+b.height/2+dy/dist*rad;
  return {x:left+px,y:top+py,hit:b.width>0&&document.elementFromPoint(left+px,top+py)===frame&&el.contains(doc.elementFromPoint(px,py))};};
 return {joy:point('joy',x,y),boost:point('boost',0,0)};};
// Port of grow-mobile-joystick/touch.py TouchAdapter (apply the latest completed chord; touchEnd lists released ids).
const touchAdapter=async page=>{const cdp=await ctx.newCDPSession(page);await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
 let contacts={},sends={touchStart:0,touchMove:0,touchEnd:0,touchCancel:0},misses=0,stopped=false;
 const send=(type,points)=>{sends[type]++;return cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});};
 const end=async(cancel=false)=>{if(Object.keys(contacts).length){await send(cancel?'touchCancel':'touchEnd',[]);contacts={};}};
 const apply=async st=>{if(!(st.x||st.y||st.boost))return end();const m=await page.evaluate(TOUCH_GEOMETRY,[st.x,st.y]),desired={};
  for(const [name,id,want] of [['joy',1,st.x||st.y],['boost',2,st.boost]]){if(!want)continue;if(!m[name].hit){misses++;continue;}desired[name]={x:m[name].x,y:m[name].y,id};}
  const removed=Object.keys(contacts).filter(k=>!desired[k]);if(removed.length){await send('touchEnd',removed.map(k=>contacts[k]));for(const k of removed)delete contacts[k];}
  const remaining={};for(const k of Object.keys(contacts))remaining[k]=desired[k];if(JSON.stringify(remaining)!==JSON.stringify(contacts)&&Object.keys(remaining).length){await send('touchMove',Object.values(remaining));contacts=remaining;}
  if(Object.keys(desired).sort().join()!==Object.keys(contacts).sort().join()){await send('touchStart',Object.values(desired));contacts=desired;}};
 const loop=(async()=>{while(!stopped){try{const b=await page.evaluate(()=>document.querySelector('#game')?.contentWindow?.__growTouchBridge?.read());
   if(b&&b.changes.length){if(b.changes.slice(0,-1).some(c=>!(c.x||c.y||c.boost)))await end();await apply(b.changes.at(-1));}}catch(e){}
  await new Promise(r=>setTimeout(r,30));}})();
 return {async stop(){stopped=true;await loop;try{await end(true);}catch{}const audit=await page.evaluate(()=>document.querySelector('#game')?.contentWindow?.__growTouchBridge?.snapshot()).catch(()=>null);return {sends,misses,audit};}};};
// Numeric-only decision ring via the controller's existing ocrTestRecord hook (no pixels kept).
if(process.env.PMETRIC)await ctx.addInitScript(()=>{window.__PM=true;});
if(process.env.DECLOG)await ctx.addInitScript(()=>{window.__DL=true;});
await ctx.addInitScript(()=>{const ring=[];window.ocrClaudeRing=ring;window.ocrTestRecord=r=>{const o=r.planOutput||{},npcs=(r.objects||[]).filter(x=>x.npc);const near=npcs.map(x=>({d:Math.round(Math.hypot(x.x,x.y)),r:Math.round(x.r),red:!!x.isRed,clip:!!x.clipped})).sort((a,b)=>a.d-b.d).slice(0,3);ring.push({t:r.hudTime,hud:r.hud,dir:o.name,clr:Math.round(o.clearance),thr:o.threats,esc:!!o.escaping,rsn:o.reason||null,ms:Math.round(r.elapsedCompute),near,tr:o.tracked52?1:0});if(ring.length>15)ring.shift();
 // Perception sampling (OBSERVE only): every 10th decision keep the controller's NPC detections next to the true
 // in-view NPCs (relative to the player). Numbers only. The controller never sees this.
 const dbg=document.getElementById('game')?.contentWindow?.__dbg;
 // Decision agreement (OBSERVE only): score the 8 controller directions with the view-restricted test-bot evaluator on
 // the TRUE state, and record how much the controller's choice loses against the evaluator's best (regret).
 if(typeof dbg==='function'&&o.name){const g=dbg(),p=g.player,R=p.r,c=p.color,S=Math.max(92,260-(R-25)*.65)*(.72+(.2126*c[0]+.7152*c[1]+.0722*c[2])/255*.58)*1.38,names=['東','東南','南','西南','西','西北','北','東北'];
  const inView=q=>q.x+q.r>g.cam.x&&q.x-q.r<g.cam.x+g.vw&&q.y+q.r>g.cam.y&&q.y-q.r<g.cam.y+g.vh;
  const seen=g.slimes.map(q=>inView(q)?q:q.r>R*1.12?{x:q.x,y:q.y,r:R*1.5,vx:0,vy:0}:{x:q.x,y:q.y,r:R*.6,vx:0,vy:0,mw:1}).filter(q=>Math.hypot(q.x-p.x,q.y-p.y)<2600),food=g.foods.filter(f=>Math.abs(f.x-p.x)<700&&Math.abs(f.y-p.y)<700);
  let prey=null;for(const q of seen)if(R>=q.r*1.1){const d=Math.hypot(q.x-p.x,q.y-p.y),v=(Math.sqrt(R*R+.55*q.r*q.r)-R)/(d/S+1);if(!prey||v>prey.v)prey={q,d,v};}
  const ev=names.map((n,i)=>{const dx=Math.cos(i*Math.PI/4),dy=Math.sin(i*Math.PI/4);let sc=0,gap=1e9,pg=0;const ate=new Set(),fed=new Set();
   for(let k=1;k<=15;k++){const t=k*.1,x=p.x+dx*S*t,y=p.y+dy*S*t;if(x<R||y<R||x>g.W-R||y>g.H-R){sc-=40;break;}
    for(const q of seen){const gp=Math.hypot(q.x+q.vx*t-x,q.y+q.vy*t-y)-(R+q.r)*.72;if(q.r>=R*1.06)gap=Math.min(gap,gp);else if(!q.mw&&R>=q.r*1.1&&gp<0&&!ate.has(q)){ate.add(q);const v=(Math.sqrt(R*R+.55*q.r*q.r)-R)*8/(t+.3);sc+=v;pg+=v;}}
    for(const f of food)if(!fed.has(f)&&Math.hypot(f.x-x,f.y-y)<R+f.r*.55){fed.add(f);sc+=.8/(t+.3);}}
   if(gap<40)sc-=400+(40-gap)*5;else if(gap<160)sc-=(160-gap)*.4;if(prey)sc+=(dx*(prey.q.x-p.x)+dy*(prey.q.y-p.y))/prey.d*prey.v*6;return {n,sc,gap,pg};});
  const best=ev.reduce((a,b)=>b.sc>a.sc?b:a),mine=ev.find(e=>e.n===o.name);
  const A=(window.ocrClaudeAgree??={n:0,agree:0,regret:[],cases:[]});A.n++;if(best.n===mine.n)A.agree++;const rg=best.sc-mine.sc;A.regret.push(Math.round(rg));
  if(rg>30&&A.cases.length<120)A.cases.push({t:Math.round(g.elapsed),R:Math.round(R),ctl:o.name,ctlReason:o.reason||null,ctlPrey:o.prey??null,ctlThreats:o.threats,ctlClr:Math.round(o.clearance),best:best.n,bestSc:Math.round(best.sc),mineSc:Math.round(mine.sc),bestGap:Math.round(best.gap),mineGap:Math.round(mine.gap),bestPreyGain:Math.round(best.pg),truePreyInView:g.slimes.filter(q=>inView(q)&&R>=q.r*1.1).length,trueLethalInView:g.slimes.filter(q=>inView(q)&&q.r>=R*1.08).length,huntTrue:prey?Math.round(prey.d):null});}
 // PMETRIC=1 (with OBSERVE=1): perception metrics sample, about 3 per second, up to 900 per game. True NPCs within 3000 px,
 // the controller's on-screen NPC reads, and its minimap dots (whiteDots and growMarkers) mapped to world offsets. Numbers only;
 // the controller never sees this. Scored offline by scripts/replay/perception-metrics.mjs.
 if(typeof dbg==='function'&&window.__DL){const L=(window.ocrDL??=[]);if(L.length<1800){const g=dbg();L.push([Math.round(g.elapsed*10)/10,Math.round(g.player.r),Math.round((o.x||0)*100)/100,Math.round((o.y||0)*100)/100,o.escaping?1:0,o.held69?1:0,window.__dl||null]);window.__dl=null;}}
 if(typeof dbg==='function'&&window.__PM){const M=(window.ocrPM??=[]);window.__pmc=(window.__pmc||0)+1;const mp=r.map;if(window.__pmc%3===0&&M.length<900&&mp&&mp.player&&mp.width){const g=dbg(),pl=g.player,sx=10400/mp.width,sy=7200/mp.height,w=m=>[Math.round((m.x-mp.player.x)*sx),Math.round((m.y-mp.player.y)*sy)];
  M.push({t:Math.round(g.elapsed*10)/10,R:Math.round(pl.r*10)/10,hud:r.hud,vw:Math.round(g.vw),vh:Math.round(g.vh),mw:mp.width,pr:mp.pixelRatio||1,
   tru:g.slimes.filter(q=>Math.hypot(q.x-pl.x,q.y-pl.y)<3000).map(q=>[Math.round(q.x-pl.x),Math.round(q.y-pl.y),Math.round(q.r)]),
   det:npcs.filter(x=>!x.mapOnly&&!x.mapWhite33).map(x=>[Math.round(x.x),Math.round(x.y),Math.round(x.r),x.clipped?1:0,x.isRed?1:0,x.stable85===true?1:x.stable85===false?0:-1,...(x.fit?[Math.round(x.fit.x),Math.round(x.fit.y),Math.round(x.fit.r)]:[0,0,0])]),
   wd:(mp.claudeWhites||[]).map(m=>[...w(m),Number.isFinite(m.rEst)?Math.round(m.rEst):null,Number.isFinite(m.mass)?Math.round(m.mass*10)/10:null]),
   cls:window.__cls46||null,
   rc:mp.redCrowd||null,
   h92:window.__c92&&window.__c92.t?(t=>[Math.round(t.x),Math.round(t.y),Math.round(t.est),t.onScreen?1:0,t.hand!=null?1:0,Math.round(t.vx||0),Math.round(t.vy||0)])(window.__c92.t):null,
   gm:(mp.growMarkers||[]).filter(m=>Number.isFinite(m.x)).map(m=>[...w(m),m.red===true?1:m.red===false?0:-1,Number.isFinite(m.area)?Math.round(m.area*10)/10:null])});}}
 if(typeof dbg==='function'){const P=(window.ocrClaudePercep??=[]);window.__pc=(window.__pc||0)+1;if(window.__pc%10===0&&P.length<160){const g=dbg(),pl=g.player,inView=q=>q.x+q.r>g.cam.x&&q.x-q.r<g.cam.x+g.vw&&q.y+q.r>g.cam.y&&q.y-q.r<g.cam.y+g.vh;
  P.push({t:Math.round(g.elapsed*10)/10,R:Math.round(pl.r*10)/10,hud:r.hud,vw:Math.round(g.vw),vh:Math.round(g.vh),det:npcs.map(x=>[Math.round(x.x),Math.round(x.y),Math.round(x.r),x.clipped?1:0,x.isRed?1:0,...(x.seg?[Math.round(x.seg.x),Math.round(x.seg.y),Math.round(x.seg.r)]:[0,0,0]),Math.round(x.vx||0),Math.round(x.vy||0),...(x.fit?[Math.round(x.fit.x),Math.round(x.fit.y),Math.round(x.fit.r)]:[0,0,0])]),pv:[Math.round(pl.vx),Math.round(pl.vy)],ctlV:[Math.round(r.velocity?.x??r.analysis?.velocity?.x??0),Math.round(r.velocity?.y??r.analysis?.velocity?.y??0)],foods:(r.objects||[]).filter(x=>!x.npc).map(x=>[Math.round(x.x),Math.round(x.y),Math.round(x.r)]).slice(0,60),tru:g.slimes.filter(inView).map(q=>[Math.round(q.x-pl.x),Math.round(q.y-pl.y),Math.round(q.r),Math.round(q.vx),Math.round(q.vy)])});}}};});

// OBSERVE=1: test-side observer inside the game frame (diagnosis only; the controller never reads it).
// Classifies each growth step as NPC eat or food, samples prey availability, and records the killer at death.
const observer=()=>{if(window.__obs)return 'already';if(typeof window.__dbg!=='function')return 'no-hook';const G=()=>window.__dbg();let {player,slimes}=G();const O=window.__obs={eats:[],foodGain:0,npcGain:0,avail:[],killer:null,err:null};let lastR=player.r,last=new Set(slimes),tick=0;
 window.__obsTimer=setInterval(()=>{try{const g=G(),{cam,vw,vh,elapsed}=g;player=g.player;slimes=g.slimes;const cur=new Set(slimes),gone=[...last].filter(s=>!cur.has(s)),dr=player.r-lastR;
  const mine=gone.filter(s=>Math.hypot(s.x-player.x,s.y-player.y)<(lastR+s.r)*.72+80&&lastR>=s.r*1.08);
  if(mine.length&&dr>0){O.npcGain+=dr;for(const s of mine)O.eats.push([Math.round(elapsed*10)/10,Math.round(lastR),Math.round(s.r/lastR*100)/100,Math.round(dr*10)/10]);}else if(dr>0)O.foodGain+=dr;
  if(++tick%20===0){const R=player.r,inView=s=>s.x+s.r>cam.x&&s.x-s.r<cam.x+vw&&s.y+s.r>cam.y&&s.y-s.r<cam.y+vh;let ev=0,ef=0,lv=0,ln=0;for(const s of slimes){const d=Math.hypot(s.x-player.x,s.y-player.y);if(R>=s.r*1.08){if(inView(s))ev++;else if(d<2600)ef++;}else if(s.r>=R*1.08){if(inView(s))lv++;if(d<600)ln++;}}O.avail.push([Math.round(elapsed),Math.round(R),ev,ef,lv,ln,slimes.length]);}
  lastR=player.r;last=cur;}catch(e){O.err=String(e).slice(0,200)}},50);return 'installed';};
const killerOf=()=>{const {player,slimes,cam,vw,vh,W,H}=window.__dbg(),R=player.r;let best=null;for(const s of slimes){if(s.r<R*1.08)continue;const d=Math.hypot(s.x-player.x,s.y-player.y),q=d/((R+s.r)*.72);if(!best||q<best.q)best={q:Math.round(q*100)/100,ratio:Math.round(s.r/R*100)/100,sprint:s.boostRemaining>0,chase:!!s.target?.chase,hunt:!!s.target?.hunt,inView:s.x+s.r>cam.x&&s.x-s.r<cam.x+vw&&s.y+s.r>cam.y&&s.y-s.r<cam.y+vh,vx:Math.round(s.vx),vy:Math.round(s.vy),wallDist:Math.round(Math.min(player.x,player.y,W-player.x,H-player.y)-R)};}return best;};
const gameFrame=async page=>(await page.$('#game'))?.contentFrame();
// OBSERVE only: inject a read-only state getter into each bundled game's IIFE, in the served response (repo files unchanged).
// SEED=<base> (local testing only, approved 2026-12-01): seeded Math.random inside the game frame plus a per-frame
// input/state log, so each game can be replayed exactly with scripts/replay/replay-game.mjs. Game i uses seed base+i.
// Logs go to REPLAY_DIR (a private folder; never commit them). See docs/ocr/REPLAY.md.
const SEED=process.env.SEED?Number(process.env.SEED)>>>0:null,REPLAY_DIR=process.env.REPLAY_DIR||null;
const {patchGameBody}=SEED!==null?await import('./replay/seed-hook.mjs'):{};
if(SEED!==null&&!REPLAY_DIR)throw Error('SEED needs REPLAY_DIR (private folder for replay logs)');
if(SEED!==null)await ctx.addInitScript(()=>{if(window===window.top)window.__rpMode='rec';});
// FIN_URL=<.../ocr-claude-fin> (2026-12-04): strategy 'fin' plays on the standalone Claude Fin page, which loads each game
// from its own path (/v2.13 ...); the same served-response hooks apply to those game documents.
const FIN_URL=process.env.FIN_URL||null,finGame=u=>{if(!FIN_URL)return false;const a=new URL(u.href),b=new URL(FIN_URL);return a.origin===b.origin&&/^\/v\d+\.\d+\/?$/.test(a.pathname);};
if(process.env.OBSERVE||SEED!==null)await ctx.route(u=>u.href.startsWith(url)||finGame(u),async route=>{const res=await route.fetch(),body=await res.text();
 const anchor="(()=>{'use strict';";let hooked=process.env.OBSERVE?body.split(anchor).join(anchor+"window.__dbg=()=>({player,slimes,foods,elapsed,cam,vw,vh,W,H});"):body;
 if(SEED!==null)hooked=patchGameBody(hooked);
 // PMETRIC=1: record how the planner classed each on-screen body (served page only; repo file unchanged).
 // Per body [x, y, r, upper, class, bits]: class 1 meal, 2 hard hazard, 3 soft hazard, 0 neutral;
 // bits 1 clipped, 2 red (screen or minimap), 4 pair-growth upper, 8 blocked, 16 memory, 32 clip rule accepted.
 if(process.env.PMETRIC){const anchor="  for (const o of reds) if (!o.matched) hazards.push({...o, hard: true,";const parts=hooked.split(anchor);if(parts.length!==3)throw Error('class hook anchor');
  hooked=parts.join("  if(window.__PM)window.__cls46=bodies.map(o=>{const red=o.isRed||o.mapRed,hz=hazards.find(h=>h.x===o.x&&h.y===o.y&&h.r===o.r);return [Math.round(o.x),Math.round(o.y),Math.round(o.r),Math.round(o.upper),o.edible?1:hz?(hz.hard?2:3):0,(o.clipped?1:0)|(red?2:0)|(finite(o.pairGrowthUpper)?4:0)|(o.blocked?8:0)|(o.memo70?16:0)|(o.clipWhite70?32:0)|(o.mem104?64:0)];});\n"+anchor);}
 // DECLOG=1 (local diagnosis, served page only): keep the planner's best safe path and the best path pointing the other
 // way (first legs > 90 deg apart) with their scores and targets, for every decision.
 if(process.env.DECLOG){const anchor="    safe.sort((a, b) => b.score - a.score || b.clearance - a.clearance);\n    chosen = safe[0];\n";const parts=hooked.split(anchor);if(parts.length!==2)throw Error('declog anchor '+parts.length);
  hooked=parts.join(anchor+"    if(window.__DL){const b=safe[0],q=safe.find(p=>p.x*b.x+p.y*b.y<0),T=t=>t?[Math.round(t.x||0),Math.round(t.y||0),Math.round(t.r||0),t.food?1:t.npc?(t.mapOnly?3:2):0]:null;window.__dl={n:safe.length,b:[Math.round(b.x*100)/100,Math.round(b.y*100)/100,Math.round(b.score*100)/100,T(b.target)],q:q?[Math.round(q.x*100)/100,Math.round(q.y*100)/100,Math.round(q.score*100)/100,T(q.target)]:null};}\n");}
 // BRANCH_AT (DET only): expose a setter for the controller's strategy variable in the served page (repo file unchanged).
 if(DET&&process.env.BRANCH_AT){const decl="let runCount=0,runStrategy='grow-6',runGameVersion=null,loadedVersion=null,loadGeneration=0;";if(hooked.split(decl).length!==2)throw Error('branch hook anchor');hooked=hooked.replace(decl,decl+'window.__setStrategy=s=>{runStrategy=s;};');}
 await route.fulfill({response:res,body:hooked});});
let index=0;
for(const [version,strategyChoice] of order){
 index++;const page=await ctx.newPage();const started=Date.now();
 const row={label,index,version,startedAt:new Date().toISOString(),outcome:'unknown',gameSeconds:null,size:null,samples:[]};
 try{
  const FIN=strategyChoice==='fin';
  if(FIN){if(!FIN_URL)throw Error('strategy fin needs FIN_URL');await page.goto(FIN_URL);
   await page.waitForFunction(v=>[...document.getElementById('edition').options].some(o=>o.value===v)&&!document.getElementById('start').disabled,version,{timeout:30000});
   await page.selectOption('#edition',version);row.strategy='fin';row.geometry=process.env.OCR_GEOMETRY||'standard';
   // Same game view sizes as the console page: QHD 2250×1308, iPhone 402×618, mobile 384×467, standard 1050×610.
   await page.evaluate(([w,h])=>{const g=document.getElementById('game');Object.assign(g.style,{width:w+'px',height:h+'px',maxWidth:'none'});Object.assign(g.parentElement.style,{height:'auto',overflow:'visible'});},QHD?[2250,1308]:IPHONE?[402,618]:MOBILE?[384,467]:[1050,610]);}
  else{
  await page.goto(url);
  await page.selectOption('#gameChoice','/'+version);
  await page.waitForFunction(v=>document.getElementById('gameVersion').textContent.includes(v)&&!document.getElementById('go').disabled,version,{timeout:DET?120000:30000});
  if(strategyChoice)await page.selectOption('#strategy',strategyChoice);
  row.strategy=await page.$eval('#strategy',s=>s.value);
  row.geometry=process.env.OCR_GEOMETRY||'standard';row.canvas=await applyGeometry(page);}
  if(MOBILE&&!FIN){row.canvas=await (await gameFrame(page)).evaluate(()=>{const c=document.querySelector('canvas').getBoundingClientRect();return [Math.round(c.width),Math.round(c.height)];});if(!DET&&!NOBRIDGE)row.__touch=await touchAdapter(page);}
  if(SEED!==null){row.seed=(SEED+((DET||process.env.SEEDPAIR)&&strategies.length>1?Math.ceil(index/strategies.length):index))>>>0;await page.evaluate(sd=>{window.__rpSeed=sd;},row.seed);}
  // DET: freeze virtual time and start in the same synchronous step, so the game's first frame always lines up the same way.
  if(DET)await page.evaluate(([h,id])=>{window.__vc.manual();window.__DETHASH=h;document.getElementById(id).onclick();},[!!process.env.DETHASH,FIN?'start':'go']);
  else await page.click(FIN?'#start':'#go');
  if(FIN){await page.waitForFunction(()=>{const d=document.getElementById('game').contentDocument;return d&&d.querySelector('canvas')&&document.getElementById('cover').hidden;},null,{timeout:30000});
   const f=await gameFrame(page);row.canvas=await f.evaluate(()=>{const c=document.querySelector('canvas').getBoundingClientRect();return [Math.round(c.width),Math.round(c.height)];});
   if(MOBILE&&!DET&&!NOBRIDGE)row.__touch=await touchAdapter(page);}
  if(MOBILE)await page.evaluate(()=>document.getElementById('game').scrollIntoView({block:'end'}));
  let observed=false;
  for(;;){
   // DETHASH=1: canvas checksum every 0.1 s (determinism checks).
   // BRANCH_AT=<game s> BRANCH_TO=<strategy> (DET only): switch the running controller's strategy at that game time.
   // The prefix before the switch is identical for every branch of the same seed, so branches differ only by strategy.
   if(DET){const h=await page.evaluate(async br=>{const rt=window.__vc.real.setTimeout,out=[];for(let i=0;i<60;i++){window.__vc.run(1000/60);await new Promise(r=>rt(r,0));
     // SNAP_AT=<s,s,...> (DET, local inspection only): keep the game canvas, the planner classes and the true NPCs at those game times.
     if(br.snaps&&br.snaps.length){const g=document.getElementById('game').contentWindow;window.__snapQ=window.__snapQ||br.snaps.slice();
      if(g.__dbg&&window.__snapQ.length&&g.__dbg().elapsed>=window.__snapQ[0]){window.__snapQ.shift();const d=g.__dbg(),c=document.getElementById('game').contentDocument.querySelector('canvas');
       (window.__snaps=window.__snaps||[]).push({t:d.elapsed,img:c.toDataURL('image/png'),cw:c.width,ch:c.height,cam:{x:d.cam.x,y:d.cam.y},vw:d.vw,vh:d.vh,W:d.W,H:d.H,player:{x:d.player.x,y:d.player.y,r:d.player.r},
        slimes:d.slimes.map(q=>[q.x,q.y,q.r]),cls:window.__cls46||null});}}
     if(br.at&&!window.__branched){const g=document.getElementById('game').contentWindow;if(g.__dbg&&g.__dbg().elapsed>=br.at){window.__branched=g.__dbg().elapsed;window.__setStrategy(br.to);}}
     if(window.__DETHASH&&i%6===0){const c=document.getElementById('game').contentDocument.querySelector('canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let x=0;for(let j=0;j<d.length;j+=7)x=(x*31+d[j])|0;out.push(x);}}return out;},{at:Number(process.env.BRANCH_AT)||0,to:process.env.BRANCH_TO||null,snaps:process.env.SNAP_AT?process.env.SNAP_AT.split(',').map(Number):null});
     if(process.env.SNAP_AT){const sn=await page.evaluate(()=>{const x=window.__snaps||[];window.__snaps=[];return x;});if(sn.length)(row.snaps=row.snaps||[]).push(...sn);}
     if(process.env.DETHASH)(row.dh=row.dh||[]).push(...h);}else await page.waitForTimeout(1000);
   if(process.env.OBSERVE&&!observed){try{const f=await gameFrame(page);if(f&&await f.evaluate(()=>typeof window.__dbg==='function'&&window.__dbg().elapsed>0)){row.observer=await f.evaluate(observer);observed=true;if(process.env.TRACE)await f.evaluate(()=>{window.__trace=[];window.__traceT=setInterval(()=>{try{const g=window.__dbg(),p=g.player;if(!g.elapsed)return;const R=p.r,red=[],white=[];for(const q of g.slimes){if(Math.hypot(q.x-p.x,q.y-p.y)>3000)continue;(q.r>R*1.12?red:white).push([Math.round(q.x),Math.round(q.y),Math.round(q.r)])}window.__trace.push([Math.round(g.elapsed*100)/100,Math.round(p.x),Math.round(p.y),Math.round(R*10)/10,red,white])}catch(e){}},200)});}}catch(e){row.observerError=String(e).slice(0,200);}}
   const s=await page.evaluate(()=>{const d=document.getElementById('game').contentDocument,t=(d.getElementById('time')?.textContent||'').match(/(\d+):(\d+)/);
    const rgb=(/RGB\s*(\d+)\s*·\s*(\d+)\s*·\s*(\d+)/.exec(d.getElementById('mix')?.textContent||'')||[]).slice(1).map(Number),cs=rgb.length===3?.72+(.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2])/255*.58:null;
    return {cs,left:t?Number(t[1])*60+Number(t[2]):null,size:Number(d.getElementById('size')?.textContent)||null,runs:document.getElementById('runs')?[...document.querySelectorAll('#runs li')].map(l=>l.textContent):(d.querySelector('#gameEnding.visible')||/再玩|again/i.test(d.querySelector('#overlay:not(.hidden) #start')?.textContent||'')?[d.getElementById('title')?.textContent||'end']:[]),status:document.getElementById('status').textContent,action:document.getElementById('action').textContent,title:d.getElementById('title')?.textContent||'',desc:d.getElementById('description')?.textContent||''};});
   const elapsed=s.left===null?null:300-s.left;
   if(elapsed!==null&&(!row.samples.length||elapsed-row.samples.at(-1)[0]>=10))row.samples.push([elapsed,s.size,s.cs===null?null:Math.round(s.cs*1000)/1000]);
   row.lastAction=s.action;if(DET&&process.env.BRANCH_AT&&!row.branch){const b=await page.evaluate(()=>window.__branched?[window.__branched,null]:null);if(b)row.branch={at:b[0],to:process.env.BRANCH_TO,now:b[1],sizeAt:s.size};}
   if(s.runs.length){const text=s.runs.at(-1);row.resultText=text;const m=s.desc.match(/(?:遊玩時間|Play time)\s*(\d+):(\d+)/);row.gameSeconds=m?Number(m[1])*60+Number(m[2]):null;
    row.outcome=/成功過關|You win/.test(s.title)?(row.gameSeconds!==null&&row.gameSeconds<=150?'win<=150':'win>150'):/吞掉|eaten/i.test(s.title)?'death':/時間到|Time/.test(s.title)?'timeout300':'unknown';
    const sz=s.desc.match(/最終體型\s*(\d+)/);row.size=sz?Number(sz[1]):s.size;row.lastDecisions=await page.evaluate(()=>window.ocrClaudeRing||[]);row.percep=await page.evaluate(()=>window.ocrClaudePercep||[]);if(process.env.PMETRIC)row.pm=await page.evaluate(()=>window.ocrPM||[]);if(process.env.DECLOG)row.dl=await page.evaluate(()=>window.ocrDL||[]);row.agree=await page.evaluate(()=>window.ocrClaudeAgree||null);if(observed){const f=await gameFrame(page);row.obs=await f.evaluate(()=>{clearInterval(window.__obsTimer);return window.__obs;});if(row.outcome==='death')row.obs.killer=await f.evaluate(killerOf);}break;}
   if(elapsed!==null&&elapsed>(Number(process.env.CUTOFF)||150)){row.outcome='cutoff150';row.gameSeconds=elapsed;row.size=s.size;row.percep=await page.evaluate(()=>window.ocrClaudePercep||[]);if(process.env.PMETRIC)row.pm=await page.evaluate(()=>window.ocrPM||[]);if(process.env.DECLOG)row.dl=await page.evaluate(()=>window.ocrDL||[]);row.agree=await page.evaluate(()=>window.ocrClaudeAgree||null);if(observed){const f=await gameFrame(page);row.obs=await f.evaluate(()=>{clearInterval(window.__obsTimer);return window.__obs;});}if(SEED!==null){try{const f=await gameFrame(page);await f.evaluate(()=>{if(window.__rp)window.__rp.stopAt=window.__rp.i;});}catch(e){}}if(FIN)await page.evaluate(()=>dispatchEvent(new Event('pagehide')));else await page.click('#stop');break;}
   // Only real stops: 「本次決策逾時已丟棄，釋放按鍵後重讀新畫面」(claude-37+) is recoverable and the controller keeps playing.
   if(/暫停|已停止/.test(s.status)&&!/重讀新畫面/.test(s.status)&&!s.runs.length&&Date.now()-started>5000){row.outcome='controller-stop';row.status=s.status;row.gameSeconds=elapsed;row.size=s.size;break;}
   // controller exception: tick catch calls stop(false) and puts e.message in #status; the game then stops advancing.
   if(s.left!==row.__lastLeft){row.__lastLeft=s.left;row.__lastMove=Date.now();}else if(Date.now()-(row.__lastMove||started)>10000&&!s.runs.length){row.outcome='controller-error';row.status=s.status;row.action=s.action;row.gameSeconds=elapsed;row.size=s.size;row.lastDecisions=await page.evaluate(()=>window.ocrClaudeRing||[]);break;}
   if(Date.now()-started>420000){row.outcome='wall-timeout';row.status=s.status;row.action=s.action;row.gameLeft=s.left;break;}
  }
 }catch(e){row.outcome='infra-error';row.error=String(e).slice(0,300);}
 if(row.__touch){row.touch=await row.__touch.stop();delete row.__touch;}
 // TRACE=1 (with OBSERVE=1): 5 Hz true positions of player and NPCs within 3000 px, split at the minimap's red threshold 1.12R.
 if(process.env.TRACE){try{const f=await gameFrame(page);if(f)row.trace=await f.evaluate(()=>{clearInterval(window.__traceT);return window.__trace||null});}catch(e){row.traceError=String(e).slice(0,120);}}
 if(SEED!==null){try{const f=await gameFrame(page);const log=await f.evaluate(()=>{const R=window.__rp;return R?{seed:R.seed,head:R.head,stopAt:R.stopAt??null,frames:R.frames,dig:R.dig}:null;});
   if(log){const {writeFile,mkdir}=await import('node:fs/promises');await mkdir(REPLAY_DIR,{recursive:true,mode:0o700});
    const meta={format:'slime-replay-1',label,index,version,strategy:row.strategy,geometry:row.geometry,canvas:row.canvas,outcome:row.outcome,gameSeconds:row.gameSeconds,size:row.size};
    const file=REPLAY_DIR+'/'+label+'-'+String(index).padStart(3,'0')+'.json';await writeFile(file,JSON.stringify({...meta,...log}),{mode:0o600});
    row.replay={seed:log.seed,frames:log.frames.length,file:file.split('/').pop()};}else row.replay={error:'no hook'};}catch(e){row.replay={error:String(e).slice(0,160)};}}
 if(row.strategy==='fin')row.finStats=await page.evaluate(()=>globalThis.claudeFinStats||null).catch(()=>null);row.wallSeconds=Math.round((Date.now()-started)/1000);delete row.__lastLeft;delete row.__lastMove;
 await appendFile(out,JSON.stringify(row)+'\n');console.log(index,version,row.strategy,row.outcome,row.gameSeconds,row.size);
 await page.close();
}
await browser.close();
