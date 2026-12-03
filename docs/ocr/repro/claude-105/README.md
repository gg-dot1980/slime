# claude-105：小地圖大小校正、嚴格配對（決定性 iPhone，無效）

2026-12-03（台灣時間）。分支 `ocr`。凍結來源見 [freeze.json](freeze.json)，數據見 [exploration.json](exploration.json)。

C38.mem105: as claude-104 but with the raw dot size (no x1.058), tracks seen within 1 s only, and only bodies whose clipped read is not above the remembered size. Otherwise claude-104.

## 結果（決定性 iPhone v2.22，種子 72001～72010，和 claude-100 同種子）

改用原始點大小、只配 1 秒內看過且讀數不超過的身體後，10 局只配到 20 個取樣，行為和 claude-100 逐幀相同。

沒有做真實時間評比。
