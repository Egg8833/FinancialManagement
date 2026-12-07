import type { InsurancePolicy, InsuranceType, PremiumFrequency } from '../types';

export const INSURANCE_TYPE_LABELS: Record<InsuranceType, string> = {
  life: '壽險', medical: '醫療險', accident: '意外險', cancer: '癌症險', critical: '重大傷病／疾病',
  disability: '失能／長照', savings: '儲蓄險', investment: '投資型', property: '產險', other: '其他',
};

export const FREQUENCY_LABELS: Record<PremiumFrequency, string> = {
  annual: '年繳', semiannual: '半年繳', quarterly: '季繳', monthly: '月繳',
};

export const PERIODS_PER_YEAR: Record<PremiumFrequency, number> = {
  annual: 1, semiannual: 2, quarterly: 4, monthly: 12,
};

/** 保費到期前幾天開始提醒 */
export const PREMIUM_REMIND_DAYS = 7;

const pad = (n: number) => String(n).padStart(2, '0');
const DAY_MS = 86_400_000;
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseYmd(s: string): Date | null {
  if (!DATE_RE.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/** 生效日加 n 個月(日期超過該月天數時取月底) */
function addMonths(start: Date, months: number): Date {
  const y = start.getFullYear();
  const m = start.getMonth() + months;
  const last = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(start.getDate(), last));
}

export function annualPremium(p: Pick<InsurancePolicy, 'premium' | 'frequency'>): number {
  return p.premium * (PERIODS_PER_YEAR[p.frequency] ?? 1);
}

/** 繳費期滿日(YYYY-MM-DD);終身繳或生效日無效時回 null */
export function payEndDate(p: Pick<InsurancePolicy, 'startDate' | 'payYears'>): string | null {
  const start = parseYmd(p.startDate);
  if (!start || !(p.payYears > 0)) return null;
  return ymd(addMonths(start, p.payYears * 12));
}

/** 是否已繳費期滿 */
export function isPaidUp(p: Pick<InsurancePolicy, 'startDate' | 'payYears'>, todayStr: string): boolean {
  const end = payEndDate(p);
  return end !== null && end <= todayStr;
}

/** 每一期繳費日(第 0 期為生效日),只列出 [from, to] 區間內、繳費期內的 */
export function premiumDates(p: Pick<InsurancePolicy, 'startDate' | 'payYears' | 'frequency'>, from: string, to: string): string[] {
  const start = parseYmd(p.startDate);
  if (!start) return [];
  const step = 12 / (PERIODS_PER_YEAR[p.frequency] ?? 1);
  const end = payEndDate(p);
  const out: string[] = [];
  for (let i = 0; i < 2400; i++) {
    const d = ymd(addMonths(start, i * step));
    if (end && d >= end) break;
    if (d > to) break;
    if (d >= from) out.push(d);
  }
  return out;
}

/** 下次繳費日(含今天);已繳費期滿回 null */
export function nextPremiumDate(p: Pick<InsurancePolicy, 'startDate' | 'payYears' | 'frequency'>, todayStr: string): string | null {
  const start = parseYmd(todayStr);
  if (!start) return null;
  const horizon = ymd(addMonths(start, 13));
  return premiumDates(p, todayStr, horizon)[0] ?? null;
}

export function daysBetween(fromStr: string, toStr: string): number {
  const a = parseYmd(fromStr);
  const b = parseYmd(toStr);
  if (!a || !b) return 0;
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

/** 某年每月要繳的保費(index 0 = 1 月) */
export function premiumsByMonth(policies: InsurancePolicy[], year: number): number[] {
  const months = Array<number>(12).fill(0);
  for (const p of policies) {
    for (const d of premiumDates(p, `${year}-01-01`, `${year}-12-31`)) {
      months[Number(d.slice(5, 7)) - 1] += p.premium;
    }
  }
  return months;
}

/** 依保障類型加總保額與年繳保費 */
export function summaryByType(policies: InsurancePolicy[], todayStr: string) {
  const map = new Map<InsuranceType, { coverage: number; annualPremium: number; count: number }>();
  for (const p of policies) {
    const cur = map.get(p.type) ?? { coverage: 0, annualPremium: 0, count: 0 };
    cur.coverage += p.coverage;
    if (!isPaidUp(p, todayStr)) cur.annualPremium += annualPremium(p);
    cur.count += 1;
    map.set(p.type, cur);
  }
  return [...map.entries()].map(([type, v]) => ({ type, ...v })).sort((a, b) => b.annualPremium - a.annualPremium);
}

export interface PremiumReminder {
  key: string;
  name: string;
  insurer: string;
  dueDate: string;
  daysLeft: number;
  amount: number;
}

/** PREMIUM_REMIND_DAYS 天內要繳的保費;sent 內已寄過的略過 */
export function duePremiumReminders(policies: InsurancePolicy[], todayStr: string, sent: string[] = []): PremiumReminder[] {
  const sentSet = new Set(sent);
  return policies.flatMap(p => {
    const next = nextPremiumDate(p, todayStr);
    if (!next || !(p.premium > 0)) return [];
    const daysLeft = daysBetween(todayStr, next);
    if (daysLeft > PREMIUM_REMIND_DAYS) return [];
    const key = `ins:${p.id}:${next}`;
    if (sentSet.has(key)) return [];
    return [{ key, name: p.name, insurer: p.insurer, dueDate: next, daysLeft, amount: p.premium }];
  });
}

/** 已寄出的提醒紀錄只保留最近 60 天內到期的,避免無限累積 */
export function pruneBillReminderSent(sent: string[], todayStr: string): string[] {
  const cutoff = new Date(parseYmd(todayStr)!.getTime() - 60 * DAY_MS);
  const cutoffStr = ymd(cutoff);
  return sent.filter(k => {
    const last = k.split(':').pop() ?? '';
    // card:<id>:YYYY-MM 或 ins:<id>:YYYY-MM-DD
    const date = last.length === 7 ? `${last}-28` : last;
    return date >= cutoffStr;
  });
}

/** 某月(YYYY-MM)要繳的保費合計 */
export function premiumsInMonth(policies: InsurancePolicy[], monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const from = `${monthKey}-01`;
  const to = `${monthKey}-${String(last).padStart(2, '0')}`;
  return policies.reduce((s, p) => s + premiumDates(p, from, to).length * p.premium, 0);
}
