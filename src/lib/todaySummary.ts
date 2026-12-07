import type { AssetSnapshot, LoanItem, StakingItem, StockItem, StockQuote, CreditCard, InsurancePolicy } from '../types';
import { cardDueStatus } from './creditCard';
import { nextPremiumDate } from './insurance';
import { toTWDRate } from './stockCalc';
import { localDateStr } from './dateUtils';
import { isBorrow } from './stakingType';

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

export type UpcomingPayment = { name: string; date: string; amount: number; kind: 'loan' | 'pledge' | 'card' | 'premium' };

/** 最近一筆應繳款項:分期/循環貸款月繳、質押借款到期日、信用卡帳單(未繳且有金額)、保費 */
export function nextPayment(
  loans: LoanItem[], staking: StakingItem[], today: string = localDateStr(),
  bills: { cards?: CreditCard[]; policies?: InsurancePolicy[] } = {},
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
    if (!isBorrow(s) || !s.repayDate) continue;
    if (s.repayDate >= today) list.push({ name: s.name, date: s.repayDate, amount: s.value, kind: 'pledge' });
  }
  for (const c of bills.cards ?? []) {
    const st = cardDueStatus(c, today);
    if (st.paid || !(c.billAmount > 0)) continue;
    // 逾期未繳:就是今天該處理
    list.push({ name: c.name, date: st.dueDate < today ? today : st.dueDate, amount: c.billAmount, kind: 'card' });
  }
  for (const p of bills.policies ?? []) {
    const date = nextPremiumDate(p, today);
    if (date) list.push({ name: p.name, date, amount: p.premium, kind: 'premium' });
  }
  list.sort((a, b) => a.date.localeCompare(b.date));
  return list[0] ?? null;
}
