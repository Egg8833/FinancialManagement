# 高隱私模式（選用端對端加密）+ 最小揭露提醒 設計

- 日期：2026-12-07
- 狀態：**規格草案，尚未決定是否實作**（列在 TODO.md，之後再評估）
- 未經 builder check；實作前應再審一次

## 1. 目的與動機

登入後財務資料存在 Neon，現有權限隔離已足以防止「使用者互看」（所有查詢以 session userId 過濾）。
剩下的疑慮是：**營運者或拿到 `DATABASE_URL`／Neon／Vercel／GitHub 權限的人，可以讀到所有人的明文財務資料**。

目標：讓在意隱私的使用者可選擇「連營運者都看不到」，同時保留最重要的主動提醒（尤其質押追繳）。

## 2. 目標 / 非目標 / 反目標

**目標**
- A：選用「高隱私模式」。開啟後財務資料在瀏覽器加密才上傳，伺服器只存密文。
- B：高隱私模式下，瀏覽器算好「觸發條件」以明文交給伺服器，排程只依觸發條件寄提醒，信件不含金額。
- 跨裝置同步照常運作。
- 未開啟的使用者行為完全不變。

**非目標**
- 不改訪客模式（本來就只存本機）。
- 不加密登入身分（Google email、使用者 id）。
- 不隱藏資料「結構」：筆數、row id、app_state 鍵名、快照日期、更新時間仍可見。

**反目標（做了等於失敗）**
- 伺服器任何時候能取得解密金鑰（含「代管備援金鑰」）。
- 開啟後仍有舊分頁或舊程式把明文寫回伺服器。
- 使用者在不知情下失去資料（未確認保存復原碼就啟用）。

## 3. 已決定事項（與使用者討論定案）

| 項目 | 決定 |
|---|---|
| 是否強制 | 選用（A），預設關閉 |
| 忘記密語 | **密語 + 復原碼**：任一可解鎖；兩者皆遺失則資料永久無法開啟 |
| 解鎖頻率 | **預設本裝置記住、登出清除**；設定可改為「每次開啟都輸入」 |
| 持股代號可否明文交給伺服器 | **可以**（代號、股價為公開資訊，無金額） |
| 加密粒度 | **逐筆加密**（每個資產、負債、快照、app_state 鍵各自加密） |

### 考慮過的做法（加密粒度）

| 做法 | 取捨 | 結果 |
|---|---|---|
| ① 逐筆加密 | 沿用現有同步、樂觀鎖、逐筆寫入；結構（筆數、id）外露 | **採用** |
| ② 全部打包成一個加密檔 | 結構也隱藏；但每次改動要上傳整包（快照可達數 MB，撞 4MB 上限），多裝置只能整包覆蓋，同步需重寫 | 否 |
| ③ 只加密部分欄位 | 結構外露、每種型別各自規定、新增欄位易漏加密 | 否 |

### 排程功能取捨（決定採 B）

| 功能 | 一般模式 | 高隱私模式 |
|---|---|---|
| 質押維持率警示 | 伺服器算維持率 | 依觸發價寄信，信中只寫「可能已低於警戒線，請開 app 確認」 |
| 信用卡／保費提醒 | 同現行 | 依繳款日寄信，信中只有卡片／保單名稱，無金額 |
| 除息提醒 | 同現行 | 依持股代號清單查除息日寄信 |
| 股價警示 | 同現行 | 依「代號 + 警示價 + 方向」寄信 |
| 定期資產報表 | 完整報表 | 只寄「本期報表已可查看，請開 app」 |
| 每日自動快照（cron） | 伺服器補記 | **不做**；只在使用者開 app 時補記（`useAutoDailySnapshot` 已有），沒開的日子走勢圖有空缺 |
| 手動「寄送報表」 | 伺服器計算 | **隱藏**（伺服器無法計算；若改瀏覽器算再寄，內容仍會經過伺服器） |

觸發條件只在使用者開 app 時重算；設定頁顯示「提醒條件最後更新：日期」。每項提醒可個別關閉，全關則伺服器不收任何觸發條件。

## 4. 威脅模型（必須在 UI 與隱私權頁誠實告知）

**可防**
- 資料庫外洩、備份外洩、營運者直接查資料庫。
- 拿到 Neon 權限的第三方。

