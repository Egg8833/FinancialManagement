import { z, type ZodType } from 'zod';
import type {
  StockItem, PledgeItem, LoanItem, CashFlowItem, CashflowTemplate, MonthRecord, DividendRecord, AnnualEntry,
  CreditCard, InsurancePolicy,
} from '../types';
import { mergeMonthlyRecords } from '../lib/monthlyRecordsStorage';
import { dropLegacyEarn } from '../lib/pledge';
import { LEGACY_USD_KEY, usdRateOf, withLegacyUsd, type FxRates } from '../lib/fx';

/**
 * 伺服器端(cron 報表、質押警示)讀取 app_state 時的寬鬆驗證。
 * app_state 的 value 寫入時是 z.unknown(),可能是舊版格式或損壞資料;
 * 只檢查計算會用到的欄位,單筆不合格就略過該筆,整個欄位不合格就回預設值,
 * 避免一筆壞資料讓整份報表或質押警示失效(或算出 NaN)。
 */

const num = z.number().finite();
const str = z.string();

/** 逐筆驗證陣列:不合格的元素略過;不是陣列時回空陣列 */
function lenientArray<T>(value: unknown, item: ZodType): T[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(v => {
    const r = item.safeParse(v);
    return r.success ? [r.data as T] : [];
  });
}

const stockItem = z.looseObject({ symbol: str.min(1), shares: num, avgCost: num });
const pledgeItem = z.looseObject({ name: str, protocol: str, value: num, apy: num });
const loanItem = z.looseObject({
  name: str, bank: str, principal: num, interestRate: num, monthlyPayment: num, remainingPeriods: num,
});
const cashFlowItem = z.looseObject({ amount: num });
const annualEntry = z.looseObject({
  year: num, month: num, amount: num, name: str.catch(''),
  category: z.enum(['dividend', 'bonus', 'other_income', 'one_time_expense', 'travel', 'medical', 'equipment']),
});
const dividendRecord = z.looseObject({
  symbol: str.min(1), date: str, dividendPerShare: num, shares: num,
  currency: z.enum(['TWD', 'USD']), type: z.enum(['cash', 'stock']).optional(),
});

const day = num.int().min(1).max(31);
const creditCard = z.looseObject({
  id: str.min(1), name: str, bank: str.catch(''), statementDay: day, dueDay: day, billAmount: num.catch(0),
  paidPeriod: str.optional().catch(undefined), autopay: z.boolean().optional().catch(undefined),
});
const insurancePolicy = z.looseObject({
  id: str.min(1), name: str, insurer: str.catch(''), premium: num, startDate: str,
  frequency: z.enum(['annual', 'semiannual', 'quarterly', 'monthly']), payYears: num.catch(0),
});

function parseCashFlowLists(value: unknown): CashflowTemplate | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as { income?: unknown; expense?: unknown };
  return {
    income: lenientArray<CashFlowItem>(v.income, cashFlowItem),
    expense: lenientArray<CashFlowItem>(v.expense, cashFlowItem),
  };
}

function parseMonthlyRecords(value: unknown): Record<string, MonthRecord> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, MonthRecord> = {};
  for (const [key, rec] of Object.entries(value)) {
    const parsed = parseCashFlowLists(rec);
    if (parsed) out[key] = parsed;
  }
  return out;
}

const scalarsSchema = z.object({
  /** 外幣資產匯率(1 外幣 = ? 台幣),前端每日自動更新 */
  fxRates: z.record(z.string(), num.positive()).catch({}),
  reportSchedule: z.enum(['none', 'weekly', 'monthly']).catch('none'),
  lastReportSent: str.catch(''),
  pledgeAlertLastSent: z.object({ warning: str.catch(''), danger: str.catch('') })
    .catch({ warning: '', danger: '' }),
  /** 除息前 Email 提醒(使用者在設定頁開啟,預設關閉) */
  dividendReminder: z.boolean().catch(false),
  /** 已寄過的除息提醒(symbol:exDate),避免重複寄送 */
  dividendReminderSent: z.array(str).catch([]),
  /** 到價提醒 Email(使用者在設定頁開啟,預設關閉) */
  priceAlertEmail: z.boolean().catch(false),
  /** 目前觸發中且已寄過的到價提醒(symbol:hit:target) */
  priceAlertSent: z.array(str).catch([]),
  /** 信用卡繳款與保費繳費 Email 提醒(使用者在設定頁開啟,預設關閉) */
  billReminder: z.boolean().catch(false),
  /** 已寄過的繳費提醒(card:<id>:<YYYY-MM> 或 ins:<id>:<YYYY-MM-DD>) */
  billReminderSent: z.array(str).catch([]),
  /** 類別月預算(類別名稱 → 金額),報表列出快用完或超支的類別 */
  categoryBudgets: z.record(z.string(), num.nonnegative()).catch({}),
});

export interface FinancialState extends z.infer<typeof scalarsSchema> {
  /** 美元匯率,由 fxRates.USD 推導(與前端 SettingsContext 同一規則;沒有時沿用舊版 usdToTwd) */
  usdToTwd: number;
  stockItems: StockItem[];
  pledgeItems: PledgeItem[];
  loans: LoanItem[];
  cashflowTemplate: CashflowTemplate;
  monthlyRecords: Record<string, MonthRecord>;
  dividendRecords: DividendRecord[];
  annualEntries: AnnualEntry[];
  creditCards: CreditCard[];
  insurancePolicies: InsurancePolicy[];
}

/** 永不丟錯:所有欄位都有合理預設值 */
export function parseFinancialState(state: Record<string, unknown>): FinancialState {
  const parsedScalars = scalarsSchema.parse(state);
  // 舊版美元匯率存在獨立的 usdToTwd 鍵;匯率表沒有美元時沿用舊值
  const fxRates = withLegacyUsd(parsedScalars.fxRates as FxRates, state[LEGACY_USD_KEY]) as Record<string, number>;
  const scalars = { ...parsedScalars, fxRates };
  return {
    stockItems: lenientArray<StockItem>(state.stockItems, stockItem),
    pledgeItems: dropLegacyEarn(lenientArray<PledgeItem>(state.stakingItems, pledgeItem)),
    loans: lenientArray<LoanItem>(state.loans, loanItem),
    cashflowTemplate: parseCashFlowLists(state.cashflowTemplate) ?? { income: [], expense: [] },
    // 依年份拆分的鍵(monthlyRecords:YYYY)合併
    monthlyRecords: parseMonthlyRecords(mergeMonthlyRecords(state)),
    dividendRecords: lenientArray<DividendRecord>(state.dividendRecords, dividendRecord),
    annualEntries: lenientArray<AnnualEntry>(state.annualEntries, annualEntry),
    creditCards: lenientArray<CreditCard>(state.creditCards, creditCard),
    insurancePolicies: lenientArray<InsurancePolicy>(state.insurancePolicies, insurancePolicy),
    ...scalars,
    usdToTwd: usdRateOf(scalars.fxRates as FxRates),
  };
}
