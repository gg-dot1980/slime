"""Integrate a frozen public mobile research candidate into an explicitly supplied Sites checkout."""
import argparse
import hashlib
import json
from pathlib import Path
import re

def change_once(source, original, replacement):
    if replacement in source:return source
    if source.count(original)!=1:raise ValueError('Sites source changed at '+original[:100])
    return source.replace(original,replacement,1)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--site',type=Path,required=True);p.add_argument('--release-dir',type=Path,required=True)
    p.add_argument('--source-ref',required=True);p.add_argument('--report-ref');p.add_argument('--note',required=True)
    a=p.parse_args();f=json.loads((a.release_dir/'freeze.json').read_text())
    for ref in [a.source_ref,a.report_ref or a.source_ref]:
        if not re.fullmatch('[0-9a-f]{40}',ref):p.error('Use immutable Git commit SHAs')
    name=f['candidate'];ident=f['strategyOption']
    if not re.fullmatch(r'grow[1-9]\d*',name) or ident!='grow-'+name[4:]:p.error('Expected standalone grow-N identity')
    raw=(a.release_dir/Path(f['candidatePath']).name).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=f['candidateSha256']:p.error('Candidate digest mismatch')
    if (f'<select id="strategy"><option value="{ident}"'.encode() not in raw
            or b'name="ocr-mobile-controller" content="analog-joystick"' not in raw):p.error('Missing native menu contract')
    base=a.site;builder=base/'scripts/ocr-gui-design.mjs';runtime=base/'src/ocr-gui-design/runtime.js';worker=base/'src/worker.js'
    catalog=base/'src/ocr-gui-design/research.json';cd=catalog.read_text()
    parsed=json.loads(cd)
    record={'id':ident,'title':f['strategy'],'report':'grow-mobile-research/'+name+'/README.md','research':True,'strategyOption':ident,'reportRef':a.report_ref or a.source_ref,'sourceRef':a.source_ref,'sourcePath':f['candidatePath'],'hash':f['candidateSha256'],'note':a.note}
    # Preserve the catalog's compact one-row-per-release formatting and history.
    matches=[z for z in parsed['records'] if z['id']==ident]
    if matches and matches!=[record]:raise ValueError('Existing release identity or evidence differs')
    if not matches:
        catLines=cd.splitlines(keepends=True);ages=[i for i,l in enumerate(catLines) if re.match(r'\s*\{"id":"grow-\d+"',l)]
        if not ages:raise ValueError('Cannot locate research record list')
        catLines.insert(ages[-1]+1,'    '+json.dumps(record,ensure_ascii=False,separators=(',',':'))+',\n');cd=''.join(catLines)
    if record not in json.loads(cd)['records']:raise ValueError('Failed catalog insertion')
    b=change_once(builder.read_text(),"entry.strategyValue = 'grow-23';","entry.strategyValue = record.strategyOption || 'grow-23';")
    b=change_once(b,'if (isGrow && isResearch) {','if (isGrow && isResearch && entry.strategyValue !== entry.id) {')
    b=change_once(b,"const sourceBase = record.sourceRef ? base.replace(refs[family], record.sourceRef) : base;","const sourceBase = record.sourceRef ? 'https://github.com/gg-dot1980/slime/blob/' + record.sourceRef + '/' : base;")
    rt=change_once(runtime.read_text(),"    const id = session.family.id;\n    const ended =", """    const id = session.family.id;
    if (session.doc.querySelector('meta[name="ocr-mobile-controller"]')) {
      const native = session.doc.defaultView.ocrLabStatus();
      if (native.active) { status('running', '執行中', hint); return; }
      const complete = hint === '本局已結束', paused = hint === '已暫停';
      session.running = false;
      session.stopped = true;
      finishRecord(session, complete ? '控制器回報本局結束' : hint);
      status(complete || paused ? 'stopped' : 'error', complete ? '本局結束' : paused ? '已停止' : '控制中止', hint);
      return;
    }
    const ended =""")
    rt=change_once(rt,'    direction(session.keys);',"""    if (doc.querySelector('meta[name="ocr-mobile-controller"]')) {
      const {x, y} = doc.defaultView.ocrLabStatus().command;
      const controls = new Set();
      if (x || y) {
        const angle = Math.round(Math.atan2(y, x) * 4 / Math.PI) * Math.PI / 4;
        if (Math.abs(Math.cos(angle)) > .4) controls.add(x > 0 ? 'ArrowRight' : 'ArrowLeft');
        if (Math.abs(Math.sin(angle)) > .4) controls.add(y > 0 ? 'ArrowDown' : 'ArrowUp');
      }
      direction(controls, '搖桿回中');
    } else direction(session.keys);""")
    rt=change_once(rt,'variants.filter(option => option.value !== session.family.defaultStrategy);','variants.filter(option => option.value !== session.family.defaultStrategy && option.value !== session.release?.id);')
    wr=change_once(worker.read_text(),'if(Object.hasOwn(GAMES,version))return new Response(playerGame',"""if(Object.hasOwn(GAMES,version) && url.searchParams.get('ocr-practice') === '1') {
  return new Response(request.method === 'HEAD' ? null : GAMES[version], {headers: {
    'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
    'Content-Security-Policy':"connect-src 'none'",'X-Robots-Tag':'noindex'
  }});
}
if(Object.hasOwn(GAMES,version))return new Response(playerGame""")
    dest=base/'src'/('ocr-'+name+'.html')
    if dest.exists() and dest.read_bytes()!=raw:raise ValueError('Refusing to replace a different integrated candidate')
    for path,data in ((builder,b),(runtime,rt),(worker,wr),(catalog,cd)):
        if path.read_text()!=data:path.write_text(data)
    if not dest.exists():dest.write_bytes(raw)
    print(f'Prepared /ocr-all/{name} and the two research selectors. Run node scripts/build.mjs in this checkout.')

if __name__=='__main__':
    main()
