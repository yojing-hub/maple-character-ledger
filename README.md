# 蘇迷媞記帳

[開啟帳本](https://yojing-hub.github.io/maple-character-ledger/)

新臺幣與楓幣收支分開計算。用同一個 ChatGPT 帳號登入後，紀錄儲存在私人雲端帳本，跨裝置同步。

## 使用

- 新增、修改、刪除、分類分析、日期與分類篩選。
- 開啟頁面、回到頁面和每 10 秒自動同步；可手動點「已同步」重新整理。
- 兩台裝置同時修改同筆資料時，過期版本會被拒絕，避免覆蓋。
- 刪除可在 15 秒內復原；舊備份不會復活已刪除紀錄。
- JSON 備份／合併匯入，CSV 匯出。

GitHub Pages 保留為入口。若舊裝置有本機紀錄，先下載，再到雲端帳本的「備份」匯入。既有本機資料不會自動刪除。

## 部署

完整網站運行於 Sites 的 Cloudflare Worker 與 D1。Sites 負責登入，伺服器以受信任的使用者 ID 隔離紀錄；瀏覽器不能指定帳本擁有者。GitHub 儲存庫只保存程式，不含帳目、資料庫或登入憑證。

- `site/`：精簡介面
- `cloud/server.js`：帳號驗證、版本檢查與資料庫操作
- `cloud/build.mjs`：將介面與邏輯打包成 Worker
- `drizzle/`：雲端資料庫結構遷移
- `index.html`、`migration.js`：GitHub Pages 入口及舊資料搬移
- `tests/`：計算、跨裝置、帳號隔離與衝突測試

Node.js 24 以上，不需安裝依賴。

```sh
npm test
npm run build
npm start
```

本機預覽位於 `http://127.0.0.1:5190/`，使用僅限本機的測試帳號和 SQLite；**不代表已驗證真實手機登入**。正式版身分完全由 Sites 提供。本機測試資料不會被上傳。

## 角色圖

角色來源：[MapleKit：蘇迷媞](https://maple-kit.com/character/%E8%98%87%E8%BF%B7%E5%AA%9E)。使用原角色頁顯示的 NEXON 公開圖像，失效時顯示葉片圖示。本專案為非官方個人工具；角色和遊戲圖像權利屬其原權利人。
