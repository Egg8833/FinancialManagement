import type { StockItem, StockQuote } from '../types';
import { getMarket, type Market } from './stockUtils';
import { positionTWD, formatQty, isSingleStock } from './stockCalc';
import { platformOf } from './stockPortfolio';

/** 單一個股（不含 ETF、基金）占比超過此值時標示集中風險；股票頁與健康評分共用 */
export const CONCENTRATION_PCT = 30;

export type BrokerageHolding = {
  symbol: string;
  name: string;
  shares: number;
  costTWD: number;
  valueTWD: number;
  dividendTWD: number;
};

export type BrokerageAccount = {
  platform: string;
  holdings: BrokerageHolding[];
  costTWD: number;
  valueTWD: number;
  dividendTWD: number;
};

export type MergedStock = {
  symbol: string;
  name: string;
  market: Market;
  /** 單一個股(不是 ETF 或基金) */
  isSingle: boolean;
  shares: number;
  nativeCost: number;
  currencySymbol: string;
  costTWD: number;
  valueTWD: number;
  dividendTWD: number;
  platforms: { platform: string; shares: number }[];
};

export type BrokerageTotals = {
  cost: number;
  value: number;
  dividend: number;
  profit: number;
  /** 台股合計股數(換算張數用) */
  twShares: number;
};

export type BrokerageSummaryData = {
  /** 依證券戶彙總,市值由大到小;各戶內同代號合併 */
  accounts: BrokerageAccount[];
  /** 跨證券戶依代號合併,市值由大到小 */
  stocks: MergedStock[];
  totals: BrokerageTotals;
};

/** 報酬率(%);成本為 0 時回 0 */
export const pct = (profit: number, cost: number) => (cost > 0 ? (profit / cost) * 100 : 0);
/** 台股代號去掉 .TW 後綴 */
export const shortSymbol = (s: string) => (s.endsWith('.TW') ? s.slice(0, -3) : s);
/** 占總市值比例(%) */
export const weightOf = (value: number, total: number) => (total > 0 ? (value / total) * 100 : 0);

export function summarizeBrokerage(
  stockItems: StockItem[],
  stockQuotes: Record<string, StockQuote>,
  usdToTwd: number,
  dividendByItem: Map<string, number>,
): BrokerageSummaryData {
  const accounts = new Map<string, BrokerageAccount>();
  const merged = new Map<string, MergedStock>();

  for (const item of stockItems) {
    const platform = platformOf(item);
    const quote = stockQuotes[item.symbol];
    const { costTWD, valueTWD, rate } = positionTWD(item, quote, usdToTwd);
    const dividendTWD = dividendByItem.get(item.id) ?? 0;

    // 跨證券戶依代號合併
    let m = merged.get(item.symbol);
    if (!m) {
      m = {
        symbol: item.symbol,
        name: quote?.shortName || '',
        market: getMarket(item.symbol),
        isSingle: isSingleStock(item.symbol, quote),
        shares: 0,
        nativeCost: 0,
        currencySymbol: rate === 1 ? 'NT$' : '$',
        costTWD: 0,
        valueTWD: 0,
        dividendTWD: 0,
        platforms: [],
      };
      merged.set(item.symbol, m);
    }
    m.shares += item.shares;
    m.nativeCost += item.avgCost;
    m.costTWD += costTWD;
    m.valueTWD += valueTWD;
    m.dividendTWD += dividendTWD;
    const mp = m.platforms.find(p => p.platform === platform);
    if (mp) mp.shares += item.shares;
    else m.platforms.push({ platform, shares: item.shares });

    let acc = accounts.get(platform);
    if (!acc) {
      acc = { platform, holdings: [], costTWD: 0, valueTWD: 0, dividendTWD: 0 };
      accounts.set(platform, acc);
    }
    acc.costTWD += costTWD;
    acc.valueTWD += valueTWD;
    acc.dividendTWD += dividendTWD;

    // 同一證券戶內同代號合併
    const existing = acc.holdings.find(h => h.symbol === item.symbol);
    if (existing) {
      existing.shares += item.shares;
      existing.costTWD += costTWD;
      existing.valueTWD += valueTWD;
      existing.dividendTWD += dividendTWD;
    } else {
      acc.holdings.push({ symbol: item.symbol, name: quote?.shortName || '', shares: item.shares, costTWD, valueTWD, dividendTWD });
    }
  }

  const accountList = Array.from(accounts.values()).sort((a, b) => b.valueTWD - a.valueTWD);
  for (const r of accountList) r.holdings.sort((a, b) => b.valueTWD - a.valueTWD);
  const stocks = Array.from(merged.values()).sort((a, b) => b.valueTWD - a.valueTWD);

  const cost = accountList.reduce((s, r) => s + r.costTWD, 0);
  const value = accountList.reduce((s, r) => s + r.valueTWD, 0);
  const dividend = accountList.reduce((s, r) => s + r.dividendTWD, 0);
  const twShares = stocks.filter(s => s.market === '台股').reduce((sum, s) => sum + s.shares, 0);

  return { accounts: accountList, stocks, totals: { cost, value, dividend, profit: value - cost, twShares } };
}

