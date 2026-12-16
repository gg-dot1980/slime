"""Embed sanitized diagnostic results in the standalone interactive plan."""
from analyze import D,save,json,Path
import re,sys
p=Path('src/ocr-a63m/OCR4-Experiment-Plan.html')
data=json.loads((D/'progress.json').read_text())
def load(name):
 rows=[json.loads(x) for x in Path(name).read_text().splitlines()]
 assert len(rows)==4
 return [{k:v for k,v in r.items() if k!='events'} for r in rows]
a,b=load(sys.argv[1]),load(sys.argv[2])
save('performance.json',dict(concurrent=a,isolated=b))
data['pilot']=b
data['message']='兩個避險改動均未達晉級條件。保留現有 A63M，先查窄視野下接近與吞食獵物的損失。' if not any(x['screen'] for x in data['candidates'].values()) else '初篩有正向候選，須完成前置測試後再複驗。'
data['performance']='大畫布並行測試時為 %.2f 倍速，單獨執行時為 %.2f 倍速。四路單獨執行中有 %d 路未達 0.90 倍速或過期比例超過 1%%。'%(a[0]['ratio'],b[0]['ratio'],sum(r['ratio']<.9 or r['late']>.01 for r in b))
p.write_text(re.sub(r'(<script id="evidence63" type="application/json">).*?</script>',lambda m:m[1]+json.dumps(data,ensure_ascii=False).replace('<','\\u003c')+'</script>',p.read_text(),flags=re.S))
print(data['performance'],data['message'],data['brier'])
(D/'decision-02.md').write_text('# 分支預試與送測決定\n\n'+data['message']+'\n\n'+data['performance']+'\n\n'+''.join(f"- {k} 平均差 {v['pooled']['mean']:+.4f}，改善 {v['pooled']['positive']}/8。相對基準有 {v['changed']}/31 條軌跡摘要不同。\n" for k,v in data['candidates'].items())+'\n第 30 秒兩版各 8 組，第 90 秒 v2.13 有 8 組、v2.22 有 7 組。1 組提前死亡不補抽，該種子只採第 30 秒。兩個時點先按種子平均，再等權合併版本。完整分版、死亡數與重抽區間見 progress.json。此為預試，未通過前置條件，不得進入留出或正式驗收。\n')
