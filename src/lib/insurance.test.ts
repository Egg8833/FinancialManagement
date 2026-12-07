import { describe, it, expect } from 'vitest';
import {
  annualPremium, payEndDate, isPaidUp, premiumDates, nextPremiumDate, premiumsByMonth,
  summaryByType, duePremiumReminders, pruneBillReminderSent,
} from './insurance';
import type { InsurancePolicy } from '../types';

const policy = (over: Partial<InsurancePolicy> = {}): InsurancePolicy => ({
  id: 'p1', name: '終身醫療', insurer: '國泰人壽', type: 'medical', premium: 30000, frequency: 'annual',
  startDate: '2020-03-15', payYears: 20, coverage: 1000000, ...over,
});

describe('insurance', () => {
  it('年繳化保費', () => {
    expect(annualPremium(policy({ premium: 1000, frequency: 'monthly' }))).toBe(12000);
    expect(annualPremium(policy({ premium: 5000, frequency: 'semiannual' }))).toBe(10000);
  });

  it('繳費期滿日與是否期滿', () => {
    expect(payEndDate(policy())).toBe('2040-03-15');
    expect(payEndDate(policy({ payYears: 0 }))).toBeNull();
    expect(isPaidUp(policy({ payYears: 6 }), '2026-12-07')).toBe(true);
    expect(isPaidUp(policy(), '2026-12-07')).toBe(false);
  });

  it('繳費日依生效日推算,期滿後不再列出', () => {
    expect(premiumDates(policy({ frequency: 'quarterly' }), '2026-01-01', '2026-12-31'))
      .toEqual(['2026-03-15', '2026-06-15', '2026-09-15', '2026-12-15']);
    expect(premiumDates(policy({ payYears: 6 }), '2026-01-01', '2026-12-31')).toEqual([]);
    expect(premiumDates(policy({ startDate: '2020-01-31', frequency: 'monthly' }), '2026-02-01', '2026-02-28'))
      .toEqual(['2026-02-28']);
  });

  it('下次繳費日', () => {
    expect(nextPremiumDate(policy(), '2026-12-07')).toBe('2027-03-15');
    expect(nextPremiumDate(policy(), '2027-03-15')).toBe('2027-03-15');
    expect(nextPremiumDate(policy({ payYears: 6 }), '2026-12-07')).toBeNull();
  });

  it('每月保費分布', () => {
    const months = premiumsByMonth([policy(), policy({ id: 'p2', premium: 500, frequency: 'monthly' })], 2026);
    expect(months[2]).toBe(30500);
    expect(months[0]).toBe(500);
    expect(months.reduce((a, b) => a + b, 0)).toBe(36000);
  });

  it('依類型彙總,期滿保單不計年繳保費', () => {
    const s = summaryByType([policy(), policy({ id: 'p2', payYears: 6, coverage: 500000 })], '2026-12-07');
    expect(s).toEqual([{ type: 'medical', coverage: 1500000, annualPremium: 30000, count: 2 }]);
  });

  it('保費提醒 7 天內、不重寄', () => {
    expect(duePremiumReminders([policy()], '2027-03-07')).toHaveLength(0);
    const due = duePremiumReminders([policy()], '2027-03-08');
    expect(due).toMatchObject([{ key: 'ins:p1:2027-03-15', daysLeft: 7, amount: 30000 }]);
    expect(duePremiumReminders([policy()], '2027-03-08', ['ins:p1:2027-03-15'])).toHaveLength(0);
  });

  it('提醒紀錄只保留 60 天內', () => {
    expect(pruneBillReminderSent(['ins:p1:2026-01-01', 'ins:p1:2026-11-01', 'card:c1:2026-09', 'card:c1:2026-11'], '2026-12-07'))
      .toEqual(['ins:p1:2026-11-01', 'card:c1:2026-11']);
  });
});
