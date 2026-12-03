# Grow81 桌機轉向位移

Grow79 在 v2.13 勝 20/30，v2.22 勝 12/30。兩版各有一局中斷，已保留原名額。[獨立核對](https://github.com/gg-dot1980/slime/blob/32cde4ba2a973ebb6dfbd2da3919292becd25b69/docs/ocr/repro/ocr4-grow79-qhd-20261204/FINAL.md)

Grow81 只修改 v2.22，每個規劃步以六個 60 Hz 移動步估算轉向位移。五個合成案例有四個修正了逃離判斷，最後一例仍高估安全間距。兩個鏡像案例與威脅的最小中心距離各增加 18.02 單位。v2.13 對照輸出一致。凍結時自然開局為零。[反例與實驗](../../grow79-turn-distance/)

從儲存庫根目錄重建並檢查：

```sh
d=docs/ocr/repro/grow-mobile-research
e=docs/ocr/repro/grow79-turn-distance
p="$d/grow79/ocr-grow79.html"
python3 "$d/grow81/build.py" "$p" "$e/build.py" /tmp/grow81.html
cmp "$d/grow81/ocr-grow81.html" /tmp/grow81.html
node "$e/check.cjs" "$p" /tmp/grow81.html
```
