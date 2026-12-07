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

describe('planEarnMigration', () => {
  const liquid = { id: 'liquid', title: '流動資金', description: '', colorClass: '', bgClass: '', updatedAt: '', items: [] };
  const earn = { id: 's1', name: '高利活存', protocol: 'Richart', amount: 0, value: 100_000, apy: 1.6, stakingType: 'earn' as const };
  const borrow = { id: 's2', name: '質押', protocol: '元大', amount: 0, value: 50_000, apy: 2.5, stakingType: 'borrow' as const };

  it('沒有生息資產時回 null', async () => {
    const { planEarnMigration } = await import('./assetInterest');
    expect(planEarnMigration([liquid], [borrow])).toBeNull();
  });

  it('搬到流動資金,帶年利率與平台名稱;借款留在 staking', async () => {
    const { planEarnMigration } = await import('./assetInterest');
    const plan = planEarnMigration([liquid], [earn, borrow])!;
    expect(plan.categoryId).toBe('liquid');
    expect(plan.newItems).toEqual([{ id: 'earn-s1', name: '高利活存（Richart）', amount: 100_000, apy: 1.6 }]);
    expect(plan.remainingStaking).toEqual([borrow]);
  });

  it('已搬過的不重複加入;沒有流動資金類別時 categoryId 為 null;已結清的不搬', async () => {
    const { planEarnMigration } = await import('./assetInterest');
    const done = { ...liquid, items: [{ id: 'earn-s1', name: 'x', amount: 1 }] };
    expect(planEarnMigration([done], [earn])!.newItems).toEqual([]);
    expect(planEarnMigration([], [earn])!.categoryId).toBeNull();
    expect(planEarnMigration([liquid], [{ ...earn, closedDate: '2026-01-01' }])).toBeNull();
  });
});
