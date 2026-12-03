# v2.22 桌機移動獵物的接近距離

Grow77 的第 18、48 個名額到 150 遊戲秒仍未過關。末次畫面分別顯示體型 169、145，控制器均以攔截獵物為目標。這兩筆取樣沒有保存該獵物的軌跡，無法判定逾時原因。[原帳](https://github.com/gg-dot1980/slime/tree/16b445bfa27045019cd67140d4173fd80cf61bcb/docs/ocr/repro/ocr4-grow77-qhd-20261203)

在 v2.22 的 planHunt47，控制器以 22 步、每步 0.1 秒預測玩家終點，卻用 1.4 秒預測獵物終點來評分。這個補丁讓同一項接近距離評分使用同一預測時間。輸入只取控制器已有的可見位置及估計速度。每步的吞食、避險和實際輸入沿用凍結碼。

| 合成獵物位置 | 估計速度 | 原路徑終點距離 | 修改後終點距離 |
|---|---|---:|---:|
| 450, 0 | 40, 120 | 280.22 | 264.67 |
| 460, 60 | 60, 110 | 345.86 | 328.52 |
| 460, −60 | 60, 100 | 280.57 | 275.13 |
| 350, −110 | 100, 120 | 259.19 | 252.35 |

以上均以同一個 2.2 秒終點重算。兩個 v2.22 靜止目標與三個 v2.13 對照的決策逐欄一致。四個移動目標案例都只測終點距離，沒有任何自然開局或吞食紀錄。是否改善過關率仍待另行凍結、登記並實測。

在研究分支的儲存庫根目錄可執行下列命令。

```sh
d=docs/ocr/repro/grow77-desktop-approach-clock
base=docs/ocr/repro/grow-mobile-research/grow77/ocr-grow77.html
patch -o /tmp/grow77-approach-clock.html "$base" < "$d/approach-clock.patch"
node "$d/check.cjs" "$base" /tmp/grow77-approach-clock.html
```
