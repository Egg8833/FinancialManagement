# 資產羅盤 Compass — 個人資產管理

一個基於 Next.js 15 開發的個人財務管理儀表板，旨在幫助使用者追蹤資產、負債、現金流以及投資表現。

## 🚀 核心功能

- **📊 資產概覽儀表板**: 透過視覺化圖表整合所有財務數據，即時掌握淨資產狀況。
- **📈 股票追蹤**: 整合 Yahoo Finance API，提供即時美股/台股價格更新與損益分析。
- **💸 貸款與質押管理**: 紀錄貸款進度、利率，並監控證券質押的維持率與到期日。
- **📅 現金流分析**: 追蹤每月收支，並生成年度財務報表。
- **💡 決策支援**: 提供財務健康度分析，幫助使用者做出更好的理財決策。

## 🛠️ 技術棧

- **Framework**: [Next.js 15](https://nextjs.org/) (App Router)
- **Library**: [React 19](https://reactjs.org/)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com/)
- **Charts**: [Recharts](https://recharts.org/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Data**: Yahoo Finance API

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

1. **套用資料庫 migration**：`npx drizzle-kit migrate`（新增 `rate_limits` 表，並清空既有的 OAuth token）。
2. **營運者資訊**：隱私權政策和服務條款顯示的名稱與聯絡信箱寫在 `src/lib/siteInfo.ts`。要改的話直接修改該檔，或在 Vercel 設定 `NEXT_PUBLIC_OPERATOR_NAME`、`NEXT_PUBLIC_CONTACT_EMAIL` 覆寫（設定後要重新部署才會生效）。
3. **Google OAuth 同意畫面**（Google Cloud Console → APIs & Services → OAuth consent screen）：
   - 填入應用程式首頁、隱私權政策網址（`https://<網域>/privacy`）、服務條款網址（`https://<網域>/terms`）。
   - 驗證網域擁有權（Search Console）。
   - Publishing status 由 **Testing** 改為 **In production**。Testing 模式最多 100 位測試使用者，而且 token 7 天就會失效。
   - 只使用 `openid`、`email`、`profile` 範圍，不需要 Google 審查。
4. **法律文件**：`src/app/privacy` 和 `src/app/terms` 是草稿，正式公開前請律師審閱。
5. **Vercel 環境變數**：`.env.local` 不會隨部署上傳，以下變數都要在 Vercel 專案 → Settings → Environment Variables 另外設定（勾選 Production），設定後需重新部署才生效。完整清單見 `.env.example`。
   - `DATABASE_URL`、`AUTH_SECRET`、`AUTH_GOOGLE_ID`、`AUTH_GOOGLE_SECRET`
   - **寄信**：`EMAIL_SERVER_HOST`、`EMAIL_SERVER_PORT`、`EMAIL_SERVER_USER`、`EMAIL_SERVER_PASSWORD`、`EMAIL_FROM`。缺少時按「寄送報表」會出現「伺服器尚未設定 SMTP 郵件服務」，排程也寄不出報表與質押警示。
   - **排程**：`CRON_SECRET`（自行產生的隨機字串）。缺少時排程端點回 500、不會執行。
6. **每日排程（Vercel Cron，設定在 `vercel.json`）**：
   - `/api/cron/daily-check`：每天 UTC 01:00（台灣 09:00）寄送資產報表與質押警示；UTC 04:00（台灣 12:00）補跑一次。
   - `/api/cron/daily-snapshot`：每天 UTC 06:30（台灣 14:30，台股收盤後）替登入使用者自動記錄資產快照（含細項）；UTC 12:30（台灣 20:30）補跑一次。未登入的訪客資料只在瀏覽器中，無法由伺服器記錄。
   - 每次執行會先批次查好所有人的股價，再同時處理 15 位使用者；超過 50 秒就停止接新的使用者並在回應的 `notProcessed` 回報人數，由補跑處理。兩個排程都可安全重複執行（快照當天已有就略過；報表與警示記錄了當天是否已寄送）。
   - Hobby 方案的排程只保證在指定的那個小時內觸發。
7. **方案**：Vercel Hobby 方案禁止商業用途；如果要收費或放廣告，請升級 Pro。如果商業化，也要改用有授權的報價來源。

## 🗺️ 未來開發路線圖 (Roadmap)

- [ ] **身分驗證**: 整合 Google 登入，並提供本地/雲端模式切換以保護隱私。
- [ ] **資料持久化**: 導入雲端資料庫以實現多裝置同步。
- [ ] **匯入/匯出**: 支援 Excel 格式的資料批量處理。
- [ ] **自動化通知**:
    - 質押到期或維持率過低提醒。
    - 每月自動寄送資產報表至電子信箱。
- [ ] **社群整合**: 導入 Line Notify，自動記錄帳單與支出費用。

---
*本專案僅供個人財務管理參考，不構成任何投資建議。*
