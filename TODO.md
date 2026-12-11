# 待做事項

## 定期維護

- [ ] **每年 12 月更新稅務數字**：財政部公告下一年度免稅額、扣除額後，在 `src/lib/incomeTax.ts` 的 `RULES` 加一筆；級距若有調整要一併改 `dividendTax.ts`。同時確認補充保費是否改為年度結算（影響 `performanceCalc.ts`）。
- [ ] **next-auth 正式版**:目前鎖定 `5.0.0-beta.32`(不用 `^`,避免自動升到下一個 beta)。v5 正式版發布後再升級並重跑 `npm test`、`npm run test:e2e`;若遲遲未發布,評估改用其他驗證套件。

- [ ] **TypeScript 7**:2026-12-09 試升 7.0.2,`tsc` 檢查通過(約 3.1 秒 → 1.9 秒),但 typescript-eslint 8.75 只支援 `<6.1.0`(lint 直接報錯 "typescript-eslint does not support TS 7.0")。等 typescript-eslint 支援 TS 7 後再升。

## 累積使用者

免登入的試算工具集中在咻好工具站（shohao.com），資產羅盤只做長期記錄與追蹤。原本的 `/tools/pledge`、`/tools/dividend-tax` 已於 2026-12-11 移除，並在 `next.config` 轉址。

- [ ] 在咻好工具站的理財頁加上資產羅盤連結
- [ ] 設定 `compass.shohao.com`（先保留舊網址），完成後再到 Google Search Console 提交 `/sitemap.xml`
- [ ] 確認股票質押的追繳線是否跟著融資降到 120%（融資自 2026-11-24 起）；確認後檢討 `pledgeCalc.ts` 的門檻
- [ ] 匿名使用統計（存入資料、7 天後回訪），需同步修改隱私權政策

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
