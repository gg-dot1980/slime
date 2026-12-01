"""Extract the rendered minimap crop from each saved post-60 arena frame."""
import json
import struct
import sys
from pathlib import Path
from PIL import Image

trace=Path(sys.argv[1])
samples=json.loads(trace.read_text())['samples']
for i,s in enumerate(samples):
    if s['size']<60: continue
    with Image.open(trace.parent/trace.stem/(str(i)+'.png')) as im:
        assert im.size==(384,467)
        crop=im.crop((269,70,369,140)).convert('RGBA')
        sys.stdout.buffer.write(struct.pack('<dd',s['at'],s['size'])+crop.tobytes())
