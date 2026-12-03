# Grow74 手機自然對局獨立覆核

`review.py` 只使用 Python 標準函式庫。從檔案重新計算獨立候選、兩份原版遊戲與凍結依賴的雜湊，並以 SQLite 唯讀交易逐筆核對正式帳本。同一局要有來源、開始、可見畫面、可信雙指與停止釋放的證據。過關的小數秒、終局體型須與原遊戲的逐局成績收據及可見成功結算相符。探索及確認的分母、遊戲版本與原始事件摘要分開核對。

```sh
python review.py --release "$FROZEN_RELEASE" --game-root "$ORIGINAL_SRC" \
  --repo "$PUBLIC_CHECKOUT" --commit "$FROZEN_COMMIT" \
  --expected-sha256 "$HTML_SHA256" --explore "$EXPLORE_DB" --confirm "$CONFIRM_DB"
```

尚未建立確認階段時省略 `--confirm`。若某個已知帳本遺失，仍傳入它的原路徑，工具會報 `UNVERIFIABLE`，保留名額狀態供調查。單純省略路徑只表示沒有把該帳本交給覆核。結果中的 `verifiedWins` 統計已有證據的勝局，完整分母尚未建立前 `winsOverPlanned` 和 `verifiedWinPercent` 會是空值。`unverifiedReserved` 是已預留且仍缺合格終局的局數。

| 結果 | 結束碼 | 意義 |
|---|---:|---|
| PASS | 0 | 探索雙版各至少 2/4，獨立確認雙版各至少 6/12；每局及兩階段關聯已核對。 |
| NOT_MET | 1 | 已完整核對的階段至少一個版本未達門檻。 |
| INCOMPLETE | 2 | 階段尚無帳本或已有局數仍待完成。 |
| UNVERIFIABLE | 3 | 帳本遺失、不符凍結規格、收據不足、已占用名額結果未知，或前後證據矛盾。 |

核對以私有帳本所保存的瀏覽器收據為依據。每局回傳複核後的類別和名額，確認階段另外重算完整探索 journal digest、比對提交順序、獨立頁面載入及每個原生 run 的識別雜湊。原始影格與隱私資料保留在既有的授權範圍。合成回歸只驗證工具行為；從覆核工具目錄執行 `python test_review.py --release "$FROZEN_RELEASE" --game-root "$ORIGINAL_SRC"` 可覆蓋成功門檻、單版失敗、分秒邊界、兩階段錯配、收據缺失或竄改、未結束名額及遺失帳本。

## 用公開的逐局資料交叉核對

只有公開檔案時，可從相同研究分支取得 `docs/ocr/repro/grow74-mobile-natural-20261203/` 的逐局快照。將 `--public` 指向含 `explore/`、`confirm/` 的實際目錄，再核對它與獨立覆核報告是否屬於同一個事件截止點。兩者的 `eventsSha256`／`sourceEventPrefixSha256`、事件數和凍結提交須相符。公開檔的私有欄位維持省略，逐局公開終局與輸入欄位可直接重算。

```sh
python check-public.py --report review.json --public "$PUBLIC_EVENTS" --phase explore
```
