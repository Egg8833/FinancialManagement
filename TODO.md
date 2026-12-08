# 待做事項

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

## 舊資料遷移清理（2027-03 之後）

以下遷移於 2026-12 上線，等使用者大多開過新版再移除（程式內標 `TODO(2027-03)`）：

- [ ] `useEarnMigration`（生息資產搬到資產卡片）、`planEarnMigration`
- [ ] `useLegacyDemoMigration`（舊版訪客範例）
- [ ] 舊版淨資產目標 `netWorthGoal` 搬進財務目標
- [ ] 每月收支舊整包鍵 `monthlyRecords` 的讀取與搬移
- [ ] 移除後一併改名：`stakingItems`／`StakingItem` → pledge（只剩質押借款）；資料內的 `stakingType` 欄位與儲存鍵名維持不變或另寫遷移
- [ ] 評估 `usdToTwd` 併入 `fxRates`（約 170 處引用）
