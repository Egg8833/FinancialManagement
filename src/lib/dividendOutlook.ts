import type { DividendRecord } from '../types';
import { dividendAmountTWD, projectPortfolioDividends, type AnnouncedDividend, type PastDividend } from './upcomingDividends';

/** Email 報表、除息提醒用的股利概況(金額皆為 TWD) */
export type DividendOutlookItem = {
  symbol: string;
  name?: string;
  exDate: string;
  dividendPerShare: number | null;
  shares: number;
  /** 每股配息未知時為 null */
  amountTWD: number | null;
  announced: boolean;
};

export type DividendOutlook = {
  /** 本月已除息(已收)的現金股利 */
  received: { symbol: string; name?: string; date: string; amountTWD: number }[];
  receivedTotal: number;
  /** 今天起 upcomingDays 天內預計除息 */
  upcoming: DividendOutlookItem[];
  upcomingTotal: number;
};

export type DividendOutlookInput = {
  stocks: { symbol: string; shares: number }[];
  records: DividendRecord[];
  currencies: Record<string, 'TWD' | 'USD'>;
  names: Record<string, string>;
  usdToTwd: number;
  data: { announced: Record<string, AnnouncedDividend>; history: Record<string, PastDividend[]> };
  today: string;
  upcomingDays?: number;
};

function addDays(d: string, n: number): string {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

export function buildDividendOutlook(input: DividendOutlookInput): DividendOutlook {
  const { records, currencies, names, usdToTwd, today } = input;
  const month = today.slice(0, 7);
  const received = records
    .filter(r => r.type !== 'stock' && r.date.startsWith(month) && r.date <= today)
    .map(r => ({
      symbol: r.symbol, name: names[r.symbol], date: r.date,
      amountTWD: r.dividendPerShare * r.shares * (r.currency === 'USD' ? usdToTwd : 1),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const until = addDays(today, input.upcomingDays ?? 30);
  const upcoming = projectPortfolioDividends(
    input.stocks, s => currencies[s] ?? 'TWD', records, input.data, today, 2,
  )
    .filter(n => n.exDate <= until)
    .map(n => ({
      symbol: n.symbol, name: names[n.symbol], exDate: n.exDate,
      dividendPerShare: n.dividendPerShare, shares: n.shares,
      amountTWD: dividendAmountTWD(n, usdToTwd), announced: n.status === 'announced',
    }));

  return {
    received,
    receivedTotal: received.reduce((s, r) => s + r.amountTWD, 0),
    upcoming,
    upcomingTotal: upcoming.reduce((s, n) => s + (n.amountTWD ?? 0), 0),
  };
}

// ── 除息提醒 ──

/** 除息日前幾天提醒(含當天前 1 天) */
export const REMIND_DAYS_BEFORE = 3;

export const reminderKey = (n: { symbol: string; exDate: string }) => `${n.symbol}:${n.exDate}`;

/** 該寄出的提醒:除息日在 (今天, 今天 + days] 內、且尚未寄過 */
export function dueReminders(
  upcoming: DividendOutlookItem[], today: string, sent: string[], days = REMIND_DAYS_BEFORE,
): DividendOutlookItem[] {
  const until = addDays(today, days);
  const done = new Set(sent);
  return upcoming.filter(n => n.exDate > today && n.exDate <= until && !done.has(reminderKey(n)));
}

/** 記錄已寄出的提醒,並丟掉已過除息日的舊紀錄(避免無限成長) */
export function markReminded(sent: string[], items: { symbol: string; exDate: string }[], today: string): string[] {
  const keep = sent.filter(k => (k.split(':').pop() ?? '') >= today);
  return [...new Set([...keep, ...items.map(reminderKey)])];
}