**不可防**
- **營運者（或取得部署權限者）改寫前端程式竊取密語**：網頁型 E2EE 的固有限制，瀏覽器每次載入的 JS 由伺服器提供。
- 使用者裝置被入侵、或已解鎖的裝置被他人使用。
- 結構資訊外露（筆數、鍵名、快照日期、更新時間）。
- 觸發條件明文：持股代號、警示價、質押觸發價、繳款日、卡片／保單名稱。
- 開啟前的明文仍在 Neon 還原紀錄中保留一段期間（免費方案約 1 天、付費約 7 天）。
- 弱密語：伺服器保存「用密語包起來的資料鑰匙」與 salt，營運者可離線暴力破解，因此需強制最低強度（見 §5.2）。

## 5. 加密設計

### 5.1 金鑰階層

```
DEK（資料鑰匙，AES-256-GCM，隨機產生，不離開瀏覽器明文形式）
 ├─ 以 KEK_pass 包裝 → wrappedDekPass   （存伺服器）
 └─ 以 KEK_rec  包裝 → wrappedDekRec    （存伺服器）

KEK_pass = PBKDF2-SHA256(密語, saltPass, 600,000 次)      → AES-KW 或 AES-GCM 包裝
KEK_rec  = HKDF-SHA256(復原碼 256-bit, saltRec)          （復原碼本身高熵，不需慢雜湊）
```

- 全部使用瀏覽器內建 WebCrypto，不加套件、不放寬 CSP（Argon2 需 wasm 與 `'wasm-unsafe-eval'`，故不採用）。
- 變更密語：用現有 DEK 重新包裝 → 只更新 `wrappedDekPass`，資料不必重加密。
- 用復原碼重設：解開 `wrappedDekRec` 取得 DEK → 設新密語 → 更新 `wrappedDekPass`。
- 重新產生復原碼：需已解鎖；產生新碼並更新 `wrappedDekRec`。

### 5.2 密語與復原碼

- 密語最少 10 字元，並顯示強度提示；太常見的組合拒絕。
- 復原碼：32 bytes 隨機數 → Crockford Base32，每 4 字元一組（約 13 組）。
- 啟用精靈要求使用者「下載文字檔或列印」，並抽 2 組要求輸入，確認已保存才能完成。

### 5.3 密文格式（envelope）

每筆資料的 `data` 欄位改存：

```json
{ "enc": 1, "iv": "<base64 12 bytes>", "ct": "<base64>" }
```

- `id` 維持明文（是資料表主鍵的一部分，也是樂觀鎖與逐筆寫入的依據）。
- AAD（附加驗證資料）= `"<userId>|<table>|<id>"`，防止伺服器把 A 筆密文搬到 B 筆或別人名下。
- 明文為原本的整個 entity JSON（含 id）；解密後驗證 id 與外層一致。

### 5.4 裝置端金鑰保存

- **記住模式（預設）**：DEK 以 `extractable: false` 的 `CryptoKey` 存在 IndexedDB；登出（`signOutAndClear`）與刪除帳號時清除。
- **每次輸入模式**：DEK 只放記憶體，關閉分頁即消失。
- 此設定屬於單一裝置的偏好，存 localStorage，不同步。

## 6. 伺服器端改動

### 6.1 新資料表

```
vaults
  user_id         text PK, FK users.id ON DELETE CASCADE
  status          text  -- 'migrating_on' | 'active' | 'migrating_off'
  kdf             jsonb -- { alg: 'PBKDF2-SHA256', iterations, saltPass, saltRec }
  wrapped_dek_pass text
  wrapped_dek_rec  text
  key_version     integer  -- 包裝參數升級用
  updated_at      timestamptz

notify_triggers
  user_id     text PK, FK users.id ON DELETE CASCADE
  data        jsonb   -- 見 §7
  updated_at  timestamptz
```

vault 中沒有任何可解密資料的東西（包裝後的 DEK 必須有密語或復原碼才能解開）。

### 6.2 API

