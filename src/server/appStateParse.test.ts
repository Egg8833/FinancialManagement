import { describe, it, expect } from 'vitest';
import { parseFinancialState } from './appStateParse';

describe('parseFinancialState', () => {
  it('每月收支合併依年份拆分的鍵', () => {
    const item = { id: 'e1', amount: 100 };
    const r = parseFinancialState({
      'monthlyRecords:2025': { '2025-12': { income: [], expense: [item] } },
      'monthlyRecords:2026': { '2026-01': { income: [item], expense: [] } },
    });
    expect(Object.keys(r.monthlyRecords).sort()).toEqual(['2025-12', '2026-01']);
    expect(r.monthlyRecords['2026-01'].income).toEqual([item]);
  });

  it('質押借款略過舊版生息資產(stakingType: earn)', () => {
    const base = { name: 'x', protocol: '元大', amount: 1, value: 1, apy: 2 };
    const r = parseFinancialState({
      stakingItems: [{ ...base, id: 'a', stakingType: 'borrow' }, { ...base, id: 'b', stakingType: 'earn' }, { ...base, id: 'c' }],
    });
    expect(r.pledgeItems.map(i => i.id)).toEqual(['a', 'c']);
  });

  it('空狀態回傳預設值', () => {
    expect(parseFinancialState({})).toEqual({
      stockItems: [],
      pledgeItems: [],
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
      fxRates: {},
      billReminder: false,
      billReminderSent: [],
      categoryBudgets: {},
      creditCards: [],
      insurancePolicies: [],
    });
  });

  it('categoryBudgets:保留合法金額,整份格式錯誤時回空物件', () => {
    expect(parseFinancialState({ categoryBudgets: { 餐飲: 5000, 交通: 0 } }).categoryBudgets).toEqual({ 餐飲: 5000, 交通: 0 });
    expect(parseFinancialState({ categoryBudgets: 'bad' }).categoryBudgets).toEqual({});
  });

  it('信用卡與保單:略過缺欄位或日期不合法的單筆', () => {
    const card = { id: 'c1', name: '卡', bank: '國泰', statementDay: 5, dueDay: 20, billAmount: 1000 };
    const policy = { id: 'p1', name: '醫療', insurer: 'A', premium: 3000, startDate: '2020-01-01', frequency: 'annual', payYears: 20, type: 'medical', coverage: 0 };
    const r = parseFinancialState({
      creditCards: [card, { ...card, id: 'c2', dueDay: 40 }],
      insurancePolicies: [policy, { ...policy, id: 'p2', frequency: 'weekly' }],
      fxRates: { JPY: 0.21 },
    });
    expect(r.creditCards.map(c => c.id)).toEqual(['c1']);
    expect(r.insurancePolicies.map(p => p.id)).toEqual(['p1']);
    expect(r.fxRates).toEqual({ JPY: 0.21 });
  });

  it('保留合法資料與未驗證的額外欄位', () => {
    const stock = { id: 's1', symbol: '2330.TW', shares: 1000, avgCost: 500, collateralShares: 1000, notes: 'x' };
    const r = parseFinancialState({ stockItems: [stock], fxRates: { USD: 31.5 }, reportSchedule: 'weekly' });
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
      fxRates: { USD: -1 },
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
      'monthlyRecords:2026': {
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

  it('舊版 usdToTwd:匯率表沒有美元時沿用舊值,有美元時以匯率表為準', () => {
    const legacy = parseFinancialState({ usdToTwd: 30.5, fxRates: { JPY: 0.2 } });
    expect(legacy.usdToTwd).toBe(30.5);
    expect(legacy.fxRates).toEqual({ JPY: 0.2, USD: 30.5 });
    expect(parseFinancialState({ usdToTwd: 30.5, fxRates: { USD: 31 } }).usdToTwd).toBe(31);
  });
});
