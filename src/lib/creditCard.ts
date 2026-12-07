import type { CreditCard } from '../types';

/** 過了繳款日幾天內仍視為「逾期未繳」;超過就視為已進入下一期(避免沒按已繳的卡永遠顯示逾期) */
export const OVERDUE_GRACE_DAYS = 10;
/** 繳款日前幾天開始提醒 */
export const CARD_REMIND_DAYS = 3;

const pad = (n: number) => String(n).padStart(2, '0');
const DAY_MS = 86_400_000;

/** 某年某月的第 day 天;超過當月天數時取月底 */
export function clampedDate(year: number, month0: number, day: number): Date {
  const last = new Date(year, month0 + 1, 0).getDate();
  return new Date(year, month0, Math.min(Math.max(1, day), last));
}

const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ym = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const parseYmd = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export interface CardDueStatus {
  /** 本期繳款截止日 YYYY-MM-DD */
  dueDate: string;
  /** 期別(截止日所在月份 YYYY-MM) */
  period: string;
  /** 距截止日天數;負數表示逾期 */
  daysLeft: number;
  paid: boolean;
  /** 下次結帳日 YYYY-MM-DD */
  nextStatementDate: string;
}

/** 依今天(YYYY-MM-DD)算出這張卡目前要注意的那一期 */
export function cardDueStatus(card: Pick<CreditCard, 'dueDay' | 'statementDay' | 'paidPeriod'>, todayStr: string): CardDueStatus {
  const today = parseYmd(todayStr);
  const y = today.getFullYear();
  const m = today.getMonth();
  let due = clampedDate(y, m, card.dueDay);
  const paidThis = !!card.paidPeriod && card.paidPeriod >= ym(due);
  const daysPast = Math.round((today.getTime() - due.getTime()) / DAY_MS);
  // 本月截止日已過:已繳或逾期太久 → 看下個月那期
  if (daysPast > 0 && (paidThis || daysPast > OVERDUE_GRACE_DAYS)) due = clampedDate(y, m + 1, card.dueDay);
  // 本月截止日未到但本期已繳 → 看下個月那期
  else if (daysPast <= 0 && paidThis) due = clampedDate(y, m + 1, card.dueDay);

  let stmt = clampedDate(y, m, card.statementDay);
  if (stmt.getTime() < today.getTime()) stmt = clampedDate(y, m + 1, card.statementDay);

  const period = ym(due);
  return {
    dueDate: ymd(due),
    period,
    daysLeft: Math.round((due.getTime() - today.getTime()) / DAY_MS),
    paid: !!card.paidPeriod && card.paidPeriod >= period,
    nextStatementDate: ymd(stmt),
  };
}

export interface CardReminder {
  key: string;
  name: string;
  dueDate: string;
  daysLeft: number;
  amount: number;
  autopay: boolean;
}

/** 需要提醒的卡:未繳、有應繳金額、截止日在 CARD_REMIND_DAYS 天內(含逾期);sent 內已寄過的略過 */
export function dueCardReminders(cards: CreditCard[], todayStr: string, sent: string[] = []): CardReminder[] {
  const sentSet = new Set(sent);
  return cards.flatMap(card => {
    const st = cardDueStatus(card, todayStr);
    if (st.paid || !(card.billAmount > 0) || st.daysLeft > CARD_REMIND_DAYS) return [];
    const key = `card:${card.id}:${st.period}`;
    if (sentSet.has(key)) return [];
    return [{
      key, name: card.bank ? `${card.bank} ${card.name}` : card.name,
      dueDate: st.dueDate, daysLeft: st.daysLeft, amount: card.billAmount, autopay: !!card.autopay,
    }];
  });
}
