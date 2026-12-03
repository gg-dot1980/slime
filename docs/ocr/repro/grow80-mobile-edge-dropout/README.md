# 手機 v2.22 畫面風險觀測中斷

Grow80 的 v2.22 自然探索有三局死亡。這個研究版本只更改既有邊緣追蹤器輸出風險的條件。如果這一幀仍看得見足以威脅玩家的局部紅色 NPC，就用目前的觀測決策。當局部大型紅色 NPC 全部消失時，才允許已連續辨認的邊緣位置暫時影響避讓。位置配對、追蹤時限、v2.13 控制器與原版遊戲沿用原設定。

八個合成案例包含另一側仍有大型紅色 NPC，以及另一側只剩小型 NPC 的對照。正式自然開局為零。下一項檢查是比較凍結原版與此候選的勝局數。

在專案根目錄重建並執行測試：

```sh
d=docs/ocr/repro/grow80-mobile-edge-dropout
python3 "$d/build.py" docs/ocr/repro/grow-mobile-research/grow80/planner.js /tmp/grow80-edge-dropout.js
node "$d/check.cjs"
```

[上一版邊緣追蹤器](../grow80-mobile-edge-memory/) · [Grow80 自然逐局核對](../grow80-mobile-natural-20261204/review/)
