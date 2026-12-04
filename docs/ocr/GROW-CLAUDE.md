# Grow 與 Claude 的策略和測試結果

**要重跑有獨立確認資料的寬畫面策略，可從 Grow46 開始。** 它在 v2.13 的確認局限時過關 10/12，v2.22 為 4/12，距離兩版各 6/12 的預定門檻還差兩場 v2.22 勝局。最新的 Grow49 針對畫面邊緣的大型 NPC 修正中心位置，探索成績是 4/4、1/4，兩版確認均未啟動。Claude 分支最新測到 Claude26，研究基準仍是 Claude22。[Grow46 確認](https://github.com/gg-dot1980/slime/blob/47d1495979dcf304e2d45c12f356f569040c9e94/docs/ocr/repro/grow-46-public/results/README.md) · [Grow49 封帳](https://github.com/gg-dot1980/slime/blob/0ec23d98966f04e88aa9c54ec1c5a409597669e9/docs/ocr/repro/grow-49-public/results/natural.md) · [Claude26 判定](https://github.com/gg-dot1980/slime/blob/80b1f7922aef468cfa131da23d22f87dc104d280/docs/ocr/repro/phase2-claude26/README.md)

## Grow 的原生 QHD 測試

每一格都是「150 遊戲秒內過關／有效結算」，以原遊戲顯示體型已達 200 的成功結算為準。死亡與截止都算有效局。各批使用 2560×1440 外窗、2250×1308 遊戲畫布、DPR 1。每版四次自然開局，兩版都至少兩勝才另開每版十二局確認。每個候選自行開新局，因此同列適合查兩版表現，跨列差額則包含開局隨機差異。[測試條件與分母](https://github.com/gg-dot1980/slime/blob/47d1495979dcf304e2d45c12f356f569040c9e94/docs/ocr/repro/grow-46-public/results/README.md)

| 策略與階段 | v2.13 | v2.22 | 調整與觀察 |
|---|---:|---:|---|
| Grow38 探索 | 4/4 | 0/4 | 桌機寬視野的比較基準 |
| Grow44 探索 | 2/4 | 0/4 | v2.22 提高兩秒內可接觸獵物的評分 |
| Grow45 探索 | 4/4 | 1/4 | v2.22 換用 Grow15 規劃器 |
| Grow46 探索 | 4/4 | 3/4 | v2.22 持續追逐卻沒有接近時，降低轉向後的預期成長 |
| **Grow46 獨立確認** | **10/12** | **4/12** | v2.22 其餘八局皆死亡 |
| Grow47 探索 | 4/4 | 1/4 | v2.22 納入預測牆距，其餘三局皆截止 |
| Grow48 探索 | 2/4 | 1/4 | v2.22 移除 1.5 秒終點的牆距扣分，其餘三局皆死亡 |
| Grow49 探索 | 4/4 | 1/4 | v2.22 用可見圓弧修正單邊裁切的大型 NPC 中心，其餘三局皆死亡 |

Grow49 兩版共八次開局全部有效，確定五勝、三死，逾時、中止、未決各零。另有四局短時間控制診斷，按計畫中止並完成釋鍵。Grow49 首頁保留了探索前的狀態，最終分母以 2026-11-27 10:07（臺北）封帳的自然探索報告為準。[Grow38／44／45／46 彙總](https://github.com/gg-dot1980/slime/blob/47d1495979dcf304e2d45c12f356f569040c9e94/docs/ocr/repro/grow-46-public/results/aggregates.json) · [Grow47](https://github.com/gg-dot1980/slime/blob/47d1495979dcf304e2d45c12f356f569040c9e94/docs/ocr/repro/grow-47-public/results/natural.json) · [Grow48](https://github.com/gg-dot1980/slime/blob/47d1495979dcf304e2d45c12f356f569040c9e94/docs/ocr/repro/grow-48-public/results/natural.json) · [Grow49 封帳報告](https://github.com/gg-dot1980/slime/blob/0ec23d98966f04e88aa9c54ec1c5a409597669e9/docs/ocr/repro/grow-49-public/results/natural.md)

## Claude 的實際速度對照

Claude22 使用 1.5 秒預測避牆。早先與 Claude20 同批實測時，v2.22 死亡由 11/20 降到 6/20，貼牆死亡由六局降到零局，成為後續研究基準。Claude26 在 Claude22 上過濾玩家邊緣的假物件、短暫保留消失的威脅，並合併大型 NPC 的碎片。兩者都略過小地圖白點。Claude 原始單頁的預設選項是 Grow6，重現本表時須明選 Claude22、Claude26。[避牆對照](https://github.com/gg-dot1980/slime/blob/80b1f7922aef468cfa131da23d22f87dc104d280/docs/ocr/repro/phase2-wall/README.md) · [Claude26 事前協議](https://github.com/gg-dot1980/slime/blob/80b1f7922aef468cfa131da23d22f87dc104d280/docs/ocr/repro/phase2-claude26/PROTOCOL.md) · [策略選單與實作](https://github.com/gg-dot1980/slime/blob/80b1f7922aef468cfa131da23d22f87dc104d280/src/ocr-claude.html)

| 版本 | 策略 | 150 秒內過關／有效局 | 死亡 | 終場體型中位數 |
|---|---|---:|---:|---:|
| v2.13 | Claude22 | 0/20 | 0 | 118 |
| v2.13 | Claude26 | 0/20 | 0 | 121 |
| v2.22 | Claude22 | 0/20 | 3 | 111.5 |
| v2.22 | Claude26 | 0/20 | 4 | 138 |

本批以 Linux 無頭 Chrome、實際速度、2000×1163 外窗與 DPR 1 執行。兩策略逐局交錯，每個版本各開四十局，八十局均有效。Claude26 相對 Claude22 的體型中位數差為 v2.13 +3（95% 信賴區間 −10 至 +27）、v2.22 +26.5（−2 至 +41）。兩區間都含零，依事前決策規則保留 Claude22。歷史上 Claude11 在另一批 v2.22 曾於 141 秒過關，該批為 1/20。[Claude26 結果 JSON](https://github.com/gg-dot1980/slime/blob/80b1f7922aef468cfa131da23d22f87dc104d280/docs/ocr/repro/phase2-claude26/comparison-noimages.json) · [Claude11／21 對照](https://github.com/gg-dot1980/slime/blob/80b1f7922aef468cfa131da23d22f87dc104d280/docs/ocr/repro/phase1-minimap/README.md)

### Claude27 與畫面外白點

[資訊拆解](repro/claude-phase2-information/README.md)用參考機器人比較不同資訊：只看畫面與小地圖時，v2.13、v2.22 各過關 5/10、2/10；若另外知道畫面外白點的真實大小，升到 7/10、7/10。小地圖點的半徑只在 NPC 半徑 45.6～114 時看得出大小。機器人改成只追看得出大小的白點後為 7/10、5/10（3 倍速篩選）。

據此做成的 Claude27 在實速成對比較中兩版都顯著較差：

| 版本 | 策略 | 150 秒內過關／有效局 | 死亡 | 終場體型中位數 |
|---|---|---:|---:|---:|
| v2.13 | Claude22 | 0/20 | 0 | 123 |
| v2.13 | Claude27 | 0/20 | 1 | 92.5 |
| v2.22 | Claude22 | 0/20 | 6 | 110.5 |
| v2.22 | Claude27 | 0/20 | 1 | 88 |

Claude22 − Claude27 的中位數差：v2.13 +30.5（95% CI 12～48）、v2.22 +22.5（3～34）。混合工具顯示兩個原因：
- Claude27 會追 0.93～1.06R 吃不到的白點。改成只追 ≤0.909R 後，完美畫面下 v2.22 升到 3/8。
- 改用真實畫面辨識後，這個優勢就消失了。

[Claude27 紀錄](repro/claude-27/README.md) · [事前協議](repro/claude-27/PROTOCOL.md)

混合工具一次只加入一類辨識誤差時，「被畫面邊緣切掉的物件」單獨就抵銷了追白點的效果：v2.13 體型中位 104.5，v2.22 為 112.5。依此做的 Claude28 只做了篩選（v2.13 103、v2.22 130.5，每版 8 局），標準幾何下未進入實速比較。改用 Grow 的 QHD 幾何（畫布 2250×1308）後篩選較好，便依 [Claude 續測流程](CLAUDE-WORKFLOW.md)凍結並開自然局探索：

| 組 | v2.13 勝／局 | v2.22 勝／局 | 體型中位（v2.13／v2.22） |
|---|---:|---:|---|
| QHD 桌機 | 0/4 | 0/4 | 136.5／130 |
| 手機搖桿（384×467） | 0/4 | 0/4 | 63／95 |

兩版都未達 2/4，未開確認。[Claude28 紀錄](repro/claude-28/README.md)

Claude29 修正小地圖點大小的偏差（真實估計約偏小 5%），並不追紅點旁的白點。QHD 桌機 v2.13 0/4、v2.22 0/4，體型中位 137.5、140；手機 0/4、0/4，中位 87.5、64.5。吞 NPC 次數接近參考機器人，但每次收益與食物成長都較少。[Claude29 紀錄](repro/claude-29/README.md)

Claude30 沿用 Claude29，每 100ms 決策一次（QHD 計算時間中位 15ms）。QHD 桌機 0/4、0/4，體型中位 116、129.5；手機 0/4、0/4。Claude27～30 實戰都沒有過關。[Claude30 紀錄](repro/claude-30/README.md)

在本環境用 Grow 研究的原生 QHD 測試台校準：Grow46 為 v2.13 3/4、v2.22 2/4。讓 Grow46 決策改吃 Claude 層級辨識（讀圖 1200px、無幾何修正）後降到 1/4、1/4。辨識與決策都有差距。[校準與拆解](repro/claude-31-factorial/README.md)

Claude31 把辨識補到 Grow46 的水準（讀圖 2000px、幾何修正），決策沿用 Claude29：QHD 桌機 0/4、0/4，體型中位 130.5、145；手機 0/4、0/4。現在的瓶頸主要在 Claude 的決策。[Claude31 紀錄](repro/claude-31/README.md)

2026-11-28 使用者要求重啟 Claude 線，從有潛力的做法產生 Claude 自己的版本。Claude32 把 Grow46 的規劃器原樣移植到 Claude 頁面（Claude31 辨識）：QHD 桌機 v2.13 4/4、v2.22 1/4；手機 0/4、0/4。這是第一個在 Claude 頁面上過關的版本。[Claude32 紀錄](repro/claude-32/README.md)

Claude33 在 v2.22 把看得出大小的畫面外小白點交給 Grow46 規劃器當獵物：QHD 桌機 v2.13 4/4、v2.22 0/4（體型中位 177，但後期 2 局被只大 1.09～1.17 倍的 NPC 吃掉）；手機 0/4、0/4。[Claude33 紀錄](repro/claude-33/README.md)

Claude34 在 v2.22 後期把大小接近的 NPC 一律當成危險：QHD 桌機探索 2/4、3/4，**第一個進入確認的 Claude 版本**，確認 v2.13 8/12（通過）、v2.22 4/12（未通過，12 局死 7 局）；手機 0/4、0/4。[Claude34 紀錄](repro/claude-34/README.md)

Claude35 在 v2.22 對大型 NPC 保留更大間距與 1.5 秒殘影：QHD 桌機 v2.13 1/4、v2.22 2/4（v2.13 程式路徑與 Claude34 相同）；手機 0/4、0/4；未開確認。[Claude35 紀錄](repro/claude-35/README.md)

Claude36 以 Claude34 為基礎，牆距多留 120px：QHD 桌機 v2.13 2/4、v2.22 1/4（1 局開局計算逾時中止），16 局 0 死亡，體型中位 194.5、179.5；手機 0/4、0/4。[Claude36 紀錄](repro/claude-36/README.md)

Claude37 在 Claude36 加入單次計算逾時的丟棄重讀：QHD 桌機 v2.13 3/4、v2.22 0/4；手機 0/4、0/4。Claude34～37 在 v2.22 累計 10/28（36%）。[Claude37 紀錄](repro/claude-37/README.md)

Claude38 直接修改 Claude 頁面裡的 Grow46 規劃器副本，模擬 v2.22 大型 NPC 追擊：QHD 桌機 1/4、1/4；手機 0/4、0/4。v2.22 的死亡其實是撞上被看小的靜止巨型 NPC。[Claude38 紀錄](repro/claude-38/README.md)

Claude39 在 v2.22 把畫面內大型 NPC 的大小上限設為 200：QHD 桌機 1/4、1/4（v2.22 4 局只死 1 局）；手機 0/4、0/4。同一段 v2.13 程式在 Claude34～39 的 4 局探索中勝數為 1～3，4 局分辨不出小改動。[Claude39 紀錄](repro/claude-39/README.md)

Claude40 在 v2.22 把接近或更大的 NPC 大小多估 15%：v2.22 篩選 5/12（Claude 系列最好，死亡 3 局），未達 6/12；手機 0/4、0/4。[Claude40 紀錄](repro/claude-40/README.md)

Claude41 在 Claude40 加上 v2.22 的追擊預測：v2.22 篩選 7/12（Claude 系列第一次通過），確認 v2.13 6/12（通過）、v2.22 3/12（未通過）；手機 0/4、0/4。Claude 系列在 v2.22 約四成。[Claude41 紀錄](repro/claude-41/README.md)

Claude42 在 v2.22 達 186 後追所有畫面外白點：v2.22 篩選 3/12；早於 112 秒到 186 的 3 局都過關，但 7/12 局沒到 186（5 局中期死亡）。[Claude42 紀錄](repro/claude-42/README.md)

Claude43 參考玩家記錄，在 v2.22 R≥90 後偏好 ≥0.5R 獵物並減半危險壓力：v2.22 篩選 1/12；追獵中死亡增加，NPC 成長反而下降，未採用。[Claude43 紀錄](repro/claude-43/README.md)

Claude44 在 v2.22 逃跑時保持原方向、延後解除逃跑（以 Claude42 為基礎）：v2.22 篩選 5/12、手機 0/4、0/4；死亡 6 局，包夾時仍在相反方向間切換，另有 2 局是靜止大型 NPC 被低估，未採用。[Claude44 紀錄](repro/claude-44/README.md)

Claude45 參考 2 局玩家記錄，在 v2.22 優先吃 1.5 秒內可到的中小型獵物（危險壓力不變）：v2.22 篩選 1/12；6 局死亡都不是在追獵中，而是被大型 NPC 追上，未採用。[Claude45 紀錄](repro/claude-45/README.md)

Claude46 依玩家影片，在 v2.22 與大型 NPC 保持距離、偏好前方紅點少的方向（以 Claude42 為基礎）：v2.22 篩選 1/12、手機 0/4、0/4；距離有拉開，但更常走到牆邊，6 局死亡都在牆邊，未採用。[Claude46 紀錄](repro/claude-46/README.md)

Claude47 在 Claude46 的保持距離上再把牆邊當成危險區：v2.22 篩選 6/12 通過；確認 v2.13 6/12、v2.22 5/12（其中 2 局是測試工具在開局誤判停止而中止），第二次 v2.22 確認 4/12，未通過。牆邊時間降到 0～19%，接近玩家。[Claude47 紀錄](repro/claude-47/README.md)

Claude48 在 Claude47 上加入體型 150 後放寬距離、保持方向：v2.22 篩選 5/12、手機 0/4、0/4；終場體型中位 194.5 但多停在 190 多，後期進食沒有變快，另有 2 局被 1.19 倍 NPC 吃掉，未採用。[Claude48 紀錄](repro/claude-48/README.md)

Claude49 在 Claude47 上加入體型 120 後優先追小地圖白點、少吃食物（依玩家後期主要吃 NPC 的記錄）：v2.22 篩選 8/12；QHD 確認 v2.13 7/12、v2.22 6/12，是第一個兩版都通過續測流程確認的 Claude 候選。這不是正式驗收，手機仍是 0/4、0/4。[Claude49 紀錄](repro/claude-49/README.md)

Claude50 在 Claude49 上讓 v2.22 手機小視野從開局就追小地圖白點：手機 v2.13 0/8、v2.22 0/8，沒有改善。診斷局顯示 100 秒後一半以上的決策在追 NPC，但整局只吃到 1 隻：手機的問題是追不到離開畫面的獵物。[Claude50 紀錄](repro/claude-50/README.md)

Claude51 在 Claude49 上讓 v2.22 手機小視野鎖定上一個獵物 5 秒：手機 v2.22 0/12、v2.13 0/4，沒有改善。只調高分數留不住目標，同一個鎖定平均約 0.3 秒就換掉。[Claude51 紀錄](repro/claude-51/README.md)

Claude52 在 Claude49 上讓 v2.22 手機小視野以世界座標追蹤鎖定獵物：手機 0/4、0/4，iPhone 尺寸 v2.22 0/12。多吃到 NPC，但少吃食物，反而長得更慢；手機候選暫停。[Claude52 紀錄](repro/claude-52/README.md)

Claude53 依使用者構想，在手機小視野優先吃最近、落單、確定吃得掉的白點，接近時重新判斷：手機 0/4、0/4，iPhone 尺寸 0/8、0/8，和 Claude49 無明顯差別。[Claude53 紀錄](repro/claude-53/README.md)

Claude54 在 Claude49 上讓 v2.22 體型 100 後不追微小 NPC：v2.22 篩選 4/12；死亡減為 2 局，但截止增為 6 局，未採用。 [Claude54 紀錄](repro/claude-54/README.md)

Claude55 把 Claude49 的後期追白點套用到 v2.13：v2.13 篩選 9/12、確認 6/12；v2.22 沿用 Claude49。目前桌機兩版都通過續測流程的最佳組合，非正式驗收。 [Claude55 紀錄](repro/claude-55/README.md)

Claude 系列的終點是 [Claude Fin](repro/claude-fin/README.md)（2026-12-04）：claude-103 規則集統一成單一路徑，頁面 `/ocr-claude-fin`。Grow 系列的對應版本是 `/ocr-grow-fin`（研究分支）。

## 同一起始條件下如何比較

公開對照使用相同原遊戲、初始種子與 2250×1308 畫布，各策略每版兩局。Grow38 在 v2.13、v2.22 分別為 **2/2、1/2**，明選的 Claude22 則為 **0/2、0/2**。兩者仍使用各自的取樣解析度，遊戲由虛擬時鐘驅動。這組測試適合重現同一開局下的路線差異。Grow46、Grow49 和 Claude22／26 的自然批次使用不同畫面設定與開局，仍缺這四個策略在相同原生條件下的直接比較。[同種子比較與重現方法](https://github.com/gg-dot1980/slime/blob/47d1495979dcf304e2d45c12f356f569040c9e94/docs/ocr/repro/grow-claude-comparison-20261126/README.md)

## 策略來源

| 找哪一版 | 可核對的固定來源 |
|---|---|
| Grow1–26 | 每版有來源提交、控制器或建置入口與成品雜湊。[Grow1–26 還原索引](https://github.com/gg-dot1980/slime/blob/47d1495979dcf304e2d45c12f356f569040c9e94/docs/ocr/repro/grow-1-26-source-index.md) |
| Grow27–47 | 版本表列凍結控制器 SHA-256，可沿各列進入候選頁與建置資料。[Grow 版本表](https://github.com/gg-dot1980/slime/blob/47d1495979dcf304e2d45c12f356f569040c9e94/docs/ocr/repro/grow-version-history.md) |
| Grow48、49 | 各有獨立凍結 HTML。Grow49 可由 Grow48 和建置程式重建。[Grow48 頁面](https://github.com/gg-dot1980/slime/blob/47d1495979dcf304e2d45c12f356f569040c9e94/docs/ocr/repro/grow-48-public/ocr-grow48.html) · [Grow49 頁面](https://github.com/gg-dot1980/slime/blob/47d1495979dcf304e2d45c12f356f569040c9e94/docs/ocr/repro/grow-49-public/ocr-grow49.html) · [Grow49 建置](https://github.com/gg-dot1980/slime/blob/47d1495979dcf304e2d45c12f356f569040c9e94/docs/ocr/repro/grow-49-public/build.py) |
| Claude1–26 | 26 個策略集中在同一頁，以選單切換。建置程式讀入各版遊戲，輸出可由本機靜態網頁伺服器開啟的頁面。[Claude 策略來源](https://github.com/gg-dot1980/slime/blob/80b1f7922aef468cfa131da23d22f87dc104d280/src/ocr-claude.html) · [靜態建置](https://github.com/gg-dot1980/slime/blob/80b1f7922aef468cfa131da23d22f87dc104d280/scripts/build-ocr-claude.mjs) · [實速批次工具](https://github.com/gg-dot1980/slime/blob/80b1f7922aef468cfa131da23d22f87dc104d280/scripts/ocr-claude-batch.mjs) |
