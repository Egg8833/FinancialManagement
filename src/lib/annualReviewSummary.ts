import type { CashflowYear, DividendYear, HoldingYear, NetWorthYear, RealizedYear } from './annualReview';
import type { ShareImageInput } from '../components/review/shareImage';
import { formatMoney, MASK } from './moneyFormat';

/** 年度回顧頁與分享圖共用的整理後資料 */
export type ReviewSummary = {
  year: number;
  nw: NetWorthYear | null;
  cf: CashflowYear;
  div: DividendYear;
  realized: RealizedYear;
  winners: HoldingYear[];
  goals: { total: number; done: number };
  healthChange: { from: number; to: number } | null;
};

export const shortSymbol = (s: string) => s.replace(/\.TWO?$/, '');
export const pctStr = (n: number, digits = 1) => `${n >= 0 ? '+' : ''}${n.toFixed(digits)}%`;
const signedMoney = (n: number) => `${n >= 0 ? '+' : '−'}${formatMoney(Math.abs(n))}`;

/** 年度亮點文字;隱藏金額時金額改為遮罩 */
export function reviewHighlights(s: ReviewSummary, showValues: boolean): string[] {
  const { nw, cf, div, winners, goals, healthChange } = s;
  const out: string[] = [];
  if (nw && nw.delta > 0) out.push(`淨資產成長 ${nw.pct !== null ? pctStr(nw.pct) : showValues ? formatMoney(nw.delta) : MASK}`);
  if (nw?.bestMonth) out.push(`${nw.bestMonth.month} 月是淨資產增加最多的月份`);
  if (cf.savingsRate !== null && cf.savingsRate >= 20) out.push(`儲蓄率 ${cf.savingsRate.toFixed(0)}%,超過建議的 20%`);
  if (div.total > 0) out.push(`全年領到 ${div.count} 筆現金股利${div.bySymbol[0] ? `,最多來自 ${shortSymbol(div.bySymbol[0].symbol)}` : ''}`);
  if (winners[0]) out.push(`表現最好的持股是 ${shortSymbol(winners[0].symbol)}(${pctStr(winners[0].pct)})`);
  if (goals.done) out.push(`已達成 ${goals.done} 個財務目標`);
  if (healthChange && healthChange.to > healthChange.from) out.push(`財務健康分數從 ${healthChange.from} 進步到 ${healthChange.to}`);
  return out;
}

/** 分享圖內容;隱藏金額時只放百分比與筆數,不洩漏金額 */
export function buildShareImageInput(s: ReviewSummary, showValues: boolean): ShareImageInput {
  const { year, nw, cf, div, realized, winners, goals } = s;
  const tone = (n: number) => (n > 0 ? 'up' as const : n < 0 ? 'down' as const : 'neutral' as const);
  const money = (n: number) => (showValues ? formatMoney(n) : '—');
  const savings = cf.savingsRate !== null ? `${cf.savingsRate.toFixed(1)}%` : '—';
  const savingsTone = cf.savingsRate !== null ? tone(cf.savingsRate) : 'neutral' as const;
  // 主標:有淨資產資料用成長率,否則改用儲蓄率
  const head = nw
    ? {
        headline: '淨資產成長',
        headlineValue: nw.pct !== null ? pctStr(nw.pct) : showValues ? signedMoney(nw.delta) : '—',
        headlineTone: tone(nw.delta),
        subline: showValues ? `${formatMoney(nw.start)} → ${formatMoney(nw.end)}` : undefined,
      }
    : {
        headline: '全年儲蓄率',
        headlineValue: savings,
        headlineTone: savingsTone,
        subline: cf.months ? `統計 ${cf.months} 個月的收入與支出` : undefined,
      };
  const highlights = reviewHighlights(s, showValues);
  return {
    year,
    ...head,
    stats: [
      // 主標已是儲蓄率時,第一格改放全年收入,避免重複
      nw ? { label: '儲蓄率', value: savings, tone: savingsTone } : { label: '全年收入', value: money(cf.income) },
      { label: '全年結餘', value: money(cf.net), tone: tone(cf.net) },
      { label: '現金股利', value: !div.count ? '—' : showValues ? money(div.total) : `${div.count} 筆` },
      {
        label: '已實現損益',
        value: showValues ? (realized.trades.length ? signedMoney(realized.total) : '—') : `${realized.trades.length} 筆`,
        tone: tone(realized.total),
      },
      { label: '最佳持股', value: winners[0] ? `${shortSymbol(winners[0].symbol)} ${pctStr(winners[0].pct)}` : '—' },
      { label: '財務目標', value: `${goals.done} / ${goals.total} 達成` },
    ],
    // 主標已是淨資產成長時,不重複第一句亮點
    highlights: (nw ? highlights.slice(1) : highlights).slice(0, 3),
  };
}
