"""Render finite, known-radius edge controls with the original game's sprite drawing functions."""
from pathlib import Path
import json,sys
from playwright.sync_api import sync_playwright

here=Path(__file__).resolve().parent
function="""cfg=>{
const {vw,vh,dpr}=cfg, cam={x:0,y:0},player={r:80},t=x=>x;
const source=document.createElement('canvas'), canvas=document.createElement('canvas');
document.body.replaceChildren(source);source.style.width=vw+'px';source.style.height=vh+'px';
source.width=Math.round(vw*dpr);source.height=Math.round(vh*dpr);
const ctx=source.getContext('2d'), read=canvas.getContext('2d',{willReadFrequently:true});
GAME
const classify=(function(){
 const out=canvas, ctx=read, timing={capture(){}},runStrategy='grow-23',runGameVersion='v2.22';
 CORE
 return (time,r)=>{imageState=null; const a=readImage(source,r,time);
 return a.objects.filter(o=>o.entryFit71).map(o=>[o.x,o.y,o.r,o.maskUpper70]);};
})();
const counts={};
for(const r of [42,54,75,80,96,120])for(const edge of ['top','bottom','left','right','corner'])
for(const fraction of [.35,.67,.88])for(const shape of [.84,1.10]){
 const near=r*fraction, x=edge==='left'||edge==='corner'?near:edge==='right'?vw-near:vw/2;
 const y=edge==='top'||edge==='corner'?near:edge==='bottom'?vh-near:vh*.61;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#192a30';ctx.fillRect(0,0,vw,vh);
 drawSlime({x,y,r,phase:.7,color:[91,156,128],wobble:shape,name:'QQ'});
 const q=classify(1000,player.r);const key=edge==='corner'?'corner':r*1.08>80?'notEdible':'edible';
 const group=counts[key]??={frames:0,accepted:0,unsafe:0,maxAbsRadiusError:0};
 group.frames++;group.accepted+=!!q.length;group.unsafe+=q.length>0 && r*1.08>80;
 for(const o of q)group.maxAbsRadiusError=Math.max(group.maxAbsRadiusError,Math.abs(o[2]-r));
}
return counts;
}"""
if __name__=='__main__':
    game=Path(sys.argv[2]).read_text()
    funcs=next(s for s in game.splitlines() if s.startswith('function css('))+'\n'+game[game.index('function blob('):game.index('function draw(){')]
    source=(here/'ocr-grow71.html').read_text()
    core=source[source.index('function isPlayerComponent('):source.index('let totals46=')]
    with sync_playwright() as pw:
        br=pw.chromium.launch(executable_path=str(Path(sys.argv[1]).resolve()))
        result={}
        for w,h,dpr in [(384,467,1),(402,618,1.25)]:
            with br.new_context(viewport={'width':w,'height':h},has_touch=True,device_scale_factor=3 if w==402 else 1) as context:
                page=context.new_page()
                result[str(w)]=page.evaluate(function.replace('GAME',funcs).replace('CORE',core),{'vw':w,'vh':h,'dpr':dpr})
                g=result[str(w)]
                assert g['edible']['accepted'] and not any(v['unsafe'] for v in g.values())
                # A corner placement parameter can still touch only one actual pixel edge at small wobble.
        print(json.dumps(result,indent=2))
