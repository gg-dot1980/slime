"""Read public summaries or local JSONL without counting the last HUD as a win."""
import json,sys,re,collections
def result(row):
 title=row['settlement']
 if not re.search(r'成功過關|you win',title,re.I):return 'timeout' if title=='cutoff' and row['clock']<'02:30' else 'unknown' if title=='cutoff' else 'loss'
 m=re.search(r'(\d+):(\d+)',row['description'])
 if not m or '200' not in row['description']:return 'unknown'
 seconds=int(m[1])*60+int(m[2])
 return 'win' if seconds<150 else 'boundary' if seconds==150 else 'late'
if __name__=='__main__':
 rows=[json.loads(s) for s in open(sys.argv[1]) if s.strip()]
 for version in sorted(set(r['version'] for r in rows)):
  group=[r for r in rows if r['version']==version]
  assert len({r['trial'] for r in group})==len(group)
  print(version,len(group),dict(collections.Counter(map(result,group))))
