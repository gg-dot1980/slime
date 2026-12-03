"""Bound the credited value of a prey contact beyond the simulated path."""
from pathlib import Path
from hashlib import sha256
import sys
base=Path(sys.argv[1]).read_bytes()
assert sha256(base).hexdigest()=='1c9dea6bfea6f0e8efbe428a81d630f84c1a4889cd8ab52b4e7d44b278bb236d'
s=base.decode()
old='        if(value>continuation){continuation=value;follow=o;}'
assert s.count(old)==1
s=s.replace(old,'''        // An uncaptured prey can only be eaten after the simulated window.
        const credited=Math.min(value,o.gain*Math.exp(-.35*(window+wait)));
        if(credited>continuation){continuation=credited;follow=o;}''')
Path(sys.argv[2]).write_text(s)
