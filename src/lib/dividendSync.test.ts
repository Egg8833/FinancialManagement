import { describe, expect, it } from 'vitest';
import { dividendFetchPlan, mergeSyncedDividends } from './dividendSync';
import type { DividendRecord } from '../types';

const rec = (symbol: string, date: string, source: 'auto' | 'manual', shares = 1000): DividendRecord => ({
  id: `${source}-${symbol}-${date}`, symbol, date, dividendPerShare: 1, shares, currency: 'TWD', source,
});

describe('dividendFetchPlan 每個代號要從哪天開始查除息', () => {
  it('同代號跨證券戶、已賣出部位取最早的買進日;買進紀錄也算', () => {
    const plan = dividendFetchPlan([
      { symbol: '0050.TW', shares: 1000, purchaseDate: '2024-05-01' },
      { symbol: '0050.TW', shares: 500, purchaseDate: '2024-03-01', removedDate: '2024-09-01' },
      { symbol: '2330.TW', shares: 1000, purchaseDate: '2025-01-02', trades: [{ id: 't1', date: '2023-06-01', shares: 1000, price: 500, fee: 20 }] },
    ]);
    expect(plan).toEqual(new Map([['0050.TW', '2024-03-01'], ['2330.TW', '2023-06-01']]));
  });

  it('沒有任何日期的部位無法判斷,不查', () => {
    expect(dividendFetchPlan([{ symbol: 'AAPL', shares: 10 }])).toEqual(new Map());
  });
});

describe('mergeSyncedDividends 合併同步結果', () => {
  const prev = [
    rec('0050.TW', '2024-07-18', 'auto'),
    rec('0050.TW', '2024-01-18', 'manual'),
    rec('2330.TW', '2024-06-13', 'auto'),
  ];

  it('查到的代號:自動紀錄整批換成新的;手動紀錄保留', () => {
    const fresh = [rec('0050.TW', '2024-07-18', 'auto', 1500), rec('0050.TW', '2025-01-17', 'auto', 1500)];
    const merged = mergeSyncedDividends(prev, [{ symbol: '0050.TW', records: fresh }]);
    expect(merged.filter(r => r.symbol === '0050.TW' && r.source === 'auto')).toEqual(fresh);
    expect(merged).toContainEqual(rec('0050.TW', '2024-01-18', 'manual'));
  });

  it('查詢失敗(不在結果裡)的代號保留舊的自動紀錄', () => {
    const merged = mergeSyncedDividends(prev, [{ symbol: '0050.TW', records: [] }]);
    expect(merged).toContainEqual(rec('2330.TW', '2024-06-13', 'auto'));
  });

  it('查到但期間內沒有除息:該代號的舊自動紀錄清掉(例如持股日期改了)', () => {
    const merged = mergeSyncedDividends(prev, [{ symbol: '0050.TW', records: [] }]);
    expect(merged.some(r => r.symbol === '0050.TW' && r.source === 'auto')).toBe(false);
  });
});
