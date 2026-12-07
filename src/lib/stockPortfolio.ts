import type { DividendRecord, StockItem, StockQuote } from '../types';
import { allocateDividends, cashDividendsBySymbolTWD, estimateSell, positionTWD } from './stockCalc';
import { getMarket } from './stockUtils';

/** 持股所屬證券戶;未填視為「未分類」 */
export const platformOf = (i: { platform?: string }) => i.platform?.trim() || '未分類';

export type PortfolioTotals = {
  totalCostTWD: number;
  totalValueTWD: number;
  /** 今日漲跌(依報價的漲跌幅回推昨收) */
  todayChangeTWD: number;
  /** 若全部賣出的手續費 + 證交稅 */
  sellCostsTWD: number;
  totalProfitTWD: number;
  profitPercent: number;
  /** 已收現金股利:只計目前仍持有的代號,依股數分攤到各證券戶(持股 id → 台幣) */
  dividendByItem: Map<string, number>;
  totalDividendsTWD: number;
  /** 未實現損益 + 已收股利 */
  totalReturnTWD: number;
  totalReturnPct: number;
};

/** 持股總覽數字(股票頁摘要卡片用) */
export function portfolioTotals(
  items: StockItem[],
  quotes: Record<string, StockQuote>,
  usdToTwd: number,
  dividendRecords: DividendRecord[],
): PortfolioTotals {
  let totalCostTWD = 0, totalValueTWD = 0, todayChangeTWD = 0, sellCostsTWD = 0;
  for (const item of items) {
    const quote = quotes[item.symbol];
    const { costTWD, valueTWD, rate } = positionTWD(item, quote, usdToTwd);
    totalCostTWD += costTWD;
    totalValueTWD += valueTWD;
    if (quote) {
      const prevClose = quote.price / (1 + quote.changePercent / 100);
      todayChangeTWD += (quote.price - prevClose) * item.shares * rate;
      const est = estimateSell(item, quote.price);
      sellCostsTWD += (est.fee + est.tax) * rate;
    }
  }
  const totalProfitTWD = totalValueTWD - totalCostTWD;
  const dividendByItem = allocateDividends(items, cashDividendsBySymbolTWD(dividendRecords, usdToTwd));
  const totalDividendsTWD = Array.from(dividendByItem.values()).reduce((s, v) => s + v, 0);
  const totalReturnTWD = totalProfitTWD + totalDividendsTWD;
  const pct = (n: number) => (totalCostTWD > 0 ? (n / totalCostTWD) * 100 : 0);
  return {
    totalCostTWD, totalValueTWD, todayChangeTWD, sellCostsTWD,
    totalProfitTWD, profitPercent: pct(totalProfitTWD),
    dividendByItem, totalDividendsTWD, totalReturnTWD, totalReturnPct: pct(totalReturnTWD),
  };
}

export type HoldingSortKey = 'default' | 'value' | 'profit' | 'return' | 'change';
export type HoldingView = {
  market: 'all' | '台股' | '海外';
  platform: string; // 'all' 或證券戶名稱
  sortKey: HoldingSortKey;
  sortDir: 'desc' | 'asc';
};

/** 依市場、證券戶篩選後排序;'default' 維持原順序 */
export function filterSortHoldings(
  items: StockItem[],
  quotes: Record<string, StockQuote>,
  usdToTwd: number,
  view: HoldingView,
): StockItem[] {
  const visible = items
    .filter(i => view.market === 'all' || (view.market === '台股') === (getMarket(i.symbol) === '台股'))
    .filter(i => view.platform === 'all' || platformOf(i) === view.platform);
  if (view.sortKey === 'default') return visible;

  const sortValue = (item: StockItem): number => {
    const quote = quotes[item.symbol];
    const { costTWD, valueTWD } = positionTWD(item, quote, usdToTwd);
    switch (view.sortKey) {
      case 'value': return valueTWD;
      case 'profit': return valueTWD - costTWD;
      case 'return': return costTWD > 0 ? (valueTWD - costTWD) / costTWD : 0;
      case 'change': return quote?.changePercent ?? 0;
      default: return 0;
    }
  };
  const dir = view.sortDir === 'desc' ? -1 : 1;
  return visible
    .map(item => ({ item, v: sortValue(item) }))
    .sort((a, b) => dir * (a.v - b.v))
    .map(x => x.item);
}

/** 依證券戶分組(保持出現順序) */
export function groupByPlatform(items: StockItem[]): Map<string, StockItem[]> {
  const groups = new Map<string, StockItem[]>();
  for (const item of items) {
    const key = platformOf(item);
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
