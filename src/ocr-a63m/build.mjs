import {readFileSync as read,writeFileSync as write} from 'node:fs';
const dir='src/ocr-a63m/';
let page=read('src/ocr-claude-fin/index.html','utf8');
function sub(a,b){if(!page.includes(a))throw Error(a);page=page.replaceAll(a,()=>b)}
sub('Claude Fin','A63M · 軌跡避險');
sub('ocr/src/ocr-claude-fin','ocr/src/ocr-a63m');
sub('claude-fin:history','a63m:history');
sub(' function decideFin(',read(dir+'guard.js','utf8')+'\n function decideFin(');
sub('const d = decideFin(analysis, doc, hud, speed, velocity, heading, imageState, edition);','const d = guard(decideFin(analysis, doc, hud, speed, velocity, heading, imageState, edition),analysis,hud,speed,velocity,heading,now,edition);');
sub('edition = String(nextEdition','tracks=[]; stamp=0; edition = String(nextEdition');
sub("frame.src='/'+selector.value;","frame.src='/'+selector.value+'?ocr-practice=1';");
sub('if(/^v\\d+\\.\\d+$/.test(version))',"if(['v2.13','v2.22'].includes(version))");
sub("d.escaping?reasons.escape","d.shield?'預測碰撞，調整方向':d.escaping?reasons.escape");
sub('準備開始','體型 200 · 挑戰 150 秒');
sub('</style>',`@media(min-width:1000px){main{max-width:2352px;padding:8px 50px}header{padding-bottom:6px}.bar{padding:6px 0}.stage{height:min(1310px,calc(100dvh - 130px))}h1{font-size:26px}} 
</style>`);
write(dir+'index.html',page);
