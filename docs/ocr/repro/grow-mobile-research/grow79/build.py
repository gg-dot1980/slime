"""Rebuild the published Grow79 page from the pinned Grow78 red-marker experiment."""
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile

parent, experiment, output = map(Path, sys.argv[1:])
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

if sha(parent) != '6891782e4a82cabe620d93c4e05e4805673791a22e77cda8d9220c2d941f154f':
    raise ValueError("Wrong Grow78 source")
if sha(experiment) != '9ec922b75c022ce309bdf3b159b753c7258dcf8651e7ffaa9ce7eed55ad00a8c':
    raise ValueError("Wrong red-marker experiment")
with tempfile.TemporaryDirectory() as work:
    draft = Path(work) / 'page.html'
    subprocess.run([sys.executable, str(experiment), str(parent), str(draft)], check=True)
    page = draft.read_text()
for old, new in (
    ('Grow78 · 移動獵物接近距離', 'Grow79 · 紅點與可見體型配對'),
    ('Grow78 · v2.22 移動獵物接近距離', 'Grow79 · v2.22 紅點與可見體型配對'),
    ('桌機 v2.22 使用同一個 2.2 秒終點預估玩家與移動獵物的接近距離。', '桌機 v2.22 用可見體型核對小地圖紅點對應的 NPC。'),
    ('OCR Grow 75', 'OCR Grow 79'),
    ('Grow75 候選', 'Grow79 候選')
):
    if old not in page:
        raise ValueError("Parent display text changed")
    page = page.replace(old, new)
output.write_text(page)
