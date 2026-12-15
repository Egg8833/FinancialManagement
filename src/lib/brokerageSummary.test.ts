import { describe, it, expect } from 'vitest';
import type { StockItem, StockQuote } from '../types';
import {
  summarizeBrokerage, concentratedStocks, mergedStocksCsv, accountsCsv, pct, shortSymbol, weightOf,
} from './brokerageSummary';

// avgCost 為該筆持股的總成本(原幣別)
const item = (id: string, symbol: string, shares: number, avgCost: number, platform?: string): StockItem =>
  ({ id, symbol, shares, avgCost, platform });

const quotes: Record<string, StockQuote> = {
  '2330.TW': { price: 110, changePercent: 0, currency: 'TWD', shortName: '台積電' },
  AAPL: { price: 20, changePercent: 0, currency: 'USD', shortName: 'Apple' },
};

const items = [
  item('a', '2330.TW', 1000, 100_000, '國泰'),
  item('b', '2330.TW', 500, 50_000, '富邦'),
  item('c', 'AAPL', 10, 300, '富邦'),
  item('d', '2330.TW', 100, 10_000, '國泰'),   // 同戶同代號:合併
];
const dividends = new Map([['a', 3000], ['c', 100]]);

describe('summarizeBrokerage', () => {
  const data = summarizeBrokerage(items, quotes, 30, dividends);

  it('依證券戶彙總並依市值排序,同戶同代號合併', () => {
    expect(data.accounts.map(a => a.platform)).toEqual(['國泰', '富邦']);
    const cathay = data.accounts[0];
    expect(cathay.holdings).toHaveLength(1);
    expect(cathay.holdings[0]).toMatchObject({ symbol: '2330.TW', shares: 1100, costTWD: 110_000, valueTWD: 121_000, dividendTWD: 3000 });
    // 富邦:2330 市值 55,000 > AAPL 6,000 → 2330 排前面
    expect(data.accounts[1].holdings.map(h => h.symbol)).toEqual(['2330.TW', 'AAPL']);
    expect(data.accounts[1]).toMatchObject({ costTWD: 50_000 + 9_000, valueTWD: 55_000 + 6_000, dividendTWD: 100 });
  });

  it('跨證券戶依代號合併,記錄各戶股數與幣別符號', () => {
    const tsmc = data.stocks.find(s => s.symbol === '2330.TW')!;
    expect(tsmc).toMatchObject({ shares: 1600, nativeCost: 160_000, market: '台股', currencySymbol: 'NT$', name: '台積電' });
    expect(tsmc.platforms).toEqual([{ platform: '國泰', shares: 1100 }, { platform: '富邦', shares: 500 }]);
    expect(data.stocks.find(s => s.symbol === 'AAPL')!.currencySymbol).toBe('$');
  });

  it('合計與台股股數', () => {
    expect(data.totals).toEqual({
      cost: 169_000, value: 182_000, dividend: 3100, profit: 13_000, twShares: 1600,
    });
  });

  it('單檔占比達 30% 列為集中', () => {
    expect(concentratedStocks(data).map(s => s.symbol)).toEqual(['2330.TW']);
  });

  it('ETF 本身已分散,占比再高也不列為集中(與健康評分一致)', () => {
    const etfOnly = [{ ...items[0], id: 'etf', symbol: '0050.TW', shares: 1000, avgCost: 100_000 }];
    expect(concentratedStocks(summarizeBrokerage(etfOnly, {}, 30, new Map()))).toEqual([]);
    const voo = [{ ...items[0], id: 'voo', symbol: 'VOO', shares: 10, avgCost: 5_000 }];
    const quote = { price: 600, changePercent: 0, currency: 'USD', shortName: 'VOO' };
    expect(concentratedStocks(summarizeBrokerage(voo, { VOO: { ...quote, isFund: true } }, 30, new Map()))).toEqual([]);
    expect(concentratedStocks(summarizeBrokerage(voo, { VOO: { ...quote, isFund: false } }, 30, new Map()))).toHaveLength(1);
  });

  it('沒有持股時回傳空結果', () => {
    const empty = summarizeBrokerage([], {}, 30, new Map());
    expect(empty.accounts).toEqual([]);
    expect(empty.stocks).toEqual([]);
    expect(empty.totals.value).toBe(0);
  });
});

describe('CSV', () => {
  const data = summarizeBrokerage(items, quotes, 30, dividends);

  it('依股票合併:表頭 + 每檔一列 + 合計', () => {
    const rows = mergedStocksCsv(data);
    expect(rows).toHaveLength(1 + 2 + 1);
    expect(rows[1].slice(0, 3)).toEqual(['2330', '台積電', '台股']);
    expect(rows.at(-1)![0]).toBe('合計');
    expect(rows.at(-1)![8]).toBe(182_000);
  });

  it('依證券戶:每戶明細後接小計,最後合計', () => {
    const rows = accountsCsv(data);
    expect(rows.map(r => r[0])).toEqual(['證券戶', '國泰', '國泰 小計', '富邦', '富邦', '富邦 小計', '合計']);
  });
});

describe('小工具', () => {
  it('pct / weightOf 分母為 0 時回 0', () => {
    expect(pct(10, 0)).toBe(0);
    expect(pct(10, 100)).toBe(10);
    expect(weightOf(5, 0)).toBe(0);
    expect(weightOf(25, 100)).toBe(25);
  });
  it('shortSymbol 只去掉 .TW', () => {
    expect(shortSymbol('2330.TW')).toBe('2330');
    expect(shortSymbol('6488.TWO')).toBe('6488.TWO');
    expect(shortSymbol('AAPL')).toBe('AAPL');
  });
});