- `GET /api/user/vault`：回傳 status、kdf 參數、兩份 wrapped DEK（解鎖需要）。
- `POST /api/user/vault`：建立（status = `migrating_on`）。
- `PATCH /api/user/vault`：更新包裝（變更密語、重產復原碼）、轉換 status。
- `DELETE /api/user/vault`：關閉模式完成後刪除。
- `PUT /api/user/triggers`：整包取代觸發條件；`DELETE` 清除。
- 全部沿用 `requireUserId`、`limitUserWrite`、`readJsonBody`、zod 驗證。

### 6.3 寫入強制規則（防止明文外洩的關鍵）

在 `entityHandlers` 的寫入路徑加一層檢查：

| vault 狀態 | 明文寫入 | 密文寫入 |
|---|---|---|
| 無 | 接受 | 拒絕（422 `vault_inactive`） |
| `migrating_on` / `migrating_off` | 接受 | 接受 |
| `active` | **拒絕（409 `vault_required`）** | 接受 |

- 前端收到 `vault_required` → 整頁重新載入並進入解鎖畫面（處理「開啟前就打開的舊分頁」）。
- 密文模式下 zod 只驗證 envelope 外型與大小，不驗證內容。
- 快照：密文模式下 GET 不做 `summarizeSnapshot`、寫入不做 `preserveSnapshotDetail`（伺服器讀不到 detail）。前端在高隱私模式下一律持有並寫回完整快照。完整列表一年約數百 KB，可接受；若太大，再考慮把 detail 拆成另一筆。

### 6.4 排程

- `runDailyCheck`：先查 vault；`active`（或 migrating）的使用者**不呼叫** `computeUserReport`，改走 `notify_triggers` 分支（§7）。
- `runDailySnapshot`：跳過有 vault 的使用者。
- `prefetchAllQuotes`：目前從 `app_state.stockItems` 抓所有代號；改為一般使用者照舊，高隱私使用者從 `notify_triggers` 取代號。
- `parseFinancialState` 遇到 envelope 要安全略過（防禦性，正常流程不會走到）。
- 刪除帳號：兩張新表以 cascade 一併刪除。

## 7. 觸發條件（notify_triggers.data）

```ts
{
  version: 1,
  computedAt: '2026-12-07',          // 顯示「提醒條件最後更新」
  pledge?: {                         // 每個質押平台一筆
    platform: string;                // 使用者自訂平台名稱（明文，可接受）
    basket: { symbol: string; weight: number; refPrice: number; currency: string }[];
    // weight = 該股擔保市值占比（加總 = 1），不含股數與金額
    warnDrop: number;                // 擔保組合市值跌幅達此比例 → 警戒
    dangerDrop: number;              // 跌幅達此比例 → 追繳
  }[];
  bills?: { key: string; label: string; dueDate: string; kind: 'card' | 'premium' }[];
  dividendSymbols?: string[];
  priceAlerts?: { symbol: string; target: number; direction: 'above' | 'below'; currency: string }[];
  reportSchedule?: 'none' | 'weekly' | 'monthly';
}
```

**質押觸發計算（瀏覽器端）**
- 目前維持率 `R = 擔保市值 C / 借款 B`；警戒線 `W`、追繳線 `D`（沿用 `getPledgeAlertLevel` 同一套門檻）。
- 組合等比例下跌 x 時維持率為 `R(1−x)`，故 `warnDrop = 1 − W/R`、`dangerDrop = 1 − D/R`（已低於則為 0，表示立即觸發）。
- 伺服器每日：`組合跌幅 = 1 − Σ weight × (現價 / refPrice)`，達門檻就寄信。
- 誤差：只要使用者在兩次開 app 之間沒變動借款與股數，結果與現行算法一致；匯率變動對美股擔保品造成的誤差可接受（refPrice 與現價同幣別）。
- 外露：擔保組合的**成分與比例**，不含金額。若之後認為比例也敏感，可改成每檔只給觸發價（較保守但多檔時不精確）。

**寄信去重**：沿用現有 `pledgeAlertLastSent`、`dividendReminderSent`、`priceAlertSent`、`billReminderSent` 的語意，但這些狀態要搬進 `notify_triggers`（另開 `sentState` 欄位或子物件），因為 app_state 在高隱私模式下是密文，伺服器無法讀寫。

**信件內容**：一律不含金額、張數、維持率數值；只寫代號、日期、名稱與「請開 app 查看」。

## 8. 前端改動

### 8.1 加密 repository

