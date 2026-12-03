"""Apply the reviewed scoring change to the immutable Grow77 HTML."""
import hashlib
from pathlib import Path
import subprocess
import sys
parent, patch, out = map(Path, sys.argv[1:])
assert hashlib.sha256(parent.read_bytes()).hexdigest() == 'dc560eb74a13931bed971b7afc5ed88098dd4245835e8d9365ce0405f294456e'
source = subprocess.check_output(['patch','--batch','--silent','-o','-',str(parent),str(patch)]).decode()
labels = {
    'Grow77 · NPC 吞食後避讓': 'Grow78 · 移動獵物接近距離',
    'Grow77 · v2.22 NPC 吞食後避讓': 'Grow78 · v2.22 移動獵物接近距離',
    '桌機 v2.22 體型達 186 且沒有可攔截 NPC 時，瞄準同屏、可達且超出短程規劃範圍的多粒食物路線。': '桌機 v2.22 使用同一個 2.2 秒終點預估玩家與移動獵物的接近距離。',
}
for old, new in labels.items():
    assert old in source
    source = source.replace(old,new)
out.write_text(source)
