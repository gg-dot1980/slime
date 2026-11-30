# Grow58 手機研究的操作紀錄

此版從研究分支的階段式手機 runner 提交 `f2972d1192bd6e1fc01cbbacfdb045ad42332ce5` 複製四個執行檔。唯一執行差異是既有可見狀態快照多保存控制器回報的 `wallScout58`。欄位包含本局至此已實際套用的次數；控制器未提供欄位時保留 null。結算規則與輸入沿用原 runner。

驗證包含 11 個既有 runner、帳本及續跑測試，並對 4,608 組結算輸入比對兩版分類，均一致。這些均為離線測試，無自然開局。

從此目錄執行 `python run.py`。在同一研究分支的 `docs/ocr/repro/grow-mobile-joystick/README.md` 可查到 preflight、explore 與 confirm 命令和固定測試條件。
