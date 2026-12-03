# OCR Grow 接續檢查點

## Grow81 桌機轉向中點實驗

在上一版殘留反例，加入 50 ms 的安全間距檢查後，預測由 14.18 修正為 13.10，與逐幀值一致。原凍結批次仍在執行。[重建及 16 個合成對照](repro/grow81-midstep-clearance/)

## Grow80 手機邊緣觀測中斷研究

只在局部大型紅色 NPC 全部消失時沿用近期邊緣位置。八個合成情境通過，尚待實戰驗證。[實作與檢查](repro/grow80-mobile-edge-dropout/)

## Grow81 桌機轉向位移

Grow79 結案，v2.13 勝 20/30、v2.22 勝 12/30。Grow81 調整 v2.22 煞停距離估算，凍結時正式開局為零。[控制器與重建](repro/grow-mobile-research/grow81/)

## Grow79 桌機自然批次與 Grow80 手機後續

Grow79 桌機沿用既有登記和原帳。兩版各須在 30 有效局取得 15 勝。接手時以 [test/ocr-test 最新逐局帳本及狀態](https://github.com/gg-dot1980/slime/tree/test/ocr-test/docs/ocr/repro/ocr4-grow79-qhd-20261204) 核對原工作區 `upstream/desktop79/natural-desktop.jsonl` 及執行鎖。原 writer 推進時直接讀回進度；原帳未核對前保留所有可能占用的名額。

Grow80 手機自然探索雙版各 0/4，八局均已核實。根據 v2.22 三次死亡，接續檢查[手機畫面邊緣危險追蹤實驗](repro/grow80-mobile-edge-memory/)，六個合成條件通過。該實驗正式自然開局為零，私人配對等待桌機結案後才會使用同一瀏覽器。OCR4 正式發布仍待雙平台達標。


## Grow80 手機自然對局結案

探索 v2.13 0/4 勝、v2.22 0/4 勝。確認階段零開局。[逐局證據與獨立核對](repro/grow80-mobile-natural-20261204/review/README.md)。[Grow79 桌機事前登記](https://github.com/gg-dot1980/slime/tree/5757280b7056c1bf7c9e3906b0ad9f73883b685f/docs/ocr/repro/ocr4-grow79-qhd-20261204)。

## Grow80 手機研究候選

v2.22 對預測路徑內尚未吞食的獵物收益設定上限，v2.13 使用 Grow76 原控制器。兩版共用一份凍結 HTML，凍結時自然開局為零。[實作、操作條件與重建](repro/grow-mobile-research/grow80/) · [Grow78 桌機結案](https://github.com/gg-dot1980/slime/blob/f1e6c18136399b0ac8b9a0d5d0cae076efc1633b/docs/ocr/repro/ocr4-grow78-qhd-20261203/FINAL.md)。

## Grow79 桌機紅點配對研究候選

Grow78 桌機第 46 個名額核對時，v2.13 已有 15 勝／22 有效局，另 1 局中斷。v2.22 為 7 勝／23 有效局，即使後七局全勝也僅 14/30。原批次仍須完成兩版各 30 有效局。[逐局核對](https://github.com/gg-dot1980/slime/tree/ad7c1013561df9ce7ee99cd484dd19a19f06b678/docs/ocr/repro/ocr4-grow78-qhd-20261203)。凍結的 [Grow79 控制器與重建方式](repro/grow-mobile-research/grow79/) 已通過三個反例及五個對照，正式自然開局為零。手機依原隊列接續。

## Grow77 桌機結案、Grow78 桌機凍結

Grow77 共 62 個原生開局。桌機 v2.13 為 23/30 勝、兩局中斷保留；v2.22 為 8/30 勝。[逐局獨立審核](https://github.com/gg-dot1980/slime/blob/1565e0d89903955cc80bca994824bdd076b2930d/docs/ocr/repro/ocr4-grow77-qhd-20261203/FINAL.md)。[Grow78](repro/grow-mobile-research/grow78/) 對齊移動獵物與玩家的預測時間，凍結時正式開局為零。接續前先核對 test/ocr-test 事前登記、已占名額與原 runner。

手機的[終盤收益診斷](repro/grow76-mobile-finish-value/paired-results.json)未增加勝局，[移動途中食物接觸](repro/grow76-mobile-swept-food/)失去兩個 v2.13 勝局。兩項研究均未進自然驗收。

## 2026-12-03 Grow76 手機結案與 Grow77 桌機驗收

Grow76 探索兩版各占 4 局，v2.13 確認 1 勝、v2.22 確認 0 勝；第 4 號名額中斷列未知。確認階段沒有開局。詳見[獨立逐局核對](repro/grow76-mobile-natural-20261203/review/)、[手機終盤評分實驗](repro/grow76-mobile-finish-value/)。Grow77 桌機[凍結控制器](repro/grow-mobile-research/grow77/)使用可見 NPC 吞食後體型預估，[事前登記](https://github.com/gg-dot1980/slime/tree/751eae300e354fa7484ffecdc9d460e5833a50b0/docs/ocr/repro/ocr4-grow77-qhd-20261203)。原帳在 upstream/desktop77/natural-desktop.jsonl。接手時回讀原帳及最新遠端增量，已可能占用的名額不可重開。

## 2026-12-03 手機 Grow76 探索

[凍結來源與配對實驗](repro/grow-mobile-research/grow76/)已備妥，正式批次從獨立新帳本開始。Grow74 手機已結案，Grow75 桌機兩版為 21/30、13/30，仍待兩平台達標。

## 2026-12-03 桌機 Grow75 研究候選

Grow55 正式批次第 21 個名額中斷，v2.13 已有 3 次無效，依原規格整批作廢。所有已占名額均留於[舊桌機終局](https://github.com/gg-dot1980/slime/tree/4ae918aa4acc142527f86842618fdf93389bd783/docs/ocr/repro/ocr4-grow55-qhd-20261203)。新桌機候選 Grow75 在 v2.22 HUD 至少 186 且無可攔截 NPC 時，前往同屏可達的多粒食物路線。凍結時正式開局數為 0。手機另循 Grow74 凍結版與原帳本。桌機新協議由 test/ocr-test 獨立登記。[實作與重製](repro/grow-mobile-research/grow75/README.md) · [凍結](repro/grow-mobile-research/grow75/freeze.json)


**2026-12-03（臺灣）Grow74 手機研究候選已凍結。** 兩版 HTML 共用 SHA-256 `d66904cf176ba9f3c9fe4e22b5fdd915b10a120d37219613765509fa5923fbba`。固定時步 v2.13 為 1/4、v2.22 為 1/6；正式自然探索於此提交仍為各 0 局，獨立確認各 0 局。下一步先核對同一 SHA 是否已有正式帳本，再從兩版各 4 局探索開始。研究選單與 OCR4 的實際發布需各自保留部署回讀。[來源與重建](repro/grow-mobile-research/grow74/README.md) · [凍結指紋](repro/grow-mobile-research/grow74/freeze.json) · [診斷分母](repro/grow-mobile-research/grow74/research-results.json)。

**2026-12-03（台灣）Grow72 手機輸入與路線複驗。** 兩版的受信任搖桿、獨立加速及放開均已實測；這份操作收據的正式開局數為 0。另有固定時步碰撞及食物／獵物選路研究。[環境、校驗與研究紀錄](repro/grow-mobile-input-20261203/README.md)。

**2026-12-02（台灣）Grow71 手機入鏡辨識。** 標準 v2.13、v2.22 各 0/4，終場中位數 103、80；同畫面舊局回放五段共 12 幀提早選取並轉向。玩家尺寸兩版各一局，終場體型為 102、93。[Grow71 報告](repro/grow-mobile-research/grow71/README.md)。

**2026-12-02（台灣）Grow70 完成手機 NPC 辨識修正。** 玩家尺寸 402×618、DPR 3 已納入側邊續追。25 次已吞食事件回放，Grow69 判可食 17 次、Grow70 判可食 20 次；十段死亡前共 30 幀沒有新增可食物件。標準手機 v2.13 與 v2.22 各 0/4，最高體型分別 106、126；玩家尺寸補測各一局，到時限體型為 95、94。[Grow70 報告](repro/grow-mobile-research/grow70/README.md)。

**2026-12-02（台灣）Grow69 手機八局已完成。** v2.13、v2.22 各 0/4，終場體型中位數分別為 93.5、85.5。第 3 局實際連吃前連續三幀命中雙目標預測，同畫面關閉連吃後方向相同。控制器與凍結檔均已齊全，00:00 排程快照當時只含控制器，下輪重查。 [逐局報告](repro/grow-mobile-research/grow69/README.md) · [自然探索](repro/grow-mobile-research/grow69/exploration.json)。

**2026-12-01（台灣）Grow68 手機八局已完成。** v2.13 與 v2.22 均為 0/4 勝，終場體型中位數分別 93.5、102。新局 5,299 幀中三幀辨出四個自身輪廓物件。同輸入回放有兩幀更換原假目標，輸出方向均相同。下一步驗證已確認可食的具名獵物移到側邊後的短時追蹤，第 7 局有五個仍可看到標籤的裁切反例。20:00 整點排程已完成 Sites v247 部署，並從 `/ocr-grow` 與 `/ocr-all` 啟動 Grow68、確認產生決策。[逐局報告](repro/grow-mobile-research/grow68/README.md) · [自然探索](repro/grow-mobile-research/grow68/exploration.json) · [遭遇診斷](repro/grow-mobile-research/grow68/encounters.json)。

**2026-12-01（台灣）Grow67 手機研究版已完成固定八局探索。** v2.13 及 v2.22 均為 0/4 勝，終場體型中位數分別為 92.5、79。舊局成對食物誤判從 13/13 幀降至 0/13，五次真實吞食前的 40 幀保持相同可食數。新局確認兩段成對食物。下一步核對自身輪廓被辨為高收益獵物的六段畫面。測試版已按整點部署格式交付。[報告](repro/grow-mobile-research/grow67/README.md) · [凍結條件](repro/grow-mobile-research/grow67/freeze.json) · [探索結果](repro/grow-mobile-research/grow67/exploration.json)。

**2026-12-01（台灣）Grow66 手機研究版已由整點排程發布至 Sites v245。** 八個探索名額中七個結局已知（五次時限、兩次死亡），一個因主機重建未知。五局保有完整逐幀資料。11 個遮擋搜尋窗口有 6 個將最後白點座標帶進畫面，未見具名獵物或吞食提示。下一步從 v2.22 五次成功吞食往前比對主畫面訊號與接觸路線。[研究報告](repro/grow-mobile-research/grow66/README.md) · [凍結條件](repro/grow-mobile-research/grow66/freeze.json)。

**2026-12-01（台灣）Grow65 手機搖桿研究已封帳。** v2.13、v2.22 各 0/4，各四局存活到時限。Grow65 搜尋窗口 3/114 看到可食大小的具名角色，兩版小地圖位置外推合計只在 21/148 個可持續配對樣本優於原位置。下一步用 v2.22 回放量測小地圖相機框對主畫面入鏡位置與時刻的誤差。[策略與逐局報告](repro/grow-mobile-research/grow65/README.md) · [凍結條件](repro/grow-mobile-research/grow65/freeze.json)。

此檔為短索引，不是即時狀態或獨立驗收證據。接續時先比對遠端變更及現有 ledger；較新的有效資料優先。公開只保存可公開彙總及來源，不放私人證據連結。

| 欄位 | 最近已核對的紀錄 |
|---|---|
| 研究分支 | `feat/grow-evaluation-20261125` |
| 已核對來源提交 | Grow55 策略來源 `f471ad478cea50a27119c97f68bf83b405dc53f5`，HTML Git blob `03b4cd98ce1b581d62efaa602a71d909ba91b2cb`。 |
| 候選／凍結來源 | Grow55（父版 Grow54），HTML SHA-256 `089f8b8e1dad3b1a7696c5b941d3783154c1b680c2f53eeaf3c114024b4327a4`；凍結提交 `75c2d3ebb4b768116c571cee3a1ac69f69bbb5a3`。[凍結條件](repro/grow-55-public/freeze.json)。 |
| 手機研究候選 | Grow71 對剛從單一畫布邊界入鏡的具名 NPC，利用可見高光估體型。[Grow71 報告](repro/grow-mobile-research/grow71/README.md)。 |
| 桌機環境 | QHD，視窗 2560×1440、原畫布 2250×1308、DPR 1；不混用其他幾何。 |
| 模擬手機搖桿 | Grow55 最新部署策略已完成固定 4+4：v2.13 0/4（4 截止）；v2.22 0/4（4 截止）；8/8 有效、0 中止、0 未知。外窗 402×753、畫布 384×467、DPR 1；手機組不混入桌機驗收。 |
| 離線固定回歸 | Grow55 回放 1,077 個快照，1,076 個精確重現基準路徑／模式；兩個 Grow54 死亡尾端共 8 個合格決策、6 個改路，6/6 均改善立即間隙，沒有降低預測收益或新增牆邊卡住；相反例未觸發。僅供開發，不算自然局。 |
| 已完成探索 | Grow55 桌機固定 4+4：v2.13 3/4（3 勝、1 截止）；v2.22 2/4（2 勝、1 死亡、1 截止）；8/8 完整有效，兩版均達 2/4。 |
| 獨立確認 | 同一凍結 Grow55 另起 12+12：v2.13 10/12（10 勝、2 截止）；v2.22 6/12（6 勝、3 死亡、3 截止）；24/24 完整有效，雙版均達 6/12。 |
| Grow55 資料截止 | 自然結果截至 2026-11-29T01:31:26+08:00。[Grow55 自然結果](repro/grow-55-public/results/README.md)；桌機探索 ledger SHA-256 `ac908d6f0cc5bfdcd5d32bf10f20877a42cabbe9a59d6724907e2eda62a9d847`；桌機確認 ledger SHA-256 `33c32fa36ea1ad0b4e667f1ba51d99a3b1b8500abd713df1e1f647eda1aed4e0`；手機 ledger SHA-256 `49486875e363d6528ae87f734ab3894a6874e9145715cc7ab7ee57eb389eb46d`。 |
| 手機中段診斷 | 凍結 Grow56、v2.13，診斷啟動 1 局、完成 1 局，150 遊戲秒截止體型 83。實際體型 70–83 共 709 次決策，170 次看到截邊 NPC，分為 19 段連續畫面。同一獵物可從前一幀已選定、確認可食的完整身體配對至截邊者僅 1 段；接著改追食物，未啟動逃生。無法就此確認安全追上，保留原截邊保護。診斷另計，正式探索與確認分母不變。 |
| 白點維持回放 | 同一局 v2.13 手機診斷的 709/709 個原決策重現。測試短暫維持同一個可辨認白點（最長 0.5 秒）。31 次原策略換點且舊點仍能配對，19 次未通過安全與選點條件。餘下 12 次中，10 次縮短單步預測距離、1 次變遠、1 次持平。沿原局後續最多 2 秒追查，0/12 次能與主畫面選中的可食 NPC 配對。這是相依的畫面樣本；未測新路徑的實際吞食，未凍結新候選。 |
| 近處弱白點回放 | 同一局 v2.13 的 463 次白點偵察中，87 次原選強白點且另有至少近 300 單位的弱白點。2 次有近身目標等優先條件，4 次無法唯一配對，49 次原策略未選中指定弱點，3 次路徑未通過安全比較。可比較的 29 次中，25 次改向能縮短單步預測距離。沿原局之後最多 2 秒，接上已選中且確認可食身體為 0/29，最近仍約 594 單位。這些是同局畫面，未凍結新版，正式局數不變。 |
| 白點消失與吞食對照 | Grow56 v2.13 同一診斷局三段淡色元件均能在移除 5.5 像素距離限制後重新檢出。三段合計 38 幀中額外檢出 6 幀，選中該點 0/6，僅 1 幀改向；0/3 段可連到經確認的可食身體。一段原先選擇食物。全局三次吞食提示中有兩次具相鄰畫面，可辨識獨立的身體進入並被吞食。白點系列回放封帳。 |
| Grow57 手機研究候選 | [凍結來源](repro/grow-mobile-research/grow57/freeze.json) · [回放驗證](repro/grow-mobile-research/grow57/validation.json) · [自然探索](repro/grow-mobile-research/grow57/exploration.json)。探索已封帳，v2.13 與 v2.22 均 0 勝／4 局，8/8 截止、觸控與釋放均已核對；截止體型中位數分別 91、81.5。獨立確認未啟動。 |
| 中後段獵物回放 | 既有 Grow56 v2.22 手機診斷第 90–150 秒共 599 幀。獨立像素篩選以四次實際吞食為正對照，4/4 段在吞食前找到帶字身體。後段可確認為明顯較小的完整具名 NPC 有 1 次遭遇，原策略在兩幀完整露出時均辨認並選中；隨後與大型 NPC 重疊並啟動避險，沒有吞食。其餘截邊、遮擋或大小難判處保留未知。此前三幀「可靠小 NPC」中的另一幀，是緊貼玩家外框的普通食物。單局不足以支持放寬捕食或避險條件。 |
| 小地圖獵物身分回溯 | 同一局 v2.22 的 4 次吞食與 1 次遇險，在主畫面辨出身體時，獵物中心距小地圖玩家中心僅 0.97–2.05 像素。原圖該位置均被綠色標記覆蓋。回看前 1–3 遊戲秒的實際選點與方向，5 次皆無法把較早白點唯一連到該身體，提前導向效果未知。 |
| 手機雙獵物路線與偵察 | Grow57 已會計入同路線上多個已辨識獵物。兩局既有手機畫面以凍結判斷回放，體型 70–105 各 709／775 次決策，同幀有兩隻可食 NPC 為 0／709、0／775。新增 v2.22 Grow57 自然診斷 1 開始、1 完成，150 遊戲秒體型 78；中段 147 次決策同樣 0／147，正式名額獨立。三局合計 0／1,631 次決策。沿牆回放中，103 個朝牆或平行的偵察／無目標決策有 82 個具可行的同目標向內路徑，亦有只可朝牆的反例。嚴格配對威脅方位後沒有足夠樣本估計遭遇率。[彙總與重現方式](repro/grow-mobile-research/grow57/scouting-evidence.md)。 |
| Grow58 手機研究候選 | [凍結策略](repro/grow-mobile-research/grow58/freeze.json) · [封帳彙總](repro/grow-mobile-research/grow58/exploration.json)。v2.13、v2.22 各 0 勝／4 局，各 3 截止、1 死亡。8/8 開局並有效完成，全部核對觸控與釋放，無中斷、未知。向內偵察各在 3/4 局實際改向，分別 10 與 6 次；結束體型中位數 85 與 89.5。探索未達門檻，手機確認未開局。 |
| 體型 50–69 手機對照 | 既有 v2.22 自然診斷的 804 次決策中，11 幀出現可信可食候選、10 幀已選。複核 2 個吞食片段（其中 1 個在體型界線）與 4 個無可信目標的對照片段；後者從各起點算 2 秒皆無 NPC 吞食。一段左緣可見較小外觀的截邊身體，但後續重現前有空檔，身分與安全提前量未知。[離線片段彙總](repro/grow-mobile-research/grow58/early-prey-review.md)。 |
| Grow59 手機研究候選 | [凍結策略](repro/grow-mobile-research/grow59/freeze.json) · [回放驗證](repro/grow-mobile-research/grow59/validation.json) · [自然探索](repro/grow-mobile-research/grow59/exploration.json)。v2.13 0/4（3 截止、1 死亡），結束體型中位數 98.5；v2.22 0/4（2 截止、2 死亡），中位數 94.5。8/8 有效完成，觸控與釋放均核對，無中斷、未知。新增側邊體型上界在 v2.13 0 次、v2.22 僅 1 局 1 次實際決策；探索未達門檻，手機確認未開局。 |
| Grow59 雙獵物診斷 | 凍結 Grow59、v2.22 私人自然診斷 1 開始、1 完成；150 遊戲秒研究截止體型 99，正式探索 ledger 未變。HUD 80–110 共 635 次決策，同時至少兩隻已確認可食 NPC 為 0/635；單一可食 NPC 為 18/635。玩家影片的雙獵物前置條件未在本局出現。單一目標 9 幀安全回放精確重現 635/635；5 次改離雖各有朝向目標且不碰牆的路徑，但 0/5 次存在通過原威脅淨空門檻的追擊路徑。威脅分離後安全路徑與選擇均恢復，故封帳短時維持方向，不建立新候選。 |
| Grow59 玩家玩法對照 | 兩局 v2.22 配對影片的畫布與研究幾何不同。既有診斷 18 次單一可食判斷中，10 次未選，7 次無安全朝向路徑，3 次為普通食物。35 次白點偵察急轉中，沿原方向且維持原安全指標者 8 次，同時維持接近分量者 0 次。另見具名 NPC 經右下緣進入後持續被標為截邊。[診斷彙總](repro/grow-mobile-research/grow59/multi-prey-diagnostic.md)。 |
| Grow59 底緣入場 | 635/635 次離線重現。下緣近區具名角色共 4 幀、1 段，先觸底緣，完整色塊露出 1 幀，再觸右緣 2 幀。以完整幀上界試算，完整幀 0 條維持原安全指標的朝向路徑，右緣後兩幀各 2 條，中心敏感度測試亦保留。[診斷](repro/grow-mobile-research/grow59/multi-prey-diagnostic.md)。 |
| Grow59 行動視野對照 | v2.22 獨立診斷 1 開始、1 完成，150 秒體型 75。原生 402×618 與中心裁切 384×467 同影格 659 對，兩側均 0 次嚴格可食辨識。體型 80–110 為 0 個樣本。合成及真實正反例預檢通過。正式分母不變。[診斷與重現](repro/grow-mobile-research/grow59-viewport-diagnostic/README.md)。 |
| Grow59 右緣身分接續原型 | 四組既有紀錄共 4,332 次決策，477 張符合預篩的原畫面。僅 1 次遭遇成功跨到裁切，共 2 幀。兩幀在保守界與原決策安全指標下均為 0 條追擊路線，原型未凍結。正式探索分母不變。[程式與結果](repro/grow-mobile-research/grow59-edge-continuity/README.md)。 |
| 手機早段吞食回放 | 三局既有 384×467 診斷的體型 50–79 共 1,689 張原圖。4 次期內吞食、1 次體型 48→50 邊界吞食，5 次均於首張可確認影格選中同一 NPC。獨立像素篩查命中 24 幀且全部配對原選目標；46 幀「有可食判定未追」複核為 38 外框、6 普通食物、2 遮擋標籤。正式分母無新增。[分析與重現](repro/grow-mobile-research/grow59-early-growth/README.md)。 |
| Grow59 早段搜尋覆蓋 | 既有三局共 4 對，新做凍結 Grow59 v2.13 診斷 1 開始、1 完成，150 秒截止體型 63，另 3 對。7 對中新區、重掃首見獵物均 0/7。新診斷確認 5 次獵物入畫、2 次吞食，探索與確認分母不變。[彙總](repro/grow-mobile-research/grow59-search-coverage/README.md)。 |
| Grow59 普通食物路線複核 | 同一凍結 v2.13 診斷 1,155／1,155 次決策重現。白點或無目標、未避險且無可食 NPC 的 985 次中，68 次看見普通食物；44 次有較高預測補食收益，套用原安全量測後僅 1 次不降低任何安全指標，且只有單幀。實際原路線其後仍有三次普通食物 HUD 提示，未證實漏食，不改路徑評分。[彙總](repro/grow-mobile-research/grow59-ordinary-food/README.md)。 |
| Grow59 具名 NPC 追擊實現 | 同一凍結 v2.13 診斷 1,155／1,155 次決策重現。兩段成功捕食合計 12／12 個獵物可見影格均有最低安全追擊路線且全選中；兩段未捕食共 20 幀，大型截邊 NPC 出現 19／20 幀。只有 3／20 幀仍有最低安全追擊路線，3／3 全選中；其餘 17／20 無合格朝向路線。截止樣本 1 幀另列。未見安全路徑存在時提早放棄，不改追擊。[彙總](repro/grow-mobile-research/grow59-pursuit-realization/README.md)。 |
| Grow59 截邊危險幾何 | 兩段未捕食畫面保留 3 條顏色穩定的相鄰截邊身體軌跡；2 條有後續露出面積增加且弧線擬合誤差合格。比較幀的凍結上界為 143.0、200.0，較完整可見弧線估計半徑為 144.824、284.877；0／2 顯示凍結上界比估計半徑大至少 8%。另 1 條顏色中斷後只退場，列未知。無身體完整入場，不縮小現保護。[彙總](repro/grow-mobile-research/grow59-clipped-hazard-geometry/README.md)。 |
| Grow60 玩家與 Claude 對照 | 兩局玩家影片可配對的白點吞食追擊 9 次均持續加速；Claude-52 延長鎖定後 v2.22 手機 0/4、較大 iPhone 畫布 0/12，普通食物收益下降。Grow60 用原 384×467 畫布測半格轉向，回放 1,790 幀有 68 幀改善同白點接近、1 幀預測提前攔截，並保存原補食和安全條件。[驗證](repro/grow-mobile-research/grow60/validation.json)。 |
| Grow60 手機探索 | v2.13 0/4（4 截止，終場體型中位 91），v2.22 0/4（2 死亡、2 截止，中位 84）。8/8 有效，觸控與釋放完整，無中止、未知。v2.13 改角 220 次追同一白點、11 次提前攔截；v2.22 121 次均為白點。探索封帳，獨立確認未開局。[結果](repro/grow-mobile-research/grow60/exploration.json)。 |
| Grow60 白點相對移動診斷 | v2.22 固定私人診斷 1 開始、1 完成，150 秒截止體型 73。25 段可追蹤白點中 3 段通過預篩，0/3 能連到可確認主畫面身體／吞食，2/3 下一秒改選普通食物。舊兩局回放 6 段通過預篩，0/6 能連到身體。封帳白點相對速度假說，探索與確認分母不變。[診斷](repro/grow-mobile-research/grow60/relative-motion-diagnostic.md)。 |
| Claude 正式部署比對 | 已核對 Claude-55 凍結與部署的策略及原版遊戲雜湊。384×467 原版同源手機搖桿批次已封帳，8/8 有效，逐局帳本與成績私存。上游帶診斷注入的批次另作對照。 |
| Grow60 放開加速回放 | 精確重現 1,488/1,488 筆。12 張近身畫面中原速 9/12、前 0.6 秒降速 8/12 有合格接觸路線；原速無路線的 3 張中 0/3 恢復。大型輪廓切入的 6 張中 0/6 取得保留原安全與普通食物收益的路線。假說封存。[回放彙總](repro/grow-mobile-research/grow60/boost-release-replay.md)。 |
| Grow61 手機研究候選 | Grow60 固定回放重現 1,488/1,488 筆。21 對急轉沒有維持舊方向且保留全部原安全指標的案例。Grow61 在 v2.22 體型 40–74 時，若原撤退路線即將進入預測碰撞，優先選擇符合原淨空、牆界且保有全程間隙的既有路線。實際改選 2 個凍結畫面。v2.13 為回歸對照。[來源與流程](repro/grow-mobile-research/grow61/README.md) · [凍結](repro/grow-mobile-research/grow61/freeze.json) · [驗證](repro/grow-mobile-research/grow61/validation.json)。 |
| Grow61 手機探索 | v2.13、v2.22 各 0/4，各 1 死亡、3 截止，終場體型中位數 81、77.5。8/8 有效，控制與釋放完整。v2.22 改選 3 次，集中在 1 場死亡局。[已封帳結果](repro/grow-mobile-research/grow61/exploration.json)。 |
| Grow61 成長停滯診斷 | 各版診斷 1 開始、1 完成，150 秒截止體型 84／87；最慢 30 秒 +6／+1，兩段均無吞食提示。保留各自自然局分母。[完整結果](repro/grow-mobile-research/grow61/growth-diagnostic.md)。 |
| Grow61 搜尋覆蓋 | 雙版停滯段的重掃面積占 45.7%／45.2%。v2.13 的 4 個持續追白點重掃時點，原方向以外沒有同時維持安全、收益、同目標接近且增加預測新面積的方案。吞食前與空搜尋僅配成 1 對。[回放與位移測量](repro/grow-mobile-research/grow61/search-coverage.md)。 |
| 唯一下一步 | 分遊戲版本比對側邊已選取但未吃到的遭遇，確認危險中止、追逐方向與速度，以及首次入鏡時是否仍有攔截時間。 |
| 手機診斷依據 | Grow55 手機 8/8 截止，體型 86–116。另取 v2.13 一局 55 秒診斷，後段體型 37 時有 245/336 次決策無目標。在同局 32 張畫面重現原決策，Grow56 有 4 張從無目標改為偵察，保留 7 次食物、3 次被原策略判為 NPC 的目標與 4 次強白點選擇（3 次 NPC 分類中有 2 次是玩家輪廓）；這些數字是畫面次數。v2.22 的離線結果使用同一批 v2.13 畫面。參見[回放彙總](repro/grow-mobile-research/grow56/public-validation.json)。 |

來源：[Grow55 自然結果](repro/grow-55-public/results/README.md) · [Grow55 彙總](repro/grow-55-public/results/aggregates.json) · [Grow55 回放摘要](repro/grow-55-public/validation/replay-summary.json) · [Grow55 說明](repro/grow-55-public/README.md) · [Grow55 凍結條件](repro/grow-55-public/freeze.json) · [Grow51 手機與自然結果](repro/grow-51-public/results/README.md) · [精簡續跑流程](GROW-WORKFLOW.md)。

每階段完成後只更新本表與下一步，附當次來源；舊成績仍保留在逐版結果中。若目前候選或批次已前進，先更新索引，不照過時的下一步重新開局。