/** 占總市值達 CONCENTRATION_PCT 以上的單一個股 */
export function concentratedStocks(data: BrokerageSummaryData): MergedStock[] {
  return data.stocks.filter(s => s.isSingle && weightOf(s.valueTWD, data.totals.value) >= CONCENTRATION_PCT);
}

type CsvRow = (string | number)[];
const r2 = (n: number) => +n.toFixed(2);

/** 「依股票合併」檢視的 CSV 內容(含表頭與合計列) */
export function mergedStocksCsv({ stocks, totals }: BrokerageSummaryData): CsvRow[] {
  return [
    ['代號', '名稱', '市場', '合計股數', '張/股', '分布證券戶', '均價(原幣)', '成本(TWD)', '市值(TWD)', '損益(TWD)', '報酬率%', '已收股利(TWD)', '含息報酬率%', '占比%'],
    ...stocks.map(s => {
      const profit = s.valueTWD - s.costTWD;
      return [
        shortSymbol(s.symbol), s.name, s.market, s.shares, formatQty(s.shares, s.market),
        s.platforms.map(p => `${p.platform} ${formatQty(p.shares, s.market)}`).join('; '),
        s.shares > 0 ? r2(s.nativeCost / s.shares) : 0,
        Math.round(s.costTWD), Math.round(s.valueTWD), Math.round(profit), r2(pct(profit, s.costTWD)),
        Math.round(s.dividendTWD), r2(pct(profit + s.dividendTWD, s.costTWD)), r2(weightOf(s.valueTWD, totals.value)),
      ];
    }),
    ['合計', '', '', '', '', '', '', Math.round(totals.cost), Math.round(totals.value), Math.round(totals.profit),
      r2(pct(totals.profit, totals.cost)), Math.round(totals.dividend), r2(pct(totals.profit + totals.dividend, totals.cost)), 100],
  ];
}

/** 「依證券戶」檢視的 CSV 內容(每戶明細 + 小計,最後合計) */
export function accountsCsv({ accounts, totals }: BrokerageSummaryData): CsvRow[] {
  return [
    ['證券戶', '代號', '名稱', '股數', '成本(TWD)', '市值(TWD)', '損益(TWD)', '報酬率%', '已收股利(TWD)'],
    ...accounts.flatMap(r => [
      ...r.holdings.map(h => {
        const profit = h.valueTWD - h.costTWD;
        return [r.platform, shortSymbol(h.symbol), h.name, h.shares, Math.round(h.costTWD), Math.round(h.valueTWD),
          Math.round(profit), r2(pct(profit, h.costTWD)), Math.round(h.dividendTWD)];
      }),
      [`${r.platform} 小計`, '', '', '', Math.round(r.costTWD), Math.round(r.valueTWD),
        Math.round(r.valueTWD - r.costTWD), r2(pct(r.valueTWD - r.costTWD, r.costTWD)), Math.round(r.dividendTWD)],
    ]),
    ['合計', '', '', '', Math.round(totals.cost), Math.round(totals.value), Math.round(totals.profit),
      r2(pct(totals.profit, totals.cost)), Math.round(totals.dividend)],
  ];
}
