# 🍳 Kitchen AI Lite | 智慧廚房

> **🚀 Live Demo：[點此進入線上展示](https://L3X1911-cell.github.io/Ultimate-AI-Fridge-031901/)**

一款以「人本設計」為核心的智慧冰箱管理 Web App。透過 AI 神經網路辨識食材、推薦料理，並支援 Google Drive 雲端備份，讓食材管理成為日常生活的一部份。

---

## ✨ 核心功能

### 🧠 神經網路視覺辨識 (Neural Vision)
- **離線即時辨識**：整合 YOLOv8 ONNX 模型，在瀏覽器本地執行，影像絕不上傳，隱私最佳化。
- **靈敏度動態控制**：「辨識靈敏度滑桿」可即時調節信心門檻，適應不同光線環境。
- **FP16 知識蒸餾模型**：以極小的模型體積（適合瀏覽器加載），達到接近大型模型的辨識精準度。
- **品質異常偵測**：自動標記疑似損壞或過期的食材，並同步至耗損數據統計。

### 📦 智慧庫存管理 (Smart Inventory)
- **FIFO 先進先出**：根據食材登錄時間自動分批，同名食材相差超過 1 小時自動視為獨立批次。
- **冷藏 / 冷凍切換**：庫存可按儲存類型分類管理。
- **批次追蹤**：清楚顯示每批食材的登錄時間，確保先用舊食材。

### 👨‍🍳 雙軌食譜生成 (Dual Recipe Engine)
- **本地智慧推薦**：從內建 100 道台灣家常料理資料庫中，根據選定食材自動比對推薦（最多 4 道），不耗用 API 額度。
- **AI 創意生成**：串接 Google Gemini API，根據現有食材生成 3 道客製化家常食譜，`temperature=0` 確保食譜實用不創意。
- **嚴格限制**：AI 食譜嚴禁「融合料理」、「特殊食材」，只生成最標準的台灣家常菜。
- **料理步驟**：每道食譜均附詳細烹飪步驟、食材替代建議與零廢棄小撇步。

### ☁️ Google Drive 雲端同步 (可選功能)
- **用戶自帶雲端 (BYOC)**：資料存在**用戶自己的** Google Drive，開發者無法存取。
- **drive.file 最小權限**：僅存取本 App 建立的資料夾，不觸碰 Drive 內其他任何檔案。
- **離線優先**：無網路時使用 localStorage，有網路時自動同步，互不影響。
- **未設定時正常降級**：未申請 OAuth Client ID 時，「Google 登入」按鈕顯示設定提示，App 其他所有功能不受影響。

### 🔔 智慧通知 (Smart Notifications)
- 食材到期自動提醒（可在設定中開關）。
- 操作反饋通知（食譜生成、帳號同步等）。

### 🎨 介面設計
- **深色 / 淺色模式**：可在管理中心切換。
- **無障礙縮放**：最高支援 200% 介面縮放，rem 自適應佈局，文字始終銳利。
- **手機優先**：彈窗具空間壓縮邏輯，200% 縮放下依然可操作。

---

## 🛠️ 技術棧

| 類別 | 技術 |
|---|---|
| 前端框架 | React 18 + TypeScript + Vite 7 |
| 樣式 | TailwindCSS v4 + Framer Motion |
| AI 辨識 | ONNX Runtime Web (WASM / WebGL) |
| AI 食譜 | Google Gemini API (via direct fetch) |
| 身分驗證 | Google Identity Services (GIS) |
| 雲端同步 | Google Drive API v3 |
| 狀態管理 | React Context API |
| 資料持久化 | localStorage（本地）+ Google Drive JSON（雲端，可選）|
| 部署 | GitHub Pages (gh-pages) + PWA |

---

## 🚀 本地開發環境建置

### 前置需求
- [Node.js](https://nodejs.org/) v18 或 v20 LTS

### 步驟
```bash
# 1. 進入專案目錄
cd 2026031401-main

# 2. 安裝依賴（勿直接拷貝 node_modules）
npm install

# 3. 建立環境變數設定檔
cp .env.example .env
# 用記事本開啟 .env 並填入你的 API Key

# 4. 啟動開發伺服器
npm run dev
```

> 建議使用 **Google Chrome** 或 **Microsoft Edge** 以獲得最佳 WebGPU / WebGL 加速效能。

---

## 🔑 環境變數設定

參考 `.env.example` 建立 `.env` 檔案：

```env
# Google Gemini API Key（AI 食譜生成用）
# 取得：https://aistudio.google.com/app/apikey
# 多組 Key 逗號隔開：KEY1,KEY2
VITE_LLM_API_KEY=your_gemini_api_key_here

# Google OAuth Client ID（Google 登入 + Drive 備份用，可選）
# 取得：https://console.cloud.google.com/apis/credentials
# 建立「網頁應用程式」OAuth 2.0 用戶端 ID
# 需同時開啟：Google Drive API
# 未填寫時 App 正常運作，僅 Google 登入功能無法使用
VITE_GOOGLE_CLIENT_ID=your_oauth_client_id.apps.googleusercontent.com
```

> **安全說明**：`.env` 已被 `.gitignore` 排除，金鑰不會被 push 至 GitHub。

---

## 🚢 GitHub Pages 部署

```bash
npm run deploy
```

若要讓 Gemini API 預設生效（不需使用者手動輸入 Key），需設定 GitHub Secrets：
1. 前往倉庫 **Settings → Secrets and variables → Actions**
2. 新增 `VITE_LLM_API_KEY`（值為你的 Gemini Key）
3. 新增 `VITE_GOOGLE_CLIENT_ID`（值為你的 OAuth Client ID，可選）
4. 下次 push 後 GitHub Actions 自動注入

---

## ☁️ Google Drive 同步設定（開發者，一次性）

此為可選功能，未設定時 App 依然完整可用。

1. 前往 [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. 建立「OAuth 2.0 用戶端 ID」→ 類型選「**網頁應用程式**」
3. 在「授權的 JavaScript 來源」加入：
   - `http://localhost:5173`（本地開發）
   - `https://你的GitHub-Pages網址`（線上）
4. 前往「已啟用的 API 和服務」→ 搜尋並啟用 **Google Drive API**
5. 複製 Client ID，填入 `.env` 的 `VITE_GOOGLE_CLIENT_ID`

啟用後，使用者可在「管理中心」用自己的 Google 帳號登入，冰箱資料自動備份至其**個人的** Google Drive（`/Kitchen AI Data/` 資料夾）。

---

## 📁 專案結構

```
src/app/
├── services/
│   ├── IngredientContext.tsx   # 全域狀態管理（核心）
│   ├── authService.ts          # Google OAuth 登入
│   ├── driveService.ts         # Google Drive 讀寫
│   ├── llmService.ts           # Gemini API 食譜生成
│   ├── yoloService.ts          # ONNX 模型推論
│   ├── notificationService.ts  # 通知管理
│   └── hapticService.ts        # 觸覺反饋
├── pages/
│   ├── Scanner.tsx             # 食材掃描頁
│   ├── Inventory.tsx           # 庫存管理頁
│   ├── Recipes.tsx             # 食譜推薦頁
│   ├── RecipeDetail.tsx        # 食譜詳情頁
│   ├── Saved.tsx               # 收藏 & 統計頁
│   └── Profile.tsx             # 管理中心（設定 + 登入）
├── components/                 # 可復用 UI 元件
│   ├── MainLayout.tsx
│   ├── BottomNav.tsx
│   └── ...
└── data/
    └── recipes.ts              # 100 道本地台灣家常料理資料庫
```

---

## 🔒 安全與隱私聲明

- **YOLO 辨識**：100% 本地執行，影像絕不離開裝置。
- **庫存與設定**：預設存於用戶瀏覽器 localStorage，不經過任何伺服器。
- **Google Drive 備份**：使用 `drive.file` 最小權限，App 只能存取它自己建立的 JSON 檔案，開發者無法存取用戶 Drive 的其他內容。
- **Gemini API Key**：前端 Bundle 中的 Key 對技術用戶有被提取之風險；建議啟用 Google AI Studio 的 API 使用報表與配額限制，或讓用戶自行填入私有 Key（最安全）。

---

## 🌟 聯絡與支援

如有任何問題歡迎回報或開 Issue。
