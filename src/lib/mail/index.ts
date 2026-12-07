// 寄信與信件內容。依信件類型拆檔,這裡維持原本 lib/mail 的公開 API。
export { sendEmail } from './transport';
export { formatTwShares, htmlToText, escapeHtml } from './format';
export {
  reportSubject, generateAssetReportHtml,
  type ReportAssetCategory, type ReportLiability, type ReportLoan, type ReportStakingItem,
  type ReportStockItem, type ReportPledgeRatio, type ReportPayload,
} from './assetReport';
export {
  buildPledgeAlertHtml,
  dividendReminderSubject, buildDividendReminderHtml,
  billReminderSubject, buildBillReminderHtml, type BillReminderItem,
  priceAlertSubject, buildPriceAlertHtml,
} from './reminders';
