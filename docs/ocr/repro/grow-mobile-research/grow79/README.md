# Grow79 桌機研究候選

Grow78 桌機第 46 個名額核對時，v2.13 已有 15 勝／22 有效局，另 1 局中斷。v2.22 為 7 勝／23 有效局，即使後七局全勝也僅 14/30。原批次仍須完成兩版各 30 有效局。[Grow78 逐局證據](https://github.com/gg-dot1980/slime/tree/ad7c1013561df9ce7ee99cd484dd19a19f06b678/docs/ocr/repro/ocr4-grow78-qhd-20261203)

Grow78 第 18 局估計安全間距 611，隨後死亡。終局沒有逐物體座標，無法判定實際死因。合成測例則確認紅點會被配給有可見標籤、輪廓完整且體型上界太小的 NPC。Grow79 只改 v2.22 的紅點配對資格。現有的未配對紅點避險邏輯仍會處理剩餘的紅點。這三個合成場景的最近距離各增加約 81 世界單位；無紅點、大小相容、截斷、不可靠輪廓與 v2.13 對照共五個，新舊輸出一致。[反例及重現程式](../../grow78-red-association/)

凍結時桌機自然開局為零。桌機採 QHD 外窗 2560×1440，畫布 2250×1308、DPR 1、同源原遊戲與方向鍵及空白鍵。每版 30 個有效局、至少 15 勝，150 遊戲秒內體型達 200 且有可見成功結算。手機探索與確認另行計分。原批次結案並完成事前登記後，才能啟動此候選的自然驗收。

從儲存庫根目錄執行以下命令可重建凍結頁並核對合成場景。

```sh
repro=docs/ocr/repro
base="$repro/grow-mobile-research/grow78/ocr-grow78.html"
exp="$repro/grow78-red-association"
candidate="$repro/grow-mobile-research/grow79"
python "$candidate/build.py" "$base" "$exp/build.py" /tmp/grow79-rebuilt.html
cmp "$candidate/ocr-grow79.html" /tmp/grow79-rebuilt.html
node "$exp/check.cjs" "$base" /tmp/grow79-rebuilt.html
```