- 新增 `createEncryptedRepository(inner, crypto, table)`：包住 `createRemoteRepository`，`getAll` 解密、寫入前加密；介面維持 `EntityRepository<T>`，`useSyncedCollection` 不需修改。
- `RepositoryContext`：`mode` 擴充為 `'guest' | 'cloud' | 'cloud-encrypted'`；vault `active` 且已解鎖才建立加密版 repos。
- `AppStateContext` 的 `createAppStateStore` 改接加密版 `EntityRepository<StateEntry>`。

### 8.2 解鎖流程

```
登入 → GET /api/user/vault
  ├─ 無 vault        → 一般雲端模式
  ├─ active + 本機有 DEK → 直接進入
  ├─ active + 無 DEK  → 解鎖畫面（密語 / 改用復原碼）→ 進入
  └─ migrating_*     → 解鎖 → 自動續跑遷移（§8.3）
```

解鎖前不載入任何財務資料、不建立 repos，避免 `useSyncedState` 用預設值寫回（`appStateStore` 已有「未 ready 不寫入」保護，需確認涵蓋鎖定狀態）。

### 8.3 開啟與關閉

**開啟**
1. 說明頁：功能取捨表、威脅模型、「兩者皆遺失則無法救回」。
2. 設定密語（輸入兩次）→ 產生復原碼 → 下載或列印 → 抽兩組驗證。
3. 產生 DEK、包裝、`POST /api/user/vault`（status = `migrating_on`）。
4. 逐表讀取明文 → 加密 → `replaceAll`（snapshots 量大時分批）。
5. 寫入 `notify_triggers` → `PATCH` status = `active`。
6. 中途中斷：下次開啟時看到 `migrating_on`，解鎖後重新掃描，把仍是明文的列加密（逐筆判斷 envelope），再完成第 5 步。

**關閉**
1. 要求輸入密語並二次確認。
2. status = `migrating_off` → 逐表解密 → 以明文 `replaceAll`。
3. 刪除 `notify_triggers` 與 vault → 回到一般模式（cron 恢復完整報表與快照）。

### 8.4 設定頁

「高隱私模式」區塊：開啟／關閉、每次開啟都輸入密語（本機）、變更密語、重新產生復原碼、各項提醒開關、「提醒條件最後更新」日期。
解鎖畫面提供「忘記密語？用復原碼重設」。

### 8.5 其他

- `signOutAndClear`：額外清除 IndexedDB 中的 DEK。
- 匯出備份（`backup.ts`）在瀏覽器端解密後產出，行為不變。
- 訪客資料匯入雲端（`ImportPromptModal`）會經過加密版 repos，不需另外處理。
- 隱私權頁（`src/app/privacy/page.tsx`）新增高隱私模式說明與 §4 的限制。

## 9. 測試

- 單元：envelope 加解密、AAD 綁定（換 id 或 userId 應解密失敗）、PBKDF2 / HKDF 包裝與重包裝、復原碼格式。Node 24 內建 `crypto.subtle` 可直接測。
- 單元：加密 repository 搭配假的 remote repository；質押 `warnDrop` / `dangerDrop` 計算與伺服器端跌幅判斷。
- 伺服器（pglite `testDb`）：§6.3 寫入強制表的每一格；cron 對 vault 使用者走觸發分支、不讀 app_state；刪除帳號連帶刪除新表。
- E2E（Playwright）：開啟 → 登出 → 重新登入 → 解鎖；復原碼重設；舊分頁寫入被拒並導向解鎖畫面。

## 10. 分期建議

1. **P1 核心**：加解密工具、vaults 表與 API、加密 repository、解鎖畫面、開啟／關閉遷移、寫入強制、cron 跳過 vault 使用者（此時高隱私模式完全沒有提醒）。
2. **P2 最小揭露**：`notify_triggers`、瀏覽器計算、dailyCheck 觸發分支、不含金額的信件範本。
3. **P3 完善**：變更密語、重產復原碼、每次輸入模式、隱私權頁、設定頁的提醒最後更新顯示。

## 11. 留給實作者決定

- 密語強度檢查的具體規則與常見密碼清單大小。
- 快照遷移的分批大小。
- 解鎖畫面與啟用精靈的版面。
- `notify_triggers` 中寄信去重狀態的確切欄位命名。
