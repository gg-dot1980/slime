# Grow80 手機 v2.22 畫面邊緣危險追蹤實驗

Grow80 手機自然探索 v2.22 有三局死亡、一局到達時限。這份實驗只測一個問題：大型 NPC 在畫面邊緣連續出現、隨後暫時被遮擋時，短暫保留其位置能否降低死亡。原控制器下一次決策使用當下辨識到的風險，此實驗會另外保留符合條件的近期觀測。輸入為可見畫布和 HUD。

觸發需要至少三幀近似的畫面邊緣觀測，橫跨至少 150 ms。未重新辨識時最多保留 850 ms。現有危險觀測已涵蓋該位置時不新增風險，同一位置重新辨認為安全 NPC 時即取消。中央和單幀情境沿用原判斷。v2.13 仍使用凍結的 Grow80 控制器。

在儲存庫根目錄可重建實驗控制器並執行六個合成情境。此研究入口尚無正式自然開局。

```sh
d=docs/ocr/repro/grow80-mobile-edge-memory
python3 "$d/build.py" docs/ocr/repro/grow-mobile-research/grow80/planner.js /tmp/grow80-edge-memory.js
node "$d/check.cjs"
```

[Grow80 原始候選與原版遊戲指紋](../grow-mobile-research/grow80/) · [原八局自然探索與獨立核對](../grow80-mobile-natural-20261204/review/)
