"""Read only eligible archived stills, in frame order, for the offline detector."""
import base64
from io import BytesIO
import json
from pathlib import Path, PurePosixPath
import sys
from zipfile import ZipFile
from PIL import Image


def main(archive, member):
    with ZipFile(archive) as z:
        with z.open(member) as stream:
            rows = [json.loads(line) for line in stream]
        files = set(z.namelist())
        directory = PurePosixPath(member).parent
        for row in rows:
            png = None
            # A right-edge body with a radius of at most 90 has recorded centroid
            # past x=55, even if a wide portion of the body is cut off.
            if row.get('frame') and 50 <= (row.get('hud') or 0) <= 105 and any(
                o.get('npc') and o['x'] > 55 and 15 <= o.get('visualR', o['r']) <= 95
                for o in row['objects']
            ):
                filename = str(directory/'frames'/Path(row['frame']).name)
                if filename in files:
                    with Image.open(BytesIO(z.read(filename))) as image:
                        if image.size == (384, 467):
                            png = base64.b64encode(image.convert('RGBA').tobytes()).decode()
            print(json.dumps({'row':row,'pixels':png},separators=(',', ':')))


if __name__ == '__main__':
    main(*sys.argv[1:])
