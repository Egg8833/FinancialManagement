import { describe, it, expect } from 'vitest';
import { pickQuotes } from './quoteMerge';
import type { StockQuote } from '../types';

const q = (price: number) => ({ price }) as StockQuote;

describe('pickQuotes', () => {
  it('回應缺少某一檔時沿用上次的報價,不讓市值跳回成本', () => {
    expect(pickQuotes(['A', 'B'], { A: q(11) }, { A: q(10), B: q(20) })).toEqual({ A: q(11), B: q(20) });
  });

  it('已不在清單內的代號不保留', () => {
    expect(pickQuotes(['A'], { A: q(11), B: q(21) }, { B: q(20) })).toEqual({ A: q(11) });
  });

  it('從來沒有報價的代號不會憑空出現', () => {
    expect(pickQuotes(['A', 'C'], { A: q(11) }, {})).toEqual({ A: q(11) });
  });
});
