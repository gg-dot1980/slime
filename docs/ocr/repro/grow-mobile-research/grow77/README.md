# Grow77 桌機自然對局候選

Grow75 的 v2.22 在 30 個有效開局共 13 勝、10 次死亡、7 次截止，其中 14 個失敗名額的終局體型低於 186。這份帳本不能判定死亡前是否剛好有 NPC 吞食。Grow77 單獨測試一個假說：在 v2.22 體型尚未免疫時，以兩個可見且有可靠幾何的 NPC 之相對位移預估近期吞食。如果合併後可能使該 NPC 對玩家構成危險，更新避讓用的體型上界。沿用父版食物路線、輸入及其他決策。v2.13 對照例逐欄相同。

在儲存庫根目錄，使用同一份遊戲、父版與候選執行下列操作。四組 v2.13 對照，並檢查 v2.22 靠近、遠離、距離過遠、影像剪裁、體型免疫情境。

```sh
root=docs/ocr/repro/grow-mobile-research
python "$root/grow77/build.py" "$root/grow75/ocr-grow75.html" /tmp/check-grow77.html
cmp /tmp/check-grow77.html "$root/grow77/ocr-grow77.html"
node "$root/grow77/test.cjs" "$root/grow75/ocr-grow75.html" "$root/grow77/ocr-grow77.html"
```

凍結時自然桌機開局為零。兩版原遊戲分開計算，各 30 有效局至少 15 勝。獨立驗收採可見成功及同局原生小數秒與體型。手機 Grow76 帳本獨立。
