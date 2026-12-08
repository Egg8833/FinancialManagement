/**
 * 雲端 app_state 允許的鍵名白名單。伺服器只接受這些鍵,避免任意鍵名被拿來塞資料。
 * 新增雲端同步的設定(useSyncedState 等)時,必須把鍵名加進這裡,否則寫入會被拒絕(422);
 * appStateKeys.test.ts 會掃描原始碼檢查有沒有漏加。
 */
export const APP_STATE_KEYS = [
  // 前端同步的設定與資料
  'annualEntries', 'billReminder', 'borrowingLimits', 'cashflowTemplate', 'categoryBudgets',
  'creditCards', 'customCategories', 'dividendRecords', 'dividendReminder', 'fireSettings',
  'fxAutoUpdate', 'fxRates', 'fxUpdatedAt', 'goals', 'insurancePolicies', 'lastReportSent',
  'lifeEvents', 'loans', 'pledgeAlertLastSent', 'priceAlertEmail', 'reportSchedule',
  'soldStocks', 'stakingItems', 'stockItems', 'usdToTwd',
  // 伺服器排程寫入的去重紀錄
  'dividendReminderSent', 'priceAlertSent', 'billReminderSent',
  // 舊版鍵:前端仍會讀取並在搬移後清空
  'monthlyRecords', 'netWorthGoal',
] as const;

const KEY_SET: ReadonlySet<string> = new Set(APP_STATE_KEYS);

/** 每月收支依年份拆分的鍵 monthlyRecords:YYYY,年份限制在合理範圍 */
const MONTHLY_YEAR_KEY = /^monthlyRecords:(19[7-9]\d|20\d\d|2100)$/;

export function isAllowedAppStateKey(key: string): boolean {
  return KEY_SET.has(key) || MONTHLY_YEAR_KEY.test(key);
}
