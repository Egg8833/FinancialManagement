# 資產羅盤 Compass — 個人資產管理

一個基於 Next.js 16 開發的個人財務管理儀表板，幫助使用者追蹤資產、負債、現金流、投資與保單。未登入時資料只存在瀏覽器；用 Google 登入後雲端同步，可跨裝置使用。

## 🚀 核心功能

- **📊 總覽**：淨資產、資產配置、每日自動快照與淨值趨勢、財務目標進度。資產項目可用外幣登錄（美元、日圓、歐元等），依每日匯率自動換算台幣。
- **💸 收支**：固定收支範本、每月紀錄、一次性收支、類別分析與類別月預算。
- **🏦 負債**：分期貸款、循環信貸、證券質押（維持率、股價下跌模擬）、還款進度、再融資試算，以及信用卡帳單的結帳日／繳款日與繳費提醒。
- **📈 投資**：台股／美股即時報價、損益、股利自動同步與除息行事曆、績效分析、集中度警示、再平衡、二代健保補充保費與股利所得稅（合併／分開計稅）試算。
- **🛡️ 保單**：保費、繳費期、保額、解約金，每年保費總額與各月繳費分布、保障類型分析、繳費提醒。
- **❤️ 健康評分**、**🔥 FIRE 計算機**（含蒙地卡羅模擬）、**📅 年度回顧**。
- **🧮 公開試算頁**（免登入，搜尋引擎與 AI 可讀取）：股票質押維持率 `/tools/pledge`（結果可存入資產羅盤）、股利所得稅與健保補充保費 `/tools/dividend-tax`。新增工具頁時放在 `src/app/tools/`，並加到 `src/lib/publicTools.ts`。
- **✉️ Email 通知**：週報／月報、質押維持率警示、除息提醒、到價提醒、信用卡與保費繳費提醒。
- **📥 匯入／匯出**：JSON 完整備份、CSV／Excel 匯入。

