import type { AssetSnapshot, DividendRecord, LoanItem, StakingItem, StockItem, StockQuote } from '../types';
import { toTWDRate } from './stockCalc';
import { localDateStr, addMonthsToDateStr } from './dateUtils';

/** 兩個 YYYY-MM-DD 相差天數(b - a),以 UTC 計算避免時區/夏令時間誤差 */
export function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

/** 淨資產與「今天以前最近一筆快照」相比 */
export function netWorthChange(
  snapshots: AssetSnapshot[], netWorth: number, today: string = localDateStr(),
): { delta: number; baseDate: string } | null {
  let base: AssetSnapshot | null = null;
  for (const s of snapshots) {
    if (s.date < today && (!base || s.date > base.date)) base = s;
  }
  if (!base) return null;
  return { delta: netWorth - base.netWorth, baseDate: base.date };
}

/** 持股今日損益(TWD):以報價的漲跌幅回推昨收 */
export function stockDayChange(
  stocks: StockItem[], quotes: Record<string, StockQuote>, usdToTwd: number,
): { amount: number; pct: number; quoted: number } | null {
  let amount = 0;
  let prevValue = 0;
  let quoted = 0;
  for (const item of stocks) {
    const q = quotes[item.symbol];
    if (!q || !Number.isFinite(q.changePercent) || item.shares <= 0) continue;
    const rate = toTWDRate(item.symbol, q, usdToTwd);
    const value = q.price * item.shares * rate;
    const prev = value / (1 + q.changePercent / 100);
    amount += value - prev;
    prevValue += prev;
    quoted++;
  }
  if (quoted === 0) return null;
  return { amount, pct: prevValue > 0 ? (amount / prevValue) * 100 : 0, quoted };
}

/** 依每月扣款日推算下一次扣款日(今天含);31 號在小月夾到月底 */
export function nextDateForDay(day: number, today: string): string {
  const [y, m] = today.split('-').map(Number);
  const make = (yy: number, mm: number) => {
    const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    return `${yy}-${String(mm).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
  };
  const thisMonth = make(y, m);
  if (thisMonth >= today) return thisMonth;
  return m === 12 ? make(y + 1, 1) : make(y, m + 1);
}

export type UpcomingPayment = { name: string; date: string; amount: number; kind: 'loan' | 'pledge' };

/** 最近一筆應繳款項:分期/循環貸款月繳,或質押借款到期日 */
export function nextPayment(
  loans: LoanItem[], staking: StakingItem[], today: string = localDateStr(),
): UpcomingPayment | null {
  const list: UpcomingPayment[] = [];
  for (const l of loans) {
    if (l.remainingPeriods <= 0 && l.loanType === 'installment') continue;
    const date = l.nextPaymentDate && l.nextPaymentDate >= today
      ? l.nextPaymentDate
      : l.nextPaymentDate // 已過期未記錄還款:就是今天該處理
        ? today
        : l.paymentDay ? nextDateForDay(l.paymentDay, today) : null;
    if (date) list.push({ name: l.name, date, amount: l.monthlyPayment, kind: 'loan' });
  }
  for (const s of staking) {
    if ((s.stakingType ?? 'borrow') !== 'borrow' || !s.repayDate) continue;
    if (s.repayDate >= today) list.push({ name: s.name, date: s.repayDate, amount: s.value, kind: 'pledge' });
  }
  list.sort((a, b) => a.date.localeCompare(b.date));
  return list[0] ?? null;
}

export type UpcomingDividend = { symbol: string; estDate: string; amountTWD: number };

/**
 * 即將配息(預估):去年同期有配息、且目前仍持有的標的,
 * 以「去年日期 + 1 年」落在 [今天, 今天 + windowDays] 內者列出,金額以目前股數估算。
 */
export function upcomingDividends(
  records: DividendRecord[], stocks: StockItem[], usdToTwd: number,
  today: string = localDateStr(), windowDays = 45,
): UpcomingDividend[] {
  const shares = new Map<string, number>();
  for (const s of stocks) shares.set(s.symbol, (shares.get(s.symbol) ?? 0) + s.shares);
  const best = new Map<string, UpcomingDividend>();
  for (const r of records) {
    if (r.type === 'stock') continue;
    const held = shares.get(r.symbol);
    if (!held) continue;
    const est = addMonthsToDateStr(r.date, 12);
    const diff = daysBetween(today, est);
    if (diff < 0 || diff > windowDays) continue;
    const amount = r.dividendPerShare * held * (r.currency === 'USD' ? usdToTwd : 1);
    const prev = best.get(r.symbol);
    if (!prev || est < prev.estDate) best.set(r.symbol, { symbol: r.symbol, estDate: est, amountTWD: amount });
  }
  return [...best.values()].sort((a, b) => a.estDate.localeCompare(b.estDate));
}
