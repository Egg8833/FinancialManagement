import { describe, it, expect } from 'vitest';
import { buildSnapshotDetail, diffLines, diffCategories, previousSnapshot } from './snapshotDetail';
import { assetSnapshotSchema } from '../server/entitySchemas';
import type { AssetSnapshot, StockItem } from '../types';

const snap = (date: string, extra: Partial<AssetSnapshot> = {}): AssetSnapshot =>
  ({ id: date, date, totalAssets: 0, totalLiabilities: 0, netWorth: 0, ...extra });

describe('buildSnapshotDetail', () => {
  it('收集資產、負債、個股市值與當月支出,金額取整', () => {
    const d = buildSnapshotDetail({
      combinedAssets: [{ id: 'liquid', title: '流動資金', description: '', colorClass: '', bgClass: '', updatedAt: '', items: [{ id: 'a1', name: '活存', amount: 100.4 }] }],
      combinedLiabilities: [{ id: 'l1', name: '信用卡', description: '', amount: 50, updatedAt: '', icon: 'creditCard' }],
      stocks: [
        { id: 's1', symbol: '0050.TW', shares: 1000, avgCost: 0, platform: '元大' },
        { id: 's2', symbol: 'AAPL', shares: 0, avgCost: 0 },
      ] as StockItem[],
      quotes: { '0050.TW': { price: 100.5, changePercent: 0, currency: 'TWD' } },
      usdToTwd: 30,
      expenseItems: [{ id: 'e1', name: '房租', amount: 20000, category: 'General', isRecurring: true, customCategory: '居住' }],
      totalMonthlyIncome: 80000.6,
      totalMonthlyExpense: 30000,
    });
    expect(d.as).toEqual([{ k: 'a1', n: '活存', a: 100, g: '流動資金' }]);
    expect(d.li).toEqual([{ k: 'l1', n: '信用卡', a: 50 }]);
    expect(d.st).toEqual([{ k: 's1', n: '0050', a: 100500, g: '元大' }]);
    expect(d.ex).toEqual([{ k: 'e1', n: '房租', a: 20000, g: '居住' }]);
    expect(d.inc).toBe(80001);
  });
});

describe('diffLines', () => {
  it('標記上漲、下跌、新增、移除,依變動大小排序', () => {
    const rows = diffLines(
      [{ k: 'a', n: 'A', a: 110 }, { k: 'b', n: 'B', a: 50 }, { k: 'c', n: 'C', a: 30 }, { k: 'd', n: 'D', a: 5 }],
      [{ k: 'a', n: 'A', a: 100 }, { k: 'b', n: 'B', a: 80 }, { k: 'x', n: 'X', a: 20 }, { k: 'd', n: 'D', a: 5 }],
    );
    expect(rows.map(r => [r.key, r.status, r.delta])).toEqual([
      ['b', 'down', -30],
      ['c', 'new', 30],
      ['x', 'removed', -20],
      ['a', 'up', 10],
      ['d', 'same', 0],
    ]);
  });

  it('沒有前次資料時不計變動,依金額排序', () => {
    const rows = diffLines([{ k: 'a', n: 'A', a: 1 }, { k: 'b', n: 'B', a: 9 }], undefined);
    expect(rows.map(r => [r.key, r.before, r.delta])).toEqual([['b', null, 0], ['a', null, 0]]);
  });
});

describe('diffCategories', () => {
  it('舊快照也能比較四大類', () => {
    const rows = diffCategories(snap('2026-12-02', { liquid: 100, investment: 50 }), snap('2026-12-01', { liquid: 120, investment: 40 }));
    expect(rows.map(r => [r.name, r.delta, r.status])).toEqual([['流動資金', -20, 'down'], ['投資', 10, 'up']]);
  });
});

describe('previousSnapshot', () => {
  it('依日期找前一筆(不依陣列順序)', () => {
    const list = [snap('2026-12-03'), snap('2026-11-30'), snap('2026-12-01')];
    expect(previousSnapshot(list, list[0])?.date).toBe('2026-12-01');
    expect(previousSnapshot(list, list[1])).toBeUndefined();
  });
});

describe('assetSnapshotSchema', () => {
  it('保留細項,不會被伺服器剝除', () => {
    const detail = { as: [{ k: 'a', n: 'A', a: 1 }], li: [], st: [], ex: [], inc: 1, exp: 2 };
    const r = assetSnapshotSchema.safeParse({ ...snap('2026-12-02'), detail });
    expect(r.success && r.data.detail).toEqual(detail);
  });
});
