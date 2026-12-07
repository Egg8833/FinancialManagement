import { describe, it, expect } from 'vitest';
import { cardDueStatus, dueCardReminders, clampedDate } from './creditCard';
import type { CreditCard } from '../types';

const card = (over: Partial<CreditCard> = {}): CreditCard => ({
  id: 'c1', name: '御璽卡', bank: '國泰', statementDay: 5, dueDay: 20, billAmount: 12000, ...over,
});

describe('creditCard', () => {
  it('超過當月天數的日期取月底', () => {
    expect(clampedDate(2026, 1, 31).getDate()).toBe(28);
  });

  it('截止日未到 → 本月那期', () => {
    const st = cardDueStatus(card(), '2026-12-07');
    expect(st).toMatchObject({ dueDate: '2026-12-20', period: '2026-12', daysLeft: 13, paid: false });
    expect(st.nextStatementDate).toBe('2027-01-05');
  });

  it('本期已繳 → 看下一期', () => {
    const st = cardDueStatus(card({ paidPeriod: '2026-12' }), '2026-12-07');
    expect(st).toMatchObject({ dueDate: '2027-01-20', period: '2027-01', paid: false });
  });

  it('截止日已過且未繳 → 逾期;逾期超過寬限就看下一期', () => {
    expect(cardDueStatus(card(), '2026-12-23')).toMatchObject({ period: '2026-12', daysLeft: -3, paid: false });
    expect(cardDueStatus(card(), '2026-12-31')).toMatchObject({ period: '2027-01' });
  });

  it('提醒:3 天內、未繳、有金額;寄過的不重寄', () => {
    expect(dueCardReminders([card()], '2026-12-16')).toHaveLength(0);
    const due = dueCardReminders([card()], '2026-12-17');
    expect(due).toHaveLength(1);
    expect(due[0]).toMatchObject({ key: 'card:c1:2026-12', daysLeft: 3, name: '國泰 御璽卡' });
    expect(dueCardReminders([card()], '2026-12-17', ['card:c1:2026-12'])).toHaveLength(0);
    expect(dueCardReminders([card({ billAmount: 0 })], '2026-12-17')).toHaveLength(0);
    expect(dueCardReminders([card({ paidPeriod: '2026-12' })], '2026-12-19')).toHaveLength(0);
  });
});
