# Grow55 桌機 OCR4 驗收

測試對象是已凍結 Grow55（f471ad478cea50a27119c97f68bf83b405dc53f5）。雙版各跑 30 局，分開計分，每版至少 15 次於 150 遊戲秒內達體型 200 且出現可見成功結算。關閉瀏覽器、控制器自行停用、鍵盤未釋放或缺少結算證據均保留為無效紀錄，依協議在批末補跑。排行榜使用本機隔離服務；遊戲原碼、自然亂數、時鐘及控制器與凍結檔一致。每次只執行一局，每個名額使用全新的瀏覽器 context。原生遊戲會在結算時送出有小數位的時間與體型到本機，分析端核對可見成功畫面。桌機原版報告、手機樣本與本批分開計數。

取回指定提交之下三個 protocol.json 所列來源檔，保留原路徑。從 Linux x86-64 環境使用 Python 3.12.16、Playwright 1.62.0、Chrome Headless Shell 158.0.8127.91。每次啟動會核對來源雜湊；正式批另比對凍結工具、核心環境與帳本身分。瀏覽器路徑可用安裝位置取代。先測試兩版 4 秒鍵盤與停止，再於不同帳本開始或接續正式批。封帳需由另一位執行者核對所有名額、結果及計數。

```sh
python -m pip install playwright==1.62.0
python run.py --repo "$CHECKOUT" --chrome "$CHROME_BIN" --out "$RUNS/preflight.jsonl" --smoke
python run.py --repo "$CHECKOUT" --chrome "$CHROME_BIN" --out "$RUNS/natural-desktop.jsonl"
```

手動停止可按 Ctrl+C。已占用的名額保留；接續同一帳本時不重用尚無結果的名額。正式批完成前，沒有可宣稱的驗收結果。
