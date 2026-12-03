# Grow74 手機自然對局紀錄

本目錄記錄原版 v2.13、v2.22 的非玩家自動對局。凍結來源為 `56086bb66c00312e7db2304b573c2db00f6e1040`。逐局 `start-intent` 代表該名額已占用，`native-start` 表示已觀察到原生遊戲啟動；最新名額若還沒有 `result`，應維持未結算或依原帳本確認未知。兩個階段、兩個遊戲各自計分。

`explore/progress.json` 及之後有資格開啟的 `confirm/progress.json` 提供各版已占、已啟動及各種結果筆數。每個 `slot-*.json` 留下輸入規格、逐局實際載入雜湊、可見終局、原生小數秒數與體型，以及搖桿／加速釋放狀態。編號與時間均來自原始 SQLite 事務。公開檔以欄位白名單匯出；原始網址、查詢字串、執行憑證及錯誤全文均未匯出。

握有原始私人 SQLite 的驗證人可用 `python export.py <帳本目錄> <輸出目錄>` 重建同一事件截止點的公開證據。每個 sourceEventSha256 為凍結記錄之規範化原始五欄及換行的 SHA-256，sourceEventPrefixSha256 涵蓋該快照截止的完整原始事件序列。獨立核對時應回讀原始帳本及固定提交，逐局比較可見結算、精確秒數與可信觸控收據。

## 第五名額後的續接

第五名額已有原生開始及終局資料。實體搖桿超出不確定獵物限時，凍結 runner 記為 unknown，保留此名額並停止當次執行。當時第六至第八名額尚未啟動。從相同原始帳本重新執行時，`verify/run.py` 會在 `len(states)+1` 繼續，已結算的第五名額不能重測或補勝。兩個階段由凍結的 `verify/mobile_ledger.py` 分別管理，`qualifying_exploration` 要求每個探索結果都具備可驗證的觸控與完整成果，因此本版無法進入獨立確認。後續原名額仍依此目錄的原生開始及結果判讀。[凍結 runner](https://github.com/gg-dot1980/slime/tree/56086bb66c00312e7db2304b573c2db00f6e1040/docs/ocr/repro/grow-mobile-research/grow74/verify)

## 探索終局

唯一原帳本已完成八次原生啟動及八筆名額結算，共 224 個事件。v2.13 四個名額中確認 0 勝、2 次截止、1 次死亡、1 次未知；v2.22 四個名額中確認 0 勝、3 次截止、1 次死亡。第五名額保留原本的未知。兩版均未達各 2 勝，獨立 12 局確認開局數為 0。完整原始事件序列的 SHA-256 是 `4b2abbf1896da0f8442485453bf86af71812268a54c64b09baa92dbee3ac2d18`。[逐版結果](explore/progress.json)
