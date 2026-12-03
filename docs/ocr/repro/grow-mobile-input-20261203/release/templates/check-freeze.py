"""Verify all public candidate/runner files and the two original game files, without starting a game."""
import argparse
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess
import sys

def digest(data): return hashlib.sha256(data).hexdigest()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--game-src',type=Path,required=True)
    args=parser.parse_args()
    base=Path(__file__).resolve().parent.parent
    meta=json.loads((base/'freeze.json').read_text())
    for rel,expected in meta['publicDependenciesSha256'].items():
        path=(base/rel).resolve()
        if not path.is_relative_to(base) or digest(path.read_bytes())!=expected:
            raise ValueError('Public dependency mismatch: '+rel)
    for edition,original in meta['originalGames'].items():
        data=(args.game_src/Path(original['path']).name).read_bytes()
        if digest(data)!=original['sha256'] or hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()!=original['gitBlob']:
            raise ValueError('Archived game mismatch: '+edition)
    with TemporaryDirectory() as temp:
        built=Path(temp)/'rebuilt.html'
        subprocess.run([sys.executable,str(base/'verify/build.py'),str(base/'planner.js'),meta['strategyOption'],str(built)],check=True)
        stored=base/Path(meta['candidatePath']).name
        if stored.read_bytes()!=built.read_bytes() or digest(built.read_bytes())!=meta['candidateSha256']:
            raise ValueError('Rebuilt candidate differs from freeze')
    print(json.dumps({'candidate':meta['candidate'],'sha256':meta['candidateSha256'],
                      'publicFiles':len(meta['publicDependenciesSha256']),'verifiedGames':list(meta['originalGames']),'starts':0}))
if __name__=='__main__':main()
