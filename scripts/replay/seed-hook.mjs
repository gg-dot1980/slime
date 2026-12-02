// Test-only seeded replay hook for the bundled games (served-response rewrite; repo game files are unchanged).
// Approved 2026-12-01 for LOCAL testing only: a seeded pseudo-random generator replaces Math.random inside the game
// frame, so a game can be replayed exactly from (seed, per-frame rAF timestamps, per-frame input).
//
// Modes are read from the parent page (the controller page that hosts the game iframe):
//   parent.__rpMode = 'rec'   live run: log each running frame's timestamp + input, and a state digest after update()
//   parent.__rpMode = 'play'  replay:   rAF is virtual (driven by __rpStep), input is applied from the log, digests compared
//   parent.__rpSeed = <uint32>         (rec) read at each reset(), i.e. once per game start
//   parent.__rpLog  = <log object>     (play only) the log produced by a 'rec' run
// Never used by the controller: the controller does not read any of these globals.

const ANCHOR = "(()=>{'use strict';";
const LOOP = 'last=t;update(dt);';
const RESET = 'function reset(){';
const LOOPFN = 'function loop(t){';
const EATNPC = 'function eatNpc(i){';

// Runs at the top of the game IIFE. Closure access to the game's own variables (declared later in the same scope).
const HOOK = `
const __RP=(()=>{let P=null;try{P=window.parent;}catch(e){}const mode=P&&P.__rpMode||null;if(!mode)return null;
 const mb=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const R={mode,seed:(P.__rpSeed>>>0)||1,on:false,i:0,frames:[],dig:[],head:null,div:null,draws:0};let rng=mb(R.seed);Math.random=()=>rng();
 R.reset=()=>{if(mode==='rec')R.seed=(P.__rpSeed>>>0)||1;rng=mb(R.seed);R.on=true;R.i=0;if(mode==='rec'){R.frames=[];R.dig=[];}};
 if(mode==='play'){const L=P.__rpLog;R.seed=L.seed>>>0;rng=mb(R.seed);R.frames=L.frames;R.dig=L.dig;R.L=L;if(P.__rpCal)R.eats=[];
  const q=[];window.requestAnimationFrame=f=>{q.push(f);return q.length;};window.cancelAnimationFrame=()=>{};
  window.__rpStep=t=>{const fs=q.splice(0);for(const f of fs)f(t);return fs.length;};}
 window.__rp=R;return R;})();
`;
// Replay input is applied at the start of loop(t), before dt is computed, so a logged pause/resume goes through the
// game's own setPaused() exactly as the live event handler did (it zeroes velocity and resets the frame clock).
// Frame hook: phase 0 before update(dt), phase 1 after it. Uses only the game's own state; nothing is drawn or sent.
const FRAME = `
window.__rpPre=()=>{const R=__RP;if(!R||!R.on||R.mode!=='play'||!running)return;const f=R.frames[R.i];if(!f)return;
 if(R.i===0){const h=R.L.head;if(h&&(h.vw!==vw||h.vh!==vh||h.dpr!==dpr))R.div=R.div||{frame:0,why:'geometry',want:h,got:{vw,vh,dpr}};if(h)frameSkip=h.frameSkip;}
 if(!!f[8]!==paused)setPaused(!!f[8]);
 keys.clear();for(const k of f[1]?f[1].split(','):[])keys.add(k);joyVec={x:f[2],y:f[3]};boosting=!!f[4];tiltEnabled=!!f[5];tiltVec={x:f[6],y:f[7]};};
window.__rpF=(t,ph)=>{const R=__RP;if(!R||!R.on)return;
 if(ph===0){if(!running)return;R.cur=true;
  if(R.i===0){let vc=null;try{vc=window.parent.__vc;}catch(e){}if(vc&&!vc.auto)frameSkip=0;R.head={vw,vh,dpr,frameSkip,W,H};}
  if(R.mode==='rec'){R.frames.push([t,[...keys].join(','),joyVec.x,joyVec.y,boosting?1:0,tiltEnabled?1:0,tiltVec.x,tiltVec.y,paused?1:0]);}
  else if(!R.frames[R.i])R.div=R.div||{frame:R.i,why:'log ended'};
  return;}
 if(!R.cur)return;R.cur=false;
 let sx=0,sy=0,sr=0;for(const s of slimes){sx+=s.x;sy+=s.y;sr+=s.r;}let fx=0,fy=0;for(const f of foods){fx+=f.x;fy+=f.y;}
 const d=[elapsed,player.x,player.y,player.r,player.vx,player.vy,slimes.length,foods.length,sx,sy,sr,fx,fy,running?1:0];
 if(R.mode==='rec')R.dig.push(d);else{const w=R.dig[R.i];if(!R.div&&(!w||w.some((v,k)=>v!==d[k])))R.div={frame:R.i,why:'state',want:w,got:d};}
 R.i++;};
`;

export function patchGameBody(body) {
  const parts = body.split(ANCHOR).length - 1;
  if (parts < 1) throw Error('seed-hook: game IIFE anchor missing');
  if (body.split(LOOP).length - 1 !== parts) throw Error('seed-hook: loop anchor count mismatch');
  if (body.split(RESET).length - 1 !== parts) throw Error('seed-hook: reset anchor count mismatch');
  if (body.split(LOOPFN).length - 1 !== parts) throw Error('seed-hook: loop function anchor count mismatch');
  if (body.split(EATNPC).length - 1 !== parts) throw Error('seed-hook: eatNpc anchor count mismatch');
  // The bundled games live inside a JSON string in the controller page; the hook text has no quotes/backslashes
  // that would need JSON escaping except newlines, which we strip.
  const flat = s => s.replace(/\n/g, '');
  if (/["\\]/.test(HOOK + FRAME)) throw Error('seed-hook: hook text must not contain " or \\');
  return body
    .split(ANCHOR).join(ANCHOR + flat(HOOK) + flat(FRAME))
    .split(LOOP).join('last=t;window.__rpF(t,0);update(dt);window.__rpF(t,1);')
    .split(RESET).join(RESET + 'if(__RP)__RP.reset();')
    .split(LOOPFN).join(LOOPFN + 'window.__rpPre();')
    // Calibration (play mode with parent.__rpCal): true NPC meals [elapsed, R before, prey r]. Read-only.
    .split(EATNPC).join(EATNPC + 'if(__RP&&__RP.eats&&slimes[i])__RP.eats.push([elapsed,player.r,slimes[i].r]);');
}
