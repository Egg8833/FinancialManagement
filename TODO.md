# 待做事項

## 定期維護

- [ ] **2027-03 之後移除一次性資料搬移程式**(2026-12 加入,給還沒開過新版的訪客/帳號緩衝期):
  - `src/context/app/useEarnMigration.ts`(負債頁「生息資產」搬到總覽流動資金)與 `useInterestIncome` 裡尚未搬移的 staking earn 分支
  - `src/context/AppContext.tsx` 的舊「淨資產目標」搬進財務目標,連同 `SettingsContext` 的 `netWorthGoal` 同步狀態、`ImportPromptModal` 的 `app-net-worth-goal-v1`
  - `src/context/app/useDataActionHandlers.ts` 的 `useLegacyDemoMigration`(舊版範例資料換新版)
  - 舊備份檔相容(`src/lib/backup.ts` 的 incomeItems/expenseItems)成本低,建議保留
- [ ] **next-auth 正式版**:目前鎖定 `5.0.0-beta.32`(不用 `^`,避免自動升到下一個 beta)。v5 正式版發布後再升級並重跑 `npm test`、`npm run test:e2e`;若遲遲未發布,評估改用其他驗證套件。

## LINE 推播／記帳

LINE Notify 已停用，改用 LINE Messaging API。

- [ ] 決定範圍
  - (a) 只做推播：報表、股利提醒、到價提醒
  - (a)+(b) 推播加上傳訊息記帳
- [ ] 到 [LINE Developers](https://developers.line.biz/) 建立 Messaging API 頻道，取得 Channel secret / Channel access token
- [ ] 實作
  - 設定頁產生綁定碼，傳給官方帳號完成綁定
  - 每日排程（dailyCheck）的提醒流程加上 LINE 管道

## 高隱私模式（選用端對端加密）

讓在意隱私的使用者選擇「連營運者都看不到財務資料」。規格：[docs/superpowers/specs/2026-12-07-privacy-mode-design.md](docs/superpowers/specs/2026-12-07-privacy-mode-design.md)

已定案：選用制、密語 + 復原碼、預設本裝置記住密語、逐筆加密、持股代號可明文給伺服器做提醒。

- [ ] 評估是否實作（代價：高隱私模式下報表只寄通知、沒開 app 的日子沒有自動快照）
- [ ] 實作前請審查代理再審一次規格
- [ ] 分期：P1 加密核心 → P2 最小揭露提醒 → P3 變更密語、隱私權頁等

## 匯率設定整併

- [ ] 評估 `usdToTwd` 併入 `fxRates`（約 170 處引用）
