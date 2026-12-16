import { describe, it, expect } from 'vitest';
import type { StockItem, StockQuote } from '../types';
import { quoteStatus, missingQuoteSymbols, shouldDeferSnapshot } from './quoteStatus';

const item = (symbol: string, shares = 1000) => ({ id: symbol, symbol, shares, avgCost: 100 }) as StockItem;
const q = { price: 600 } as StockQuote;

describe('quoteStatus', () => {
  it('沒有持股:ok', () => {
    expect(quoteStatus({ items: [], quotes: {}, lastUpdated: '', quoteError: true })).toEqual({ kind: 'ok' });
  });

  it('查價失敗:列出以成本計的代號,並延後今天的快照', () => {
    const s = quoteStatus({ items: [item('2330.TW'), item('AAPL')], quotes: { AAPL: q }, lastUpdated: '', quoteError: true });
    expect(s).toEqual({ kind: 'failed', missing: ['2330'] });
    expect(shouldDeferSnapshot(s)).toBe(true);
  });

  it('查價失敗但每檔都有上次的報價:提示但不延後快照', () => {
    const s = quoteStatus({ items: [item('AAPL')], quotes: { AAPL: q }, lastUpdated: '09:30', quoteError: true });
    expect(s).toEqual({ kind: 'failed', missing: [] });
    expect(shouldDeferSnapshot(s)).toBe(false);
  });

  it('查價成功但有代號查不到:missing,不延後快照', () => {
    const s = quoteStatus({ items: [item('9999.TWO'), item('AAPL')], quotes: { AAPL: q }, lastUpdated: '09:30', quoteError: false });
    expect(s).toEqual({ kind: 'missing', missing: ['9999'] });
    expect(shouldDeferSnapshot(s)).toBe(false);
  });

  it('報價還在查(沒失敗、沒更新時間):ok', () => {
    expect(quoteStatus({ items: [item('AAPL')], quotes: {}, lastUpdated: '', quoteError: false })).toEqual({ kind: 'ok' });
  });
});

describe('missingQuoteSymbols', () => {
  it('同代號多筆只列一次;股數 0 不算', () => {
    expect(missingQuoteSymbols([item('2330.TW'), item('2330.TW'), item('0050.TW', 0)], {})).toEqual(['2330']);
  });
});
