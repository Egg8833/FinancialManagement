import { describe, it, expect } from 'vitest';
import type { AssetSnapshot, SnapshotLine } from '../types';
import { explainChange, explainPeriod, biggestMonthChange } from './netWorthAttribution';

function snap(date: string, p: {
  liquid?: number; investment?: number; fixed?: number; receivable?: number;
  other?: number; liab?: number; stocks?: SnapshotLine[];
}): AssetSnapshot {
  const liquid = p.liquid ?? 0, investment = p.investment ?? 0, fixed = p.fixed ?? 0;
  const receivable = p.receivable ?? 0, other = p.other ?? 0, liab = p.liab ?? 0;
  const totalAssets = liquid + investment + fixed + receivable + other;
  const s: AssetSnapshot = {
    id: date, date, totalAssets, totalLiabilities: liab, netWorth: totalAssets - liab,
    liquid, investment, fixed, receivable,
  };
  if (p.stocks) {
    const stockTotal = p.stocks.reduce((t, l) => t + l.a, 0);
    s.detail = {
      as: stockTotal > 0 ? [{ k: 'auto-stocks', n: '自動化股票投資', a: stockTotal }] : [],
      li: [], st: p.stocks, ex: [], inc: 0, exp: 0,
    };
  }
  return s;
}

const sum = (ds: { delta: number }[]) => ds.reduce((t, d) => t + d.delta, 0);

describe('explainChange', () => {
  it('沒有個股明細:依四大類與負債拆解,加總等於淨值變化', () => {
    const a = snap('2026-10-31', { liquid: 100_000, investment: 500_000, fixed: 0, liab: 200_000 });
    const b = snap('2026-11-30', { liquid: 130_000, investment: 450_000, fixed: 0, liab: 180_000 });
    const r = explainChange(a, b);
    expect(r.total).toBe(0 + 30_000 - 50_000 + 20_000);
    expect(r.drivers.map(d => d.key)).toEqual(['investment', 'cash', 'debt']);
    expect(r.drivers.find(d => d.key === 'investment')!.label).toBe('投資(含股票)');
    expect(r.drivers.find(d => d.key === 'debt')!.delta).toBe(20_000);
    expect(sum(r.drivers)).toBe(r.total);
    expect(r.stockPriceEstimated).toBe(false);
  });

  it('有個股明細:既有持股算股價漲跌、新買進算買賣,其他投資另列', () => {
    const a = snap('2026-10-31', {
      liquid: 300_000, investment: 600_000,
      stocks: [{ k: 's1', n: '2330', a: 500_000 }],
    });
    // 2330 漲 80,000;用 100,000 現金買 0050;基金(其他投資)多 20,000
    const b = snap('2026-11-30', {
      liquid: 200_000, investment: 800_000,
      stocks: [{ k: 's1', n: '2330', a: 580_000 }, { k: 's2', n: '0050', a: 100_000 }],
    });
    const r = explainChange(a, b);
    const get = (k: string) => r.drivers.find(d => d.key === k)?.delta;
    expect(get('stockPrice')).toBe(80_000);
    expect(get('stockTrade')).toBe(100_000);
    expect(get('cash')).toBe(-100_000);
    expect(get('investment')).toBe(20_000);
    expect(sum(r.drivers)).toBe(r.total);
    expect(r.total).toBe(100_000);
    expect(r.stockPriceEstimated).toBe(true);
  });

  it('全部賣出:算成買賣(負值)', () => {
    const a = snap('2026-10-31', { liquid: 0, investment: 50_000, stocks: [{ k: 's1', n: '2330', a: 50_000 }] });
    const b = snap('2026-11-30', { liquid: 52_000, investment: 0, stocks: [] });
    const r = explainChange(a, b);
    expect(r.drivers.find(d => d.key === 'stockTrade')!.delta).toBe(-50_000);
    expect(r.drivers.find(d => d.key === 'cash')!.delta).toBe(52_000);
    expect(sum(r.drivers)).toBe(r.total);
  });

  it('自訂類別的資產變化列為「其他資產」', () => {
    const a = snap('2026-10-31', { liquid: 10_000, other: 0 });
    const b = snap('2026-11-30', { liquid: 10_000, other: 5_000 });
    const r = explainChange(a, b);
    expect(r.drivers).toEqual([{ key: 'otherAssets', label: '其他資產', delta: 5_000 }]);
  });

  it('沒有任何變化:drivers 為空', () => {
    const a = snap('2026-10-31', { liquid: 10_000 });
    expect(explainChange(a, { ...a, id: 'x', date: '2026-11-01' }).drivers).toEqual([]);
  });
});

describe('explainPeriod', () => {
  it('不論輸入順序,比較最早與最晚一筆', () => {
    const r = explainPeriod([
      snap('2026-11-30', { liquid: 300 }),
      snap('2026-09-30', { liquid: 100 }),
      snap('2026-10-31', { liquid: 900 }),
    ])!;
    expect(r.from.date).toBe('2026-09-30');
    expect(r.to.date).toBe('2026-11-30');
    expect(r.total).toBe(200);
  });

  it('少於 2 筆回傳 null', () => {
    expect(explainPeriod([snap('2026-11-30', { liquid: 1 })])).toBeNull();
  });
});

describe('biggestMonthChange', () => {
  it('以上月最後一筆為基準,找出變動(絕對值)最大的月份', () => {
    const r = biggestMonthChange([
      snap('2026-09-01', { liquid: 100_000 }),
      snap('2026-09-30', { liquid: 110_000 }),   // 9 月 +10,000(第一個月用月初當基準)
      snap('2026-10-15', { liquid: 120_000 }),
      snap('2026-10-31', { liquid: 60_000 }),    // 10 月 −50,000
      snap('2026-11-30', { liquid: 90_000 }),    // 11 月 +30,000
    ])!;
    expect(r.month).toBe('2026-10');
    expect(r.total).toBe(-50_000);
    expect(r.from.date).toBe('2026-09-30');
    expect(r.to.date).toBe('2026-10-31');
  });

  it('只有一個月:回傳 null', () => {
    expect(biggestMonthChange([
      snap('2026-11-01', { liquid: 1 }),
      snap('2026-11-30', { liquid: 5 }),
    ])).toBeNull();
  });

  it('每月都沒變化:回傳 null', () => {
    expect(biggestMonthChange([
      snap('2026-10-31', { liquid: 5 }),
      snap('2026-11-30', { liquid: 5 }),
    ])).toBeNull();
  });
});
