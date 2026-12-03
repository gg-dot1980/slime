# Grow81 桌機 v2.22 轉向期間的最小間距

Grow81 以六個原生 60 Hz 移動步估算每 100 ms 的位移，但只在每段末端檢查與危險 NPC 的距離。[上次實驗](../grow79-turn-distance/)留下的距離 243 案例中，玩家正在轉向，段末估算為 14.18，而逐幀最小值為 13.10，跨過了 14 單位的避讓門檻。

本實驗只在 v2.22 硬威脅的路徑安全檢查加入每段中點。中點取玩家第三個 60 Hz 更新的位置，移動威脅亦取同一時刻。段末間距、路徑收益、風險扣分、食物及獵物預測沿用 Grow81。

在初始距離 235 至 250 的 16 個合成案例中，只有距離 243 的逃離判斷改變。全部 16 例的最小間距與 60 Hz 逐幀參考一致，v2.13 的完整輸出與父版相同。這組案例使用靜止威脅，不能代表所有移動交會或自然局勝率。Grow81 正式批次繼續使用原凍結程式，本實驗自然開局為零。

在儲存庫根目錄執行：

```sh
d=docs/ocr/repro/grow81-midstep-clearance
p=docs/ocr/repro/grow-mobile-research/grow81/ocr-grow81.html
python3 "$d/build.py" "$p" /tmp/grow81-midstep.html
node "$d/check.cjs" "$p" /tmp/grow81-midstep.html
```
