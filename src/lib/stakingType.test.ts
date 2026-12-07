import { describe, it, expect } from 'vitest';
import { isBorrow, isEarn, stakingTypeOf } from './stakingType';

describe('stakingType', () => {
  it('沒有 stakingType 的舊資料視為借款', () => {
    expect(stakingTypeOf({})).toBe('borrow');
    expect(isBorrow({})).toBe(true);
    expect(isEarn({})).toBe(false);
  });
  it('依欄位判斷', () => {
    expect(isEarn({ stakingType: 'earn' })).toBe(true);
    expect(isBorrow({ stakingType: 'borrow' })).toBe(true);
  });
});
