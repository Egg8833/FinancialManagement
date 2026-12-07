import { describe, it, expect } from 'vitest';
import { parseFinancialState } from './appStateParse';

describe('parseFinancialState', () => {
  it('每月收支合併舊版整包鍵與依年份拆分的鍵', () => {
    const item = { id: 'e1', amount: 100 };
    const r = parseFinancialState({
      monthlyRecords: { '2025-12': { income: [], expense: [item] } },
      'monthlyRecords:2026': { '2026-01': { income: [item], expense: [] } },
    });
    expect(Object.keys(r.monthlyRecords).sort()).toEqual(['2025-12', '2026-01']);
    expect(r.monthlyRecords['2026-01'].income).toEqual([item]);
  });

  it('空狀態回傳預設值', () => {
    expect(parseFinancialState({})).toEqual({
      stockItems: [],
      stakingItems: [],
      loans: [],
      cashflowTemplate: { income: [], expense: [] },
      monthlyRecords: {},
      usdToTwd: 32,
      reportSchedule: 'none',
      lastReportSent: '',
      pledgeAlertLastSent: { warning: '', danger: '' },
      dividendRecords: [],
      annualEntries: [],
      dividendReminder: false,
      dividendReminderSent: [],
      priceAlertEmail: false,
      priceAlertSent: [],
    });
  });

  it('保留合法資料與未驗證的額外欄位', () => {
    const stock = { id: 's1', symbol: '2330.TW', shares: 1000, avgCost: 500, collateralShares: 1000, notes: 'x' };
    const r = parseFinancialState({ stockItems: [stock], usdToTwd: 31.5, reportSchedule: 'weekly' });
    expect(r.stockItems).toEqual([stock]);
    expect(r.usdToTwd).toBe(31.5);
    expect(r.reportSchedule).toBe('weekly');
  });

  it('略過不合格的單筆,不影響其他筆', () => {
    const r = parseFinancialState({
      stockItems: [
        { symbol: '2330.TW', shares: 1000, avgCost: 500 },
        { symbol: '0050.TW', shares: '100', avgCost: 100 },
        null,
      ],
      loans: [{ name: 'L', bank: 'B', principal: 1, interestRate: 2, monthlyPayment: 'x', remainingPeriods: 3 }],
    });
    expect(r.stockItems.map(s => s.symbol)).toEqual(['2330.TW']);
    expect(r.loans).toEqual([]);
  });

  it('欄位型別錯誤時回預設值而非丟錯', () => {
    const r = parseFinancialState({
      stockItems: { not: 'an array' },
      cashflowTemplate: 'broken',
      monthlyRecords: [1, 2],
      usdToTwd: -1,
      reportSchedule: 'daily',
      pledgeAlertLastSent: null,
    });
    expect(r.stockItems).toEqual([]);
    expect(r.cashflowTemplate).toEqual({ income: [], expense: [] });
    expect(r.monthlyRecords).toEqual({});
    expect(r.usdToTwd).toBe(32);
    expect(r.reportSchedule).toBe('none');
    expect(r.pledgeAlertLastSent).toEqual({ warning: '', danger: '' });
  });

  it('月紀錄只保留格式正確的月份,金額錯誤的項目略過', () => {
    const r = parseFinancialState({
      monthlyRecords: {
        '2026-11': { income: [{ amount: 100 }, { amount: 'NaN' }], expense: [] },
        '2026-12': 'broken',
      },
    });
    expect(Object.keys(r.monthlyRecords)).toEqual(['2026-11']);
    expect(r.monthlyRecords['2026-11'].income).toHaveLength(1);
  });

  it('股利紀錄逐筆驗證,壞資料略過;除息提醒設定有預設值', () => {
    const ok = { id: 'a', symbol: '0050.TW', date: '2026-01-22', dividendPerShare: 1, shares: 1000, currency: 'TWD', source: 'auto' };
    const r = parseFinancialState({
      dividendRecords: [ok, { symbol: 'X', date: '2026-01-01', dividendPerShare: 'bad' }],
      dividendReminder: true,
      dividendReminderSent: 'oops',
    });
    expect(r.dividendRecords).toEqual([ok]);
    expect(r.dividendReminder).toBe(true);
    expect(r.dividendReminderSent).toEqual([]);
  });
});
