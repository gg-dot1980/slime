from pathlib import Path
import json,re
D=Path(__file__).resolve().parent
p=Path('src/ocr-a63m/OCR4-Experiment-Plan.html')
s=p.read_text()
result=json.loads((D/'pairs-summary.json').read_text())
adopt=json.loads((D/'adopt-summary.json').read_text())
read=lambda name:json.loads((D/name).read_text()) if (D/name).exists() else []
data=dict(pairs=result,adoption=adopt,baseline=read('baseline-summary.json'),factorial=read('factorial-summary.json'))
payload=json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')
section="""<!--rt-start--><section id="paired"><h2>四路配對實測</h2>
<div class="paper"><span class="tag">10–12　／　Chromium 直向觸控模擬與桌機</span>
<h3 id="rtTitle"></h3><p id="rtText"></p>
<label>遊戲版本　<select id="rtSelect"><option value="all">合併查看</option><option>v2.13</option><option>v2.22</option></select></label>
<div class="scroll"><table><thead><tr><th>操作</th><th>局數</th><th>60 秒平均體型¹</th><th>死亡</th><th>最低倍速</th><th>送達 p95²</th><th>採用 p95²</th><th>最高過期率</th></tr></thead><tbody id="rtRows"></tbody></table></div>
<p>¹ 死亡記 0，成功封頂 200。每版只有 4 個種子，局面會因操作與真實時鐘而分歧。² 每局第 95 百分位數再取中位數，單位為毫秒。送達計入取樣與傳送往返，採用從擷取起算至第一個方向、加速皆吻合的物理更新。兩者的起算時間不同。</p>
<h3>相同種子的體型差</h3><div class="scroll"><table><thead><tr><th>版本</th><th>操作差異</th><th>平均差</th><th>正向</th><th>逐種子差</th></tr></thead><tbody id="rtDelta"></tbody></table></div>
<details><summary>如何解讀這批結果</summary><p>用同一套 A63M 進行 32 局實時診斷，每局只開一個前景頁，辨識與策略移到獨立執行緒。大、小畫布鍵盤差還包含負載差異。觸控模擬無法推估 iPhone 實機成績。這些都是開發局。</p><p id="rtInput"></p></details>
<p><a href="https://github.com/gg-dot1980/slime/blob/ocr/docs/ocr/repro/a63m-plan/input-pairs.csv">32 局逐筆資料 ↗</a>　<a href="https://github.com/gg-dot1980/slime/blob/ocr/docs/ocr/repro/a63m-plan/paired-protocol.md">量測方法 ↗</a></p></div>
<div class="paper" id="detSection" hidden style="margin-top:16px"><h3>四版 150 秒配對基準</h3><p>每組 6 對虛擬時鐘試驗，分別開啟與關閉 A63M 額外避險。手機欄使用虛擬搖桿，未計真實送達延遲。命中為主畫面曾配對成功的主要獵物數。</p><div class="scroll"><table><thead><tr><th>版本</th><th>環境</th><th>避險</th><th>成功</th><th>死亡</th><th>平均體型¹</th><th>命中 / 入鏡</th><th>5 秒吞食 / 有效近距離</th></tr></thead><tbody id="detRows"></tbody></table></div></div>
</section>
<script type="application/json" id="pairEvidence">PAYLOAD</script>
<script>
(()=>{
 const el=k=>document.getElementById(k), {pairs:p,adoption:a,baseline:b}=JSON.parse(el('pairEvidence').textContent);
 const names={wide:'大畫布鍵盤',narrow:'小畫布鍵盤',batch:'合併雙指',serial:'逐指觸控'};
 function add(id,cells){const r=el(id).insertRow();for(const x of cells)r.insertCell().textContent=x}
 el('rtTitle').textContent=p.freeze?'32 局完成，輸入與效能符合診斷門檻':'32 局完成，仍需檢查 '+p.failed.length+' 局';
 el('rtText').textContent='共 '+p.total.toLocaleString('zh-TW')+' 次決策。'+(p.preferred?'符合門檻的觸控路徑中，'+names[p.preferred]+' 的送達 p95 中位數較低。':'觸控路徑尚待驗證。')+'單局低於 0.90 倍速、過期率或未配對率超過 1% 均另查。';
 el('rtInput').textContent='隔離測試另有 '+a.reduce((s,x)=>s+x.received,0)+' / 800 次指令在兩個物理更新幀內採用。暫停、失焦及放開後均已清除操作。';
 const show=()=>{
  const v=el('rtSelect').value;el('rtRows').replaceChildren();el('rtDelta').replaceChildren();
  for(const r of p.groups.filter(x=>x.version===v))add('rtRows',[names[r.kind],r.n,r.score.toFixed(2),r.dead,r.minRatio.toFixed(3),r.p95.toFixed(1),r.apply.toFixed(1),(r.worstLate*100).toFixed(2)+'%']);
  for(const r of p.pairs.filter(x=>v==='all'||x.version===v))add('rtDelta',[r.version,r.contrast.split('-').map(k=>names[k]).join(' − '),r.mean.toFixed(2),r.positive+'/4',r.delta.map(x=>x.toFixed(1)).join('、')]);
 };
 show();el('rtSelect').onchange=show;
 if(b.length){el('detSection').hidden=false;for(const r of b)add('detRows',[r.version,r.view==='Q'?'桌機':'手機',r.arm==='base'?'開':'關',r.wins+'/6',r.deaths,r.avg.toFixed(1),r.hit+' / '+r.visible,r.eaten5+' / '+(r.within300-r.censored)])}
})();
</script><!--rt-end-->""".replace('PAYLOAD',payload)
s=re.sub('<!--rt-start-->.*?<!--rt-end-->','',s,flags=re.S)
s=s.replace('<main>','<main>'+section).replace('<a href="#lab">實測</a>','<a href="#paired">配對實測</a><a href="#lab">預試</a>')
s=s.replace('目前進度與實測證據','前期預試與實測證據').replace('下一步先確認輸入採用與前景效能，再做 60 秒四路配對。','後續 60 秒配對結果已另列於頁首。').replace('量到處理器收件，角色移動仍需另驗。','早期只驗收件，後續另驗速度與物理採用。')
p.write_text(s)
