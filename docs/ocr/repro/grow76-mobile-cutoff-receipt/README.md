# 手機截止與原生成績的時間差

Grow76 探索第 8 局，最後可見 HUD 剩餘 02:29、體型 179，原生計分另有 150.0273 秒、體型 178.72。帳本沒有足夠證據確定 POST 恰好抵達哪個函式。舊 runner 將這組證據標記為截止，獨立核對將其列為未核實。舊帳、原遊戲與 Grow76 的凍結程式維持原樣。

下一版測試工具保留畫面、原生成績、釋放收據與名額。若最後一次讀畫面顯示現場截止，釋放操作完成時卻已有原生分數，runner 將該局標成未知；若沒有原生分數且其餘證據完整，仍為截止。兩種情境均以相同輸入測過。既有的可見成功與原生小數秒判定仍由原計分檢查驗證。

用 Grow76 的凍結 verify 目錄建工作副本，自此目錄套用補丁後執行測試。只需 Python 及凍結套件，不啟動瀏覽器。

```sh
base=docs/ocr/repro/grow-mobile-research/grow76/verify
fix=docs/ocr/repro/grow76-mobile-cutoff-receipt
work=$(mktemp -d)
cp -R "$base/." "$work/"
patch -d "$work" -p1 < "$fix/run.py.patch"
patch -d "$work" -p1 < "$fix/test-receipts.py.patch"
python "$work/test-receipts.py"
```

手機終盤收益改動已另外登記私有固定開局配對診斷，見 paired-protocol.json。兩個版本分開，研究與留出組分開，桌機原帳結案後才使用單一瀏覽器。
