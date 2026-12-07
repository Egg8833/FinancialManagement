import { describe, it, expect } from 'vitest';
import { toMarketSnapshot, quoteChangePoints, marketPointPct, toReturnSeries, MARKET_SYMBOLS } from './marketIndex';
import { buildPortfolioSeries } from './portfolioSeries';
import { assetSnapshotSchema } from '../server/entitySchemas';
import { buildSnapshot } from './snapshotUtils';
import type { StockItem } from '../types';

describe('quoteChangePoints', () => {
  it('優先用 change 欄位', () => {
    expect(quoteChangePoints({ price: 23000, changePercent: 1, change: 150.5, currency: 'TWD' })).toBe(150.5);
  });
  it('沒有 change 時由漲跌幅反推', () => {
    // 前收 100、漲 10% → 110,漲 10 點
    expect(quoteChangePoints({ price: 110, changePercent: 10, currency: 'TWD' })).toBeCloseTo(10);
  });
});

describe('toMarketSnapshot', () => {
  it('依清單順序輸出、四捨五入到兩位、略過沒有報價的指數', () => {
    const snap = toMarketSnapshot({
      '^GSPC': { price: 6000.123, changePercent: -0.5, change: -30.456, currency: 'USD' },
      '^TWII': { price: 23456.789, changePercent: 1, change: 232.2, currency: 'TWD' },
      '2330.TW': { price: 1000, changePercent: 0, currency: 'TWD' },
    });
    expect(snap).toEqual([
      { s: '^TWII', c: 23456.79, d: 232.2 },
      { s: '^GSPC', c: 6000.12, d: -30.46 },
    ]);
  });
  it('價格無效時略過', () => {
    expect(toMarketSnapshot({ '^TWII': { price: 0, changePercent: 0, currency: 'TWD' } })).toEqual([]);
  });
});

describe('marketPointPct', () => {
  it('以前收計算漲跌幅', () => {
    expect(marketPointPct({ s: '^TWII', c: 110, d: 10 })).toBeCloseTo(10);
    expect(marketPointPct({ s: '^TWII', c: 90, d: -10 })).toBeCloseTo(-10);
  });
});

describe('toReturnSeries', () => {
  it('換算為相對起點的報酬率', () => {
    const r = toReturnSeries([{ date: 'a', v: 100 }, { date: 'b', v: 110 }, { date: 'c', v: 95 }], p => p.v);
    expect(r.map(p => Math.round(p.pct * 100) / 100)).toEqual([0, 10, -5]);
  });
  it('起點為 0 時回傳空陣列', () => {
    expect(toReturnSeries([{ date: 'a', v: 0 }, { date: 'b', v: 1 }], p => p.v)).toEqual([]);
  });
});

describe('buildPortfolioSeries', () => {
  const items = [
    { id: '1', symbol: '2330.TW', shares: 10, avgCost: 1, purchaseDate: '2026-01-02' },
    { id: '2', symbol: 'AAPL', shares: 1, avgCost: 1 },
  ] as StockItem[];
  const bars = new Map([
    ['2330.TW', [{ date: '2026-01-01', close: 100 }, { date: '2026-01-02', close: 110 }]],
    ['AAPL', [{ date: '2026-01-01', close: 10 }]],
  ]);

  it('購買日前不計入,缺價日沿用前一天,美股換匯', () => {
    expect(buildPortfolioSeries(items, bars, 30)).toEqual([
      { date: '2026-01-01', value: 300 },
      { date: '2026-01-02', value: 1100 + 300 },
    ]);
  });
  it('respectPurchaseDate:false 時把目前持股套用整段期間', () => {
    expect(buildPortfolioSeries(items, bars, 30, { respectPurchaseDate: false })[0]).toEqual({ date: '2026-01-01', value: 1000 + 300 });
  });
});

describe('快照的大盤欄位', () => {
  const base = { id: 's1', date: '2026-12-07', totalAssets: 1, totalLiabilities: 0, netWorth: 1 };

  it('schema 保留 market(不被剝除)', () => {
    const r = assetSnapshotSchema.safeParse({ ...base, market: [{ s: '^TWII', c: 23000, d: -12.5 }] });
    expect(r.success).toBe(true);
    expect(r.success && r.data.market).toEqual([{ s: '^TWII', c: 23000, d: -12.5 }]);
  });
  it('schema 拒絕非數值點數', () => {
    expect(assetSnapshotSchema.safeParse({ ...base, market: [{ s: '^TWII', c: 'x', d: 0 }] }).success).toBe(false);
  });
  it('buildSnapshot 帶入 market;空陣列時不寫入欄位', () => {
    const params = {
      assets: [], combinedAssets: [], totalAssets: 1, totalLiabilities: 0, netWorth: 1,
      totalMonthlyIncome: 0, totalMonthlyExpense: 0, monthlyNetCashFlow: 0, snapshots: [], date: '2026-12-07',
    };
    expect(buildSnapshot({ ...params, market: [{ s: '^TWII', c: 1, d: 0 }] }).market).toEqual([{ s: '^TWII', c: 1, d: 0 }]);
    expect('market' in buildSnapshot({ ...params, market: [] })).toBe(false);
  });
  it('追蹤的指數代號都通過代號驗證', async () => {
    const { isValidSymbol } = await import('./symbolValidation');
    expect(MARKET_SYMBOLS.every(isValidSymbol)).toBe(true);
  });
});

describe('marketPointFromBars', () => {
  const bars = [
    { date: '2026-12-03', close: 100 },
    { date: '2026-12-04', close: 105 },
    { date: '2026-12-08', close: 90 },
  ];
  it('取當天(含)之前最後一個交易日,與再前一日比較', async () => {
    const { marketPointFromBars } = await import('./marketIndex');
    // 12/7 週一但資料只到 12/4:沿用 12/4 收盤
    expect(marketPointFromBars('^TWII', bars, '2026-12-07')).toEqual({ s: '^TWII', c: 105, d: 5 });
    expect(marketPointFromBars('^TWII', bars, '2026-12-08')).toEqual({ s: '^TWII', c: 90, d: -15 });
  });
  it('資料不足兩天時回傳 null', async () => {
    const { marketPointFromBars } = await import('./marketIndex');
    expect(marketPointFromBars('^TWII', bars, '2026-12-03')).toBeNull();
  });
});

describe('mergeStockLines', () => {
  it('同代號合併市值,群組標示證券戶或筆數', async () => {
    const { mergeStockLines } = await import('./snapshotDetail');
    const merged = mergeStockLines([
      { k: 'a', n: '2330', a: 100, g: '國泰' },
      { k: 'b', n: '2330', a: 200, g: '元大' },
      { k: 'c', n: '2330', a: 50, g: '國泰' },
      { k: 'd', n: '0050', a: 10, g: '國泰' },
      { k: 'e', n: '0050', a: 20, g: '國泰' },
      { k: 'f', n: 'AAPL', a: 5 },
    ]);
    expect(merged).toEqual([
      { k: 'sym:2330', n: '2330', a: 350, g: '國泰、元大' },
      { k: 'sym:0050', n: '0050', a: 30, g: '國泰・2 筆' },
      { k: 'sym:AAPL', n: 'AAPL', a: 5 },
    ]);
  });
});
