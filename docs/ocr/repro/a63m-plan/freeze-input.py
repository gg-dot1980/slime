from run import D,sha,game,V,json,Path
import hashlib
r=json.loads((D/'pairs-summary.json').read_text())
assert r['freeze'] and r['preferred']
cfg=json.loads((D/'protocol.json').read_text())
assert all(sha(game(v))==cfg['games'][v] for v in V)
assert sha(Path('src/ocr-a63m/index.html').read_text())==cfg['controller']
files=['adoption.py','pairs.py','relay.js','pairs-public.json','pairs-summary.json','diagnostic.js','run.py','engine.js','virtual-touch.js','collect.py','encounters.js']
lock=dict(status='diagnostic only',browser=r['browser'],controller=cfg['controller'],games=cfg['games'],viewport={'desktop':[2560,1440,2250,1308,1],'mobile':[402,753,384,467,1]},selectedTouch=r['preferred'],real='CDP, one foreground context, one worker; 100 ms target; do not reuse for formal acceptance without independent audit',virtual='60 Hz physics, 10 Hz control. The virtual joystick models final combined state, not gesture delivery.',digests={f:hashlib.sha256((D/f).read_bytes()).hexdigest() for f in files})
(D/'environment.lock').write_text(json.dumps(lock,indent=2)+'\n')
