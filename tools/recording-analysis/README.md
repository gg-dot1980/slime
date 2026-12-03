# 操作記錄分析頁

下載 `index.html` 並在瀏覽器開啟，或使用正式站的 `/recording-analysis`。選取 `slime-rec-1` 格式的 JSON，即可在本機檢視或匯出圖表、CSV 與 JSON。

已授權讀者使用 `client.mjs` 在自己的電腦簽署請求與下載資料。指令需要 Node.js 22 以上及 OpenSSL 3。

```sh
node client.mjs init --key reader.pem
node client.mjs public --key reader.pem
# 站主將公開 JWK 加入私人 slime.pub 並同步後
node client.mjs export --key reader.pem --out recordings.json
```

匯出的玩家操作與私鑰應保存在私人資料夾。[金鑰管理、AI 提示詞與記錄格式](../../docs/RECORDER.md)
