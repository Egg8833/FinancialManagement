import { describe, it, expect } from 'vitest';
import { monthlyInterestFromAssets } from './assetInterest';

describe('monthlyInterestFromAssets', () => {
  it('只計有年利率的項目', () => {
    const cats = [{
      id: 'liquid', title: '', description: '', colorClass: '', bgClass: '', updatedAt: '',
      items: [
        { id: '1', name: '高利活存', amount: 1_200_000, apy: 2 },
        { id: '2', name: '薪轉', amount: 500_000 },
        { id: '3', name: '負數', amount: -100, apy: 5 },
      ],
    }];
    expect(monthlyInterestFromAssets(cats)).toBe(2_000);
  });
});
