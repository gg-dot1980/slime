# Grow78 桌機控制器

Grow77 的 v2.22 有兩局在截止時仍朝可見獵物攔截。本版將這個評分項目中的玩家與獵物位置對齊到同一個 2.2 秒終點。四個移動案例的終點距離皆縮短。v2.13 對照與靜止目標對照均逐欄一致。凍結時正式開局為零。

[補丁、失敗名額與測例](../../grow77-desktop-approach-clock/) · [父版 23/30、8/30 的桌機終局](https://github.com/gg-dot1980/slime/blob/1565e0d89903955cc80bca994824bdd076b2930d/docs/ocr/repro/ocr4-grow77-qhd-20261203/FINAL.md)

```sh
root=docs/ocr/repro/grow-mobile-research
trial=docs/ocr/repro/grow77-desktop-approach-clock
python "$root/grow78/build.py" "$root/grow77/ocr-grow77.html" "$trial/approach-clock.patch" /tmp/grow78-rebuilt.html
cmp /tmp/grow78-rebuilt.html "$root/grow78/ocr-grow78.html"
node "$trial/check.cjs" "$root/grow77/ocr-grow77.html" "$root/grow78/ocr-grow78.html"
```
