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
