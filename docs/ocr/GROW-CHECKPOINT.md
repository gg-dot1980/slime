# OCR Grow 接續檢查點

此檔為短索引，不是即時狀態或獨立驗收證據。接續時先比對遠端變更及現有 ledger；較新的有效資料優先。公開只保存可公開彙總及來源，不放私人證據連結。

| 欄位 | 最近已核對的紀錄 |
|---|---|
| 研究分支 | `feat/grow-evaluation-20261125` |
| 已核對來源提交 | Grow55 策略來源 `f471ad478cea50a27119c97f68bf83b405dc53f5`，HTML Git blob `03b4cd98ce1b581d62efaa602a71d909ba91b2cb`。 |
| 候選／凍結來源 | Grow55（父版 Grow54），HTML SHA-256 `089f8b8e1dad3b1a7696c5b941d3783154c1b680c2f53eeaf3c114024b4327a4`；凍結提交 `75c2d3ebb4b768116c571cee3a1ac69f69bbb5a3`。[凍結條件](repro/grow-55-public/freeze.json)。 |
| 手機研究候選 | Grow56 僅用於手機研究，HTML SHA-256 `5a729b7b468b7bceccafdbb3dbea5f2b710d790b4ec19d8ceeaf58ae571daf95`。手機探索雙版均 0/4，各 4 截止，合計 8/8 有效；無死亡、中斷或未知。兩版截止體型中位數 81.5／93.5，最高 102／106。確認未啟動。[封帳彙總](repro/grow-mobile-research/grow56/status.md)。 |
| 桌機環境 | QHD，視窗 2560×1440、原畫布 2250×1308、DPR 1；不混用其他幾何。 |
| 模擬手機搖桿 | Grow55 最新部署策略已完成固定 4+4：v2.13 0/4（4 截止）；v2.22 0/4（4 截止）；8/8 有效、0 中止、0 未知。外窗 402×753、畫布 384×467、DPR 1；手機組不混入桌機驗收。 |
| 離線固定回歸 | Grow55 回放 1,077 個快照，1,076 個精確重現基準路徑／模式；兩個 Grow54 死亡尾端共 8 個合格決策、6 個改路，6/6 均改善立即間隙，沒有降低預測收益或新增牆邊卡住；相反例未觸發。僅供開發，不算自然局。 |
| 已完成探索 | Grow55 桌機固定 4+4：v2.13 3/4（3 勝、1 截止）；v2.22 2/4（2 勝、1 死亡、1 截止）；8/8 完整有效，兩版均達 2/4。 |
| 獨立確認 | 同一凍結 Grow55 另起 12+12：v2.13 10/12（10 勝、2 截止）；v2.22 6/12（6 勝、3 死亡、3 截止）；24/24 完整有效，雙版均達 6/12。 |
| Grow55 資料截止 | 自然結果截至 2026-11-29T01:31:26+08:00。[Grow55 自然結果](repro/grow-55-public/results/README.md)；桌機探索 ledger SHA-256 `ac908d6f0cc5bfdcd5d32bf10f20877a42cabbe9a59d6724907e2eda62a9d847`；桌機確認 ledger SHA-256 `33c32fa36ea1ad0b4e667f1ba51d99a3b1b8500abd713df1e1f647eda1aed4e0`；手機 ledger SHA-256 `49486875e363d6528ae87f734ab3894a6874e9145715cc7ab7ee57eb389eb46d`。 |
| 唯一下一步 | Grow56 手機探索封帳。查 HUD 體型約 70–105 時，先完整可見且已確認可食的 NPC 移到畫面邊緣後是否被誤判，造成可追時轉向逃離。先讀相鄰畫面，缺中段證據時只做一段 Grow56 聚焦診斷並登記啟停與實際事件數。以真實大型／紅色、重疊和無法配對身體作反例。若支持才驗證「僅對可配對且先前已確認可食的個體，在短暫截邊時延用體型上界」。 |
| 手機診斷依據 | Grow55 手機 8/8 截止，體型 86–116。另取 v2.13 一局 55 秒診斷，後段體型 37 時有 245/336 次決策無目標。在同局 32 張畫面重現原決策，Grow56 有 4 張從無目標改為偵察，保留 7 次食物、3 次被原策略判為 NPC 的目標與 4 次強白點選擇（3 次 NPC 分類中有 2 次是玩家輪廓）；這些數字是畫面次數。v2.22 的離線結果使用同一批 v2.13 畫面。參見[回放彙總](repro/grow-mobile-research/grow56/public-validation.json)。 |

來源：[Grow55 自然結果](repro/grow-55-public/results/README.md) · [Grow55 彙總](repro/grow-55-public/results/aggregates.json) · [Grow55 回放摘要](repro/grow-55-public/validation/replay-summary.json) · [Grow55 說明](repro/grow-55-public/README.md) · [Grow55 凍結條件](repro/grow-55-public/freeze.json) · [Grow51 手機與自然結果](repro/grow-51-public/results/README.md) · [精簡續跑流程](GROW-WORKFLOW.md)。

每階段完成後只更新本表與下一步，附當次來源；舊成績仍保留在逐版結果中。若目前候選或批次已前進，先更新索引，不照過時的下一步重新開局。