## 🛠️ 技術棧

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router)
- **Library**: [React 19](https://react.dev/)（React Compiler）
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com/)
- **Charts**: [Recharts](https://recharts.org/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Auth / DB**: Auth.js（Google 登入）、Neon Postgres + Drizzle ORM
- **Data**: Yahoo Finance（股價、匯率）、TWSE（台股名稱）
- **Test**: Vitest、Playwright

## 🏁 快速開始

### 1. 安裝依賴
```bash
npm install
```

### 2. 啟動開發伺服器
```bash
npm run dev
```
打開 [http://localhost:3000](http://localhost:3000) 即可查看結果。

### 3. 測試與檢查
```bash
npm test          # Vitest 單元測試
npm run lint      # ESLint
npx tsc --noEmit  # 型別檢查(strict)
```
本機以 `next start` 測試正式版時，需設定 `AUTH_TRUST_HOST=true`，否則登入相關 API 會回 500（Vercel 會自動處理）。

### 4. AI 助手 skills（選用）
專案 skills 由 `npx skills` 管理，唯一來源是 `.agents/skills`；`.claude/skills` 不進版控，clone 後執行一次即可建立連結：
```bash
npm run skills:link
```

## 🔐 公開上線前檢查

程式端已處理：頻率限制、請求大小與筆數上限、CSP/HSTS、不保存 Google OAuth token、刪除帳號、隱私權政策（`/privacy`）、服務條款（`/terms`）、免責聲明。以下需手動完成：

1. **套用資料庫 migration**：`npx drizzle-kit migrate`（新增 `rate_limits` 表，並清空既有的 OAuth token；`0003` 替各資料表加上自動計算的 `data_bytes` 欄位，供容量上限檢查使用）。**新的 migration 必須在部署對應程式之前套用**，否則寫入會失敗。
2. **營運者資訊**：隱私權政策和服務條款顯示的名稱與聯絡信箱寫在 `src/lib/siteInfo.ts`。要改的話直接修改該檔，或在 Vercel 設定 `NEXT_PUBLIC_OPERATOR_NAME`、`NEXT_PUBLIC_CONTACT_EMAIL` 覆寫（設定後要重新部署才會生效）。
3. **Google OAuth 同意畫面**（Google Cloud Console → APIs & Services → OAuth consent screen）：
   - 填入應用程式首頁、隱私權政策網址（`https://<網域>/privacy`）、服務條款網址（`https://<網域>/terms`）。
   - 驗證網域擁有權（Search Console）。
   - Publishing status 由 **Testing** 改為 **In production**。Testing 模式最多 100 位測試使用者，而且 token 7 天就會失效。
   - 只使用 `openid`、`email`、`profile` 範圍，不需要 Google 審查。
4. **法律文件**：`src/app/privacy` 和 `src/app/terms` 是草稿，正式公開前請律師審閱。
5. **Vercel 環境變數**：`.env.local` 不會隨部署上傳，以下變數都要在 Vercel 專案 → Settings → Environment Variables 另外設定（勾選 Production），設定後需重新部署才生效。完整清單見 `.env.example`。
   - `DATABASE_URL`、`AUTH_SECRET`、`AUTH_GOOGLE_ID`、`AUTH_GOOGLE_SECRET`
   - **寄信**：`EMAIL_SERVER_HOST`、`EMAIL_SERVER_PORT`、`EMAIL_SERVER_USER`、`EMAIL_SERVER_PASSWORD`、`EMAIL_FROM`（選填 `EMAIL_FROM_NAME`、`EMAIL_REPLY_TO`）。缺少時按「寄送報表」會出現「伺服器尚未設定 SMTP 郵件服務」，排程也寄不出報表與質押警示。設定方式見下方「寄信設定」。
   - **網站網址（選填）**：`NEXT_PUBLIC_SITE_URL`，用於 sitemap 與分享預覽；未設定時自動使用 Vercel 專案的正式網域。
   - **排程**：`CRON_SECRET`（自行產生的隨機字串）。缺少時排程端點回 500、不會執行。
   - **共用報價快取（選填，建議）**：`UPSTASH_REDIS_REST_URL`、`UPSTASH_REDIS_REST_TOKEN`。Vercel 會同時開多個伺服器實例，記憶體快取各自獨立；設定 Redis 後所有實例共用報價、歷史股價、股息快取，同一代號 60 秒內全站只向 Yahoo 查一次。在 Vercel 專案 → Storage → Marketplace 加入 **Upstash for Redis**（免費方案即可），連結專案後會自動注入 `KV_REST_API_URL`、`KV_REST_API_TOKEN`，程式兩種名稱都認得。未設定時只用記憶體快取，功能照常。
6. **每日排程（Vercel Cron，設定在 `vercel.json`）**：
   - `/api/cron/daily-check`：每天 UTC 01:00（台灣 09:00）寄送資產報表與質押警示；UTC 04:00（台灣 12:00）補跑一次。
   - `/api/cron/daily-snapshot`：每天 UTC 06:30（台灣 14:30，台股收盤後）替登入使用者自動記錄資產快照（含細項）；UTC 12:30（台灣 20:30）補跑一次。未登入的訪客資料只在瀏覽器中，無法由伺服器記錄。
   - 每次執行會先批次查好所有人的股價，再同時處理 15 位使用者；超過 50 秒就停止接新的使用者並在回應的 `notProcessed` 回報人數，由補跑處理。兩個排程都可安全重複執行（快照當天已有就略過；報表與警示記錄了當天是否已寄送）。
   - Hobby 方案的排程只保證在指定的那個小時內觸發。
7. **方案**：Vercel Hobby 方案禁止商業用途；如果要收費或放廣告，請升級 Pro。如果商業化，也要改用有授權的報價來源。

## ✉️ 寄信設定（Resend + 自有網域）

用個人 Gmail 寄信給其他人，常被歸到垃圾郵件。正式使用建議改用交易型郵件服務 [Resend](https://resend.com) 並綁定自有網域。程式透過 SMTP 寄信，切換服務只需要改環境變數，不用改程式。

1. **註冊 Resend**，到 Domains → Add Domain，建議用子網域（例如 `mail.example.com`），不影響主網域既有的信箱。
2. **到網域的 DNS 管理後台新增 Resend 提供的紀錄**（Cloudflare、GoDaddy、Gandi 等都在「DNS 設定」）：
   - **DKIM**：一筆 TXT（名稱類似 `resend._domainkey.mail`），證明信件確實由你的網域簽署。
   - **SPF**：一筆 MX 與一筆 TXT（名稱類似 `send.mail`），授權 Resend 代表你的網域寄信。
   - **DMARC**（Resend 不強制，但強烈建議，Gmail 也要求大量寄件者設定）：在 `_dmarc.<你的子網域>` 新增 TXT，值可先用 `v=DMARC1; p=none; rua=mailto:<你的信箱>`，觀察一段時間無誤再改成 `p=quarantine`。
   - 紀錄名稱與值請以 Resend 畫面顯示的為準，直接複製。
3. **回到 Resend 按 Verify**。DNS 生效通常幾分鐘到幾小時，狀態變成 Verified 才能寄信。
4. **建立 API Key**（API Keys → Create，權限選 Sending access 即可）。
5. **設定環境變數**（本機 `.env.local` 與 Vercel 都要）：
   ```
   EMAIL_SERVER_HOST=smtp.resend.com
   EMAIL_SERVER_PORT=465
   EMAIL_SERVER_USER=resend
   EMAIL_SERVER_PASSWORD=<Resend API Key，re_ 開頭>
   EMAIL_FROM=report@mail.example.com
   EMAIL_REPLY_TO=<你的個人信箱，選填>
   ```
6. 重新部署後，在網站按「寄送報表」測試；可到 Resend 的 Emails 頁查看每封信的送達狀態。

信件本身已做的防垃圾郵件處理：同時附純文字版本、主旨不含 emoji、寄件人名稱固定為「資產羅盤」。Resend 免費方案約為每月 3,000 封、每日 100 封（以 Resend 官網最新方案為準），使用者變多時再升級。

## 🗺️ 未來開發路線圖 (Roadmap)

已完成：Google 登入與雲端同步、CSV／Excel 匯入、Email 報表與各類提醒、資產項目過期提醒（逐項，3 個月沒更新）、多幣別資產、信用卡帳單、保單管理、股利所得稅試算。

- [ ] **LINE 推播／記帳**：LINE Notify 已於 2025 年停止服務，改用 LINE Messaging API。進度見 `TODO.md`。
- [ ] **投資績效進階分析**：與大盤（0050／加權指數）比較、資金加權報酬率（XIRR）。
