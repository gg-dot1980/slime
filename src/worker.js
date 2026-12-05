const RECORD_HTML = __RECORD_HTML__;
const RECORDING_ANALYSIS_HTML = __RECORDING_ANALYSIS_HTML__;
const RECORDING_CLIENT_JS = __RECORDING_CLIENT_JS__;
// @recording-read-auth
// @recording-video-store
// @recorder-api
const SITEMAP_XML = __SITEMAP_XML__;
const ROBOTS_TXT = __ROBOTS_TXT__;
const GROW_FIN_HTML = __GROW_FIN_HTML__;
const CLAUDE_FIN_HTML = __CLAUDE_FIN_HTML__;
const OCR_GROW_HTML = __OCR_GROW_HTML__;
const OCR_CLAUDE_HTML = __OCR_CLAUDE_HTML__;
const DEMO_HTML = __DEMO_HTML__;
const DEMO_VIDEO = __DEMO_VIDEO__;
let demoBytes;
function demoVideo(request){demoBytes??=Uint8Array.from(atob(DEMO_VIDEO),c=>c.charCodeAt(0));const size=demoBytes.length;const h={"Content-Type":"video/mp4","Accept-Ranges":"bytes","Cache-Control":"public, max-age=86400"};const range=request.headers.get("Range");if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m)return new Response(null,{status:416,headers:{...h,"Content-Range":`bytes */${size}`}});let start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));let end=m[1]?(m[2]?Math.min(size-1,Number(m[2])):size-1):size-1;if(start>end||start>=size)return new Response(null,{status:416,headers:{...h,"Content-Range":`bytes */${size}`}});return new Response(request.method==="HEAD"?null:demoBytes.slice(start,end+1),{status:206,headers:{...h,"Content-Range":`bytes ${start}-${end}/${size}`,"Content-Length":String(end-start+1)}})}return new Response(request.method==="HEAD"?null:demoBytes,{headers:{...h,"Content-Length":String(size)}})}
// The build embeds the existing game HTML here; no external runtime packages.
const OCR_TEST_HTML = __OCR_TEST_HTML__;
const OCR3_HTML = __OCR3_HTML__;
const HTML = __GAME_HTML__;
const GAMES = __GAMES__;
const VERSIONS = __VERSIONS__;
const CONTROLLER_HTML = __CONTROLLER_HTML__;
const RELEASE_HTML = __RELEASE_HTML__;
const OCR1_HTML = __OCR1_HTML__;
const OCR_HTML = __OCR_HTML__;
const OCR2_HTML = __OCR2_HTML__;
const cookieName='slime_device';
const dayKey=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const json=(value,status=200,headers={})=>Response.json(value,{status,headers:{'Cache-Control':'no-store',...headers}});
const database=env=>{if(!env.DB)throw Error('Missing database');return env.DB};
async function identity(request){const raw=request.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1);if(!raw||! /^[a-f0-9]{64}$/.test(raw))return null;return hash(raw)}
async function hash(value){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function payload(request){if(Number(request.headers.get('Content-Length')||0)>4096)throw Error('Bad input');const raw=await request.text();if(raw.length>4096)throw Error('Bad input');return JSON.parse(raw)}
const guiPaths = ['/ocr-all', '/ocr-gui-design'];
const bestPages = __OCR_BEST_PAGES__;
const guiAssets = new Map(__OCR_GUI_DESIGN_ASSETS__);
guiAssets.set('grow', ['text/html', OCR_GROW_HTML]);
guiAssets.set('claude', ['text/html', OCR_CLAUDE_HTML]);
function serveGui(request, pathname, guiPath) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}});
  }
  const key = pathname.slice(guiPath.length + 1).replace(/\/$/, '');
  const target = guiAssets.get(key);
  const versioned = typeof target === 'string';
  const asset = versioned ? guiAssets.get(target) : target;
  if (!asset) return new Response(null, {status: 404});
  const [type, body] = asset;
  return new Response(request.method === 'HEAD' ? null : body, {headers: {
    'Content-Type': type + '; charset=utf-8',
    'Cache-Control': versioned ? 'public, max-age=31536000, immutable' : 'no-store, no-transform',
    'X-Content-Type-Options': 'nosniff'
  }});
}
function playerGame(request, source, version) {
  if (request.headers.get('Sec-Fetch-Dest') !== 'document') return source;
  const entry = '<button class="secondary-btn" id="openLeaderboard"';
  const record = '<a href="/record?v=' + encodeURIComponent(version) + '" style="display:inline-block;margin:.5rem;color:inherit">錄影與操作記錄</a>';
  return source.replace(entry, record + entry);
}
export default {async fetch(request,env){const url=new URL(request.url);
if (url.pathname === '/ocr-grow-fin' || url.pathname === '/ocr-grow-fin/') {
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
  return new Response(request.method === 'HEAD' ? null : GROW_FIN_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
}
if (url.pathname === '/ocr-claude-fin' || url.pathname === '/ocr-claude-fin/') {
  if (!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
  return new Response(request.method === 'HEAD' ? null : CLAUDE_FIN_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
}
if (url.searchParams.get('ocr-practice') === '1' && ['/v2.13', '/v2.22'].includes(url.pathname) && ['GET','HEAD'].includes(request.method)) {
  return new Response(request.method === 'HEAD' ? null : GAMES[url.pathname.slice(1)], {headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store, no-transform',
    'Content-Security-Policy': "connect-src 'none'"
  }});
}
if (url.pathname === '/api/recordings' || url.pathname.startsWith('/api/recordings/')) {
  return recordingApi(request, env, url, GAMES);
}
if (['/record', '/record/', '/record.html', '/recording-analysis', '/recording-analysis/', '/recording-analysis/client.mjs'].includes(url.pathname)) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}});
  const headers = {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer'};
  let body = RECORD_HTML;
  if (url.pathname === '/recording-analysis/client.mjs') {
    body = RECORDING_CLIENT_JS;
    headers['Content-Type'] = 'text/javascript; charset=utf-8';
    headers['Content-Disposition'] = 'attachment; filename="slime-recordings.mjs"';
  } else if (url.pathname.startsWith('/recording-analysis')) {
    body = RECORDING_ANALYSIS_HTML;
    headers['Content-Security-Policy'] = "default-src 'none'; script-src 'sha256-__RECORDING_ANALYSIS_SCRIPT_HASH__'; style-src 'unsafe-inline'; connect-src 'none'; media-src blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
  }
  return new Response(request.method === 'HEAD' ? null : body, {headers});
}
if (url.pathname === '/ocr-best' || url.pathname.startsWith('/ocr-best/') || url.pathname === '/ocr-best.html') {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}});
  }
  const key = url.pathname === '/ocr-best.html' ? '/ocr-best' : url.pathname.replace(/\/$/, '');
  if (!Object.hasOwn(bestPages, key)) return new Response(null, {status: 404});
  return new Response(request.method === 'HEAD' ? null : bestPages[key], {headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff'
  }});
}
const guiPath = guiPaths.find(path => url.pathname === path || url.pathname.startsWith(path + '/'));
if (guiPath) return serveGui(request, url.pathname, guiPath);
if(url.pathname==='/sitemap.xml'||url.pathname==='/robots.txt'){const xml=url.pathname==='/sitemap.xml';return new Response(request.method==='HEAD'?null:xml?SITEMAP_XML:ROBOTS_TXT,{headers:{'Content-Type':xml?'application/xml; charset=utf-8':'text/plain; charset=utf-8','Cache-Control':'public, max-age=300'}});}if(['/ocr-claude','/ocr-claude/','/ocr-claude.html'].includes(url.pathname))return new Response(request.method==='HEAD'?null:OCR_CLAUDE_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});if(['/ocr-grow','/ocr-grow/'].includes(url.pathname))return new Response(request.method==='HEAD'?null:OCR_GROW_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});if(["/demo","/demo/"].includes(url.pathname))return new Response(DEMO_HTML,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-cache"}});if(['/demo/slime-demo-v1.mp4','/demo/slime-demo-v2.mp4'].includes(url.pathname))return demoVideo(request);if(['/ocr-test','/ocr-test/','/ocr-test.html'].includes(url.pathname))return new Response(OCR_TEST_HTML,{headers:{'content-type':'text/html; charset=utf-8','Cache-Control':'no-store'}});if(['/ocr1','/ocr1/','/ocr1.html'].includes(url.pathname))return new Response(OCR1_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});if(['/ocr3','/ocr3/','/ocr3.html'].includes(url.pathname))return new Response(OCR3_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});if(['/ocr2','/ocr2/','/ocr2.html'].includes(url.pathname))return new Response(OCR2_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});if(url.pathname==='/ocr'||url.pathname==='/ocr/'||url.pathname==='/ocr.html')return new Response(OCR_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});if(url.pathname==='/controller.html')return new Response(CONTROLLER_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});if(url.pathname==='/release'||url.pathname==='/release/')return new Response(RELEASE_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});if(['/api/versions','/api/versions/','/api/versions.json'].includes(url.pathname))return json(VERSIONS);const version=url.pathname.replace(/^\//,'').replace(/\/$/,'');if(Object.hasOwn(GAMES,version))return new Response(playerGame(request,GAMES[version],version),{headers:{'Vary':'Sec-Fetch-Dest','Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});if(!url.pathname.startsWith('/api/'))return new Response(url.pathname==='/' ? playerGame(request,HTML,VERSIONS.currentVersion) : HTML,{headers:{'Vary':'Sec-Fetch-Dest','Content-Type':'text/html; charset=utf-8','Cache-Control':'no-cache'}});
try{if(request.method==='POST'&&request.headers.get('Origin')&&request.headers.get('Origin')!==url.origin)return json({error:'來源不符'},403);const db=database(env);let id=await identity(request);
if(url.pathname==='/api/profile'&&request.method==='POST'){const body=await payload(request);const nickname=String(body.nickname||'').trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,16);if(!nickname)return json({error:'請輸入暱稱'},400);const headers={};if(!id){const token=[...crypto.getRandomValues(new Uint8Array(32))].map(x=>x.toString(16).padStart(2,'0')).join('');id=await hash(token);headers['Set-Cookie']=`${cookieName}=${token}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`;}await db.prepare('INSERT INTO devices (id,nickname,created) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET nickname=excluded.nickname').bind(id,nickname,Date.now()).run();return json({device:id.slice(0,6)},200,headers)}
if(url.pathname==='/api/runs'&&request.method==='POST'){if(!id||!await db.prepare('SELECT id FROM devices WHERE id=?').bind(id).first())return json({error:'請重新開始遊戲'},401);const body=await payload(request),version=body.version||'unknown';if(version!=='unknown'&&!Object.hasOwn(GAMES,version))return json({error:'遊戲版本無效'},400);const run=crypto.randomUUID(),day=dayKey();await db.prepare('INSERT INTO runs (id,device,day,version,started,completed) VALUES (?,?,?,?,?,0)').bind(run,id,day,version,Date.now()).run();return json({run,day})}
if(url.pathname==='/api/scores'&&request.method==='POST'){if(!id)return json({error:'裝置識別已失效'},401);const b=await payload(request);const run=await db.prepare('SELECT * FROM runs WHERE id=? AND device=?').bind(String(b.run||''),id).first();if(!run)return json({error:'找不到本局紀錄'},400);if(run.completed)return json({saved:true,day:run.day});if(!Number.isFinite(b.size)||b.size<25||b.size>260||!Number.isInteger(b.eaten)||b.eaten<0||b.eaten>10000||!Number.isFinite(b.seconds)||b.seconds<0||b.seconds>301||b.seconds>(Date.now()-run.started)/1000+5)return json({error:'成績資料無效'},400);const size=Math.min(200,Math.floor(b.size));await db.batch([db.prepare(`INSERT INTO daily_version_scores (day,device,version,size,eaten,seconds,updated) VALUES (?,?,?,?,?,?,?) ON CONFLICT(day,device,version) DO UPDATE SET size=excluded.size,eaten=excluded.eaten,seconds=excluded.seconds,updated=excluded.updated WHERE (excluded.size>=200, CASE WHEN excluded.size>=200 THEN -excluded.seconds ELSE excluded.size END, excluded.eaten, CASE WHEN excluded.size>=200 THEN excluded.size ELSE -excluded.seconds END) > (daily_version_scores.size>=200, CASE WHEN daily_version_scores.size>=200 THEN -daily_version_scores.seconds ELSE daily_version_scores.size END, daily_version_scores.eaten, CASE WHEN daily_version_scores.size>=200 THEN daily_version_scores.size ELSE -daily_version_scores.seconds END)`).bind(run.day,id,run.version,size,b.eaten,b.seconds,Date.now()),db.prepare('UPDATE runs SET completed=1 WHERE id=? AND device=?').bind(run.id,id)]);return json({saved:true,day:run.day})}
if(url.pathname==='/api/leaderboard'&&request.method==='GET'){const day=dayKey();const query=`WITH all_scores AS (SELECT day,device,version,size,eaten,seconds,updated FROM daily_version_scores UNION ALL SELECT day,device,'unknown' AS version,size,eaten,seconds,updated FROM daily_scores), ranked AS (SELECT s.device,s.version,d.nickname,s.size,s.eaten,s.seconds,ROW_NUMBER() OVER (ORDER BY (s.size>=200) DESC, CASE WHEN s.size>=200 THEN -s.seconds ELSE s.size END DESC, s.eaten DESC, CASE WHEN s.size>=200 THEN s.size ELSE -s.seconds END DESC, s.updated ASC,s.device ASC,s.version ASC) AS rank FROM all_scores s JOIN devices d ON d.id=s.device WHERE s.day=?) SELECT * FROM ranked WHERE rank<=10 OR device=? ORDER BY rank`;const {results}=await db.prepare(query).bind(day,id||'').all();return json({day,entries:results.map(r=>({rank:r.rank,version:r.version,nickname:r.nickname,device:r.device.slice(0,6),cleared:r.size>=200,size:r.size,eaten:r.eaten,seconds:r.seconds,mine:r.device===id})),hasScore:results.some(r=>r.device===id)})}
return json({error:'找不到此操作'},404);
}catch(err){console.error('Leaderboard request failed',err.message);return json({error:'排行榜暫時無法連線，請稍後重試'},503)}}};
