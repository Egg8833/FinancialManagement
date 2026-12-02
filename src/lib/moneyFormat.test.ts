import { describe, it, expect } from 'vitest';
import { makeMoneyFormat, MASK } from './moneyFormat';

describe('makeMoneyFormat', () => {
  const f = makeMoneyFormat(true);

  it('金額四捨五入、千分位、幣別', () => {
    expect(f.num(1234.6)).toBe('1,235');
    expect(f.money(1234.4)).toBe('NT$1,234');
    expect(f.money(99.5, 'USD')).toBe('$100');
    expect(f.money(-500)).toBe('−NT$500');
  });

  it('正負號與萬、股數', () => {
    expect(f.signed(1200)).toBe('+1,200');
    expect(f.signed(-1200)).toBe('−1,200');
    expect(f.signed(0)).toBe('0');
    expect(f.wan(123_456)).toBe('12.3萬');
    expect(f.qty(12.3456789)).toBe('12.3457');
  });

  it('隱藏時一律遮罩', () => {
    const h = makeMoneyFormat(false);
    expect(h.show).toBe(false);
    for (const s of [h.num(1), h.money(1), h.signed(1), h.wan(1), h.qty(1)]) expect(s).toBe(MASK);
  });
});
