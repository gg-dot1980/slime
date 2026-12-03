"""Rebuild the Grow81 page from the pinned Grow79 turn-distance experiment."""
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile

parent, experiment, output = map(Path, sys.argv[1:])
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

if sha(parent) != 'ee256e3f18077da84b7656ad3ace874daa943129e691b5309ceb96b8ccf27f6d':
    raise ValueError("Wrong Grow79 source")
if sha(experiment) != 'a67465cc206f0aa128c75f606497fba5ac92a3f3be790cd555303acf38b37d1d':
    raise ValueError("Wrong turning-distance experiment")
with tempfile.TemporaryDirectory() as work:
    draft = Path(work) / 'page.html'
    subprocess.run([sys.executable, str(experiment), str(parent), str(draft)], check=True)
    page = draft.read_text()
for old, new in (
    ('Grow79 · 紅點與可見體型配對', 'Grow81 · 轉向位移'),
    ('Grow79 · v2.22 紅點與可見體型配對', 'Grow81 · v2.22 轉向位移'),
    ('桌機 v2.22 用可見體型核對小地圖紅點對應的 NPC。', '桌機 v2.22 以六個 60 Hz 移動步估算每段轉向位移。'),
    ('OCR Grow 79', 'OCR Grow 81'),
    ('Grow79 候選', 'Grow81 候選')
):
    if old not in page:
        raise ValueError('Parent display text changed')
    page=page.replace(old,new)
output.write_text(page)
