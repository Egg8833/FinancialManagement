import { z, type ZodType } from 'zod';
import type {
  StockItem, StakingItem, LoanItem, CashFlowItem, CashflowTemplate, MonthRecord,
} from '../types';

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
const stakingItem = z.looseObject({
  name: str, protocol: str, value: num, apy: num,
  stakingType: z.enum(['borrow', 'earn']).optional(),
});
const loanItem = z.looseObject({
  name: str, bank: str, principal: num, interestRate: num, monthlyPayment: num, remainingPeriods: num,
});
const cashFlowItem = z.looseObject({ amount: num });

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
  usdToTwd: num.positive().catch(32),
  reportSchedule: z.enum(['none', 'weekly', 'monthly']).catch('none'),
  lastReportSent: str.catch(''),
  pledgeAlertLastSent: z.object({ warning: str.catch(''), danger: str.catch('') })
    .catch({ warning: '', danger: '' }),
});

export interface FinancialState extends z.infer<typeof scalarsSchema> {
  stockItems: StockItem[];
  stakingItems: StakingItem[];
  loans: LoanItem[];
  cashflowTemplate: CashflowTemplate;
  monthlyRecords: Record<string, MonthRecord>;
}

/** 永不丟錯:所有欄位都有合理預設值 */
export function parseFinancialState(state: Record<string, unknown>): FinancialState {
  return {
    stockItems: lenientArray<StockItem>(state.stockItems, stockItem),
    stakingItems: lenientArray<StakingItem>(state.stakingItems, stakingItem),
    loans: lenientArray<LoanItem>(state.loans, loanItem),
    cashflowTemplate: parseCashFlowLists(state.cashflowTemplate) ?? { income: [], expense: [] },
    monthlyRecords: parseMonthlyRecords(state.monthlyRecords),
    ...scalarsSchema.parse(state),
  };
}
