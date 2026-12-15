import type { DividendRecord, StockItem, StockQuote } from '../types';
import { annualize, positionTWD } from './stockCalc';

/** 績效分析的每檔指標(TWD)。無報價時市值記為 0,不計入報酬率 */
export type PerformanceMetrics = {
  costTWD: number;
  valueTWD: number;
  hasQuote: boolean;
  dividendsTWD: number;
  unrealizedTWD: number;
  /** 未實現報酬率(小數);無報價或無成本為 null */
  unrealizedPct: number | null;
  /** 含息總報酬率(小數);無報價或無成本為 null */
  totalReturnPct: number | null;
  /** 含息年化報酬;未設購買日、持有不足 7 天或全損為 null */
  annualized: number | null;
  holdingDays: number | null;
};

export function holdingDaysSince(purchaseDate: string | undefined, now = Date.now()): number | null {
  if (!purchaseDate) return null;
  const days = Math.floor((now - new Date(purchaseDate).getTime()) / 86_400_000);
  return Number.isNaN(days) ? null : days;
}

export function performanceMetrics(
  item: StockItem, quote: StockQuote | undefined, usdToTwd: number, dividendsTWD: number, now = Date.now(),
): PerformanceMetrics {
  // 幣別判斷統一走 stockCalc.positionTWD,與持倉頁、首頁一致
  const pos = positionTWD(item, quote, usdToTwd);
  const valueTWD = pos.hasQuote ? pos.valueTWD : 0;
  const unrealizedTWD = valueTWD - pos.costTWD;
  const ok = pos.hasQuote && pos.costTWD > 0;
  const holdingDays = holdingDaysSince(item.purchaseDate, now);
  return {
    costTWD: pos.costTWD,
    valueTWD,
    hasQuote: pos.hasQuote,
    dividendsTWD,
    unrealizedTWD,
    unrealizedPct: ok ? unrealizedTWD / pos.costTWD : null,
    totalReturnPct: ok ? (unrealizedTWD + dividendsTWD) / pos.costTWD : null,
    annualized: ok && holdingDays !== null
      ? annualize((unrealizedTWD + dividendsTWD) / pos.costTWD, holdingDays)
      : null,
    holdingDays,
  };
}

/** 依代號合併(不分證券戶):股數、成本、擔保品加總,購買日取最早 */
export function mergeBySymbol(items: StockItem[]): StockItem[] {
  const bySymbol = new Map<string, StockItem>();
  for (const item of items) {
    const existing = bySymbol.get(item.symbol);
    if (!existing) {
      bySymbol.set(item.symbol, { ...item, id: item.symbol });
      continue;
    }
    existing.shares += item.shares;
    existing.avgCost += item.avgCost;
    existing.collateralShares = (existing.collateralShares ?? 0) + (item.collateralShares ?? 0);
    if (item.purchaseDate && (!existing.purchaseDate || item.purchaseDate < existing.purchaseDate)) {
      existing.purchaseDate = item.purchaseDate;
    }
  }
  return [...bySymbol.values()];
}

// 二代健保補充保費:股利單次給付達 2 萬元時以全額計收,單次超過 1,000 萬元的部分不計
export const NHI_THRESHOLD = 20_000;
export const NHI_CAP = 10_000_000;
export const NHI_RATE = 0.0211;

/** 單次給付的補充保費 */
export function nhiPremium(amount: number): number {
  return amount >= NHI_THRESHOLD ? Math.min(amount, NHI_CAP) * NHI_RATE : 0;
}

export function nhiSummary(records: DividendRecord[], year: number) {
  const twdCash = records.filter(r =>
    r.currency === 'TWD' && r.type !== 'stock' && r.date.startsWith(`${year}-`));
  const premiums = twdCash.map(r => nhiPremium(r.dividendPerShare * r.shares)).filter(p => p > 0);
  return {
    count: premiums.length,
    premium: premiums.reduce((s, p) => s + p, 0),
    totalTWD: twdCash.reduce((s, r) => s + r.dividendPerShare * r.shares, 0),
  };
}
