import { describe, it, expect } from 'vitest';
import { dropLegacyEarn } from './pledge';

describe('dropLegacyEarn', () => {
  it('略過舊版生息資產,保留借款與沒有類型欄位的舊資料', () => {
    const items = [
      { id: 'a', stakingType: 'borrow' },
      { id: 'b', stakingType: 'earn' },
      { id: 'c' },
    ];
    expect(dropLegacyEarn(items).map(i => i.id)).toEqual(['a', 'c']);
  });
});
