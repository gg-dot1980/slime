# Grow75 桌機 OCR4 獨立複核

**本批未達桌機發布門檻。** 兩版各完成 30 個有效自然對局，v2.13 為 21 勝，v2.22 為 13 勝。v2.22 距每版至少 15 勝的條件差 2 勝。[最終帳本與收據](https://github.com/gg-dot1980/slime/tree/9aed484f909bb9ea99dc9e153efb56ae9dea4f29/docs/ocr/repro/ocr4-grow75-qhd-20261203)

| 版本 | 預留／已驗原生開局 | 有效 | 150 秒內勝 | 死亡 | HUD 截止 | 無效／中斷 |
|---|---:|---:|---:|---:|---:|---:|
| v2.13 | 30／30 | 30 | 21 | 1 | 8 | 0／0 |
| v2.22 | 30／30 | 30 | 13 | 10 | 7 | 0／0 |

## 逐局核對

在新的 Git 目錄直接抓取受測碼、事前登記和終局提交。複核程式各自從原始 JSONL 拆出預留、原生開局與終局，重算兩版分母及勝負。60 個原生開局指紋均不同，45 個可見結算各有同局原生小數秒與體型，15 個未結算的截止都讀到原版剩餘時間 02:29。每個有效局均有鍵盤輸入、2250×1308 畫布與停止後釋放收據。公開 evidence.json 的 60 個逐局物件、終局收據與原帳完全一致。四個帶有 v2.22 收尾食物路線的取樣出現在第 4、22、38、60 局，其中兩勝、兩截止。取樣間隔約五秒，未記到的短暫動作仍有可能發生。

受測 HTML 由該提交的 Grow55 父版與 Grow43 食物路線模組重新建置，125,956 個位元組與凍結檔一致。簽入 Git 的兩份原遊戲、檢查程式、執行器與事前協議均核對 SHA-256。原版遊戲從自然動畫時鐘累加遊戲秒數；測試端只從原版畫布／HUD 與同局原生計分取證。可見結算另有原生小數秒，依實際秒數判定 150 秒界線。HUD 截止列中的 150 表示驗收期限。原生按鍵處理器由頁面送出的 JavaScript 鍵盤事件驅動，鍵盤收據記錄輸入及釋放的摘要。原始按鍵串流、未取樣影格及自然亂數初態無從自這份公開帳本還原。這一輪複核啟動遊戲數為 0。

crosscheck.py 的作者亦曾撰寫事前的 verify.py，這次改以獨立程式與 Git 原始物件重算。另一位未參與策略、執行器及前述檢查器的覆核者另外核對取證鏈、逐局結果及跨快照前綴，並交付其程式與收據。

## 重做

從含有本檔與 crosscheck.py 的目錄執行，需 Git 及 Python 標準函式庫。本次覆核環境為 CPython 3.12.16、Git 2.56.1。

```sh
git init --bare clean.git
git -C clean.git remote add origin https://github.com/gg-dot1980/slime.git
git -C clean.git fetch --depth=1 origin \
  65cc9f271fc41541c1fb6e1f5fd36d48f9df6c5f:refs/heads/registration \
  d7352933ee343d3940b41801e7a9708f9db869bd:refs/heads/candidate \
  9aed484f909bb9ea99dc9e153efb56ae9dea4f29:refs/heads/evidence
python3 crosscheck.py clean.git 9aed484f909bb9ea99dc9e153efb56ae9dea4f29 --write recalculated.json
cmp recalculated.json crosscheck.json
```
