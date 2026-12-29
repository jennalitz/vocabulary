# 英文單字背誦 App

使用 Vite + 原生 HTML / CSS / JavaScript 打造的英文單字背誦工具。資料儲存在瀏覽器 `localStorage`，不需要後端伺服器；可選擇透過 GitHub 私人 Gist 跨裝置同步。

## 功能總覽

- **單字管理**：手動新增（含批次新增）、編輯、刪除單字；支援 Excel（.xlsx / .xls）匯入，匯入前會顯示預覽及成功／失敗／重複筆數；提供清除全部單字功能（需二次確認）。
- **備份與還原**：以 JSON 檔在不同裝置間搬移單字與學習紀錄（合併，不刪除現有資料）。
- **跨裝置同步（選用）**：以 GitHub 權杖（僅需 `gist` 權限）將單字、熟悉度與錯題雙向同步到使用者自己的私人 Gist；採三方合併，刪除也會同步。設定方式見 `手機操作說明.md`。
- **手機使用**：可加入主畫面，離線也能開啟。操作方式見 `手機操作說明.md`。
- **背誦單字**：卡片式單字卡，預設只顯示英文，點擊卡片或「顯示答案」按鈕才顯示中文與例句；提供英文發音、搜尋、隨機排序、上一個／下一個、進度顯示、標記已熟悉／需加強。
- **單字測驗**：支援「看中文選英文」與「看英文選中文」兩種模式，四選一，可選擇 5 / 10 / 20 / 全部題數；即時顯示對錯與正確率，答錯自動加入錯題複習區；結束後可再測一次、前往複習或返回首頁。
- **錯題複習**：列出所有測驗答錯的單字，顯示答錯次數，可個別標記「已學會」移出清單，或一次清空（需二次確認）；沒有錯題時顯示空狀態畫面。

## 安裝與啟動

需先安裝 [Node.js](https://nodejs.org/)（建議 v18 以上）。

```bash
# 安裝套件
npm install

# 啟動開發伺服器
npm run dev
```

啟動後於瀏覽器開啟終端機顯示的網址（預設 `http://localhost:5173`）。

打包正式版：

```bash
npm run build
```

建置結果會輸出到 `dist/` 資料夾；可用 `npm run preview` 在本機預覽正式版建置結果。

## Excel 匯入格式

匯入檔案需為 `.xlsx` 或 `.xls`，**第一列必須是欄位名稱**，支援以下欄位名稱（不分大小寫）：

| 欄位用途 | 可接受的欄位名稱 |
| --- | --- |
| 英文單字（必填） | `english`、`英文`、`單字` |
| 中文翻譯（必填） | `chinese`、`中文`、`翻譯` |
| 英文例句（選填） | `example`、`例句` |

匯入時會：

1. 顯示資料預覽表格，標示每一列是否格式正確。
2. 略過完全空白的列。
3. 英文單字重複（不分大小寫）的資料視為重複，不會重複加入。
4. 匯入完成後顯示成功、失敗、重複三種筆數統計。

專案根目錄提供 `sample-vocabulary.csv` 作為欄位格式範例，可用 Excel／Numbers／Google試算表開啟後另存為 `.xlsx` 再匯入測試。

## 資料儲存方式

所有資料儲存在瀏覽器的 `localStorage`，共使用四個 key：

- `vocabulary_words`：所有單字資料
- `vocabulary_review`：錯題複習清單（單字 id 陣列）
- `vocabulary_settings`：使用者設定（例如上次選擇的測驗模式與題數）
- `vocabulary_sync`：同步設定（權杖、Gist id、上次同步的內容）；未開啟同步時不存在，也不會寫入備份檔

每筆單字資料結構如下：

```js
{
  id: '唯一識別碼',
  english: '英文單字',
  chinese: '中文翻譯',
  example: '英文例句',
  familiar: false,      // 是否已標記為熟悉
  wrongCount: 0,         // 測驗中答錯次數
  createdAt: 1690000000000, // 建立時間戳記
}
```

首次開啟 App 時，若尚無任何資料，會自動帶入 12 筆預設示範單字。

## 發音功能

使用瀏覽器原生 Web Speech API（`SpeechSynthesisUtterance` / `window.speechSynthesis`），語言固定為 `en-US`，會優先選擇系統中語言為 `en-US` 或 `en-GB` 的語音。播放新單字前會自動取消前一個尚未播放完的語音。若瀏覽器不支援語音合成功能，發音按鈕會顯示提示訊息於主控台，不會造成錯誤。

## 專案結構

```
src/
  main.js                 App 進入點，處理首頁與畫面切換
  style.css                全域樣式
  data/
    sampleWords.js          預設示範單字
  services/
    storage.js               localStorage 讀寫（含資料損毀防護）
    speech.js                 Web Speech API 封裝
    excel.js                   Excel 檔案解析（xlsx 套件）
    backup.js                  備份與還原
    sync.js                    跨裝置同步（GitHub Gist）
    syncMerge.js               同步的三方合併規則
  modules/
    vocabulary.js             單字管理畫面與邏輯
    study.js                  背誦單字（單字卡）畫面與邏輯
    quiz.js                   單字測驗畫面與邏輯
    review.js                 錯題複習畫面與邏輯
    syncPanel.js              同步狀態與設定卡片
  utils/
    dom.js                    安全建立 DOM 元素的輔助函式（避免 innerHTML）
    id.js                     唯一 id 產生器
    modal.js                  確認視窗元件
    router.js                 畫面掛載／卸載器
    shuffle.js                 陣列洗牌工具
```

## 技術重點

- 全程使用原生 JavaScript（ES Modules），未使用 React / Vue 或任何前端框架。
- 所有 DOM 內容皆透過 `document.createElement` 與 `textContent` 建立，避免以 `innerHTML` 插入未經處理的使用者輸入內容，降低 XSS 風險。
- `localStorage` 讀取時皆以 `try/catch` 包裹 JSON 解析，資料損毀時自動還原為安全的預設值，不會導致頁面白畫面。
- Excel 匯入會過濾空白列，並個別標示每一列的錯誤原因（缺少必要欄位等）。

## 已知相依套件安全性提示

`xlsx`（SheetJS）npm 套件目前有已知的安全性公告（原型污染 / ReDoS），官方尚無修補版本。由於本 App 僅在使用者本機瀏覽器中解析使用者自行選擇的檔案（不會上傳至伺服器、不處理不受信任的遠端來源），實際風險有限；若後續有官方修補版本釋出，建議升級 `xlsx` 套件版本。
