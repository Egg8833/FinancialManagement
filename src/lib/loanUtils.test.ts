import { describe, it, expect } from 'vitest';
import { generateSchedule, calcEndDate, isPaymentDue, recordPayment, originalLoanAmount } from './loanUtils';
import type { LoanItem } from '../types';

function makeLoan(overrides: Partial<LoanItem>): LoanItem {
  return {
    id: 'l1', name: '測試貸款', bank: '測試銀行',
    principal: 12000, initialPrincipal: 12000,
    interestRate: 0, monthlyPayment: 1000, paymentDay: 1,
    remainingPeriods: 12, loanType: 'installment', originalPeriods: 12,
    ...overrides,
  };
}

describe('generateSchedule', () => {
  it('零利率、全新貸款：本金平均攤還，最後一期餘額歸零', () => {
    const rows = generateSchedule(makeLoan({}));
    expect(rows).toHaveLength(12);
    expect(rows[0]).toMatchObject({ period: 1, principal: 1000, interest: 0, beginningBalance: 12000, endingBalance: 11000, isPaid: false });
    const last = rows[rows.length - 1];
    expect(last.endingBalance).toBe(0);
    expect(last.principal).toBe(1000); // 最後一期強制把本金全部繳清
  });

  it('已付期數的重建餘額於銜接點被實際 principal 覆寫（避免重建誤差累積）', () => {
    // originalPeriods=4, remainingPeriods=2 → paidCount=2；刻意讓實際 principal(21000)
    // 與「純重建」算出的餘額(20000)不同，驗證 i===paidCount-1 時會被覆寫成實際值
    const loan = makeLoan({
      principal: 21000, initialPrincipal: 40000,
      monthlyPayment: 10000, originalPeriods: 4, remainingPeriods: 2,
    });
    const rows = generateSchedule(loan);
    expect(rows).toHaveLength(4);
    // 銜接點（第 2 期，i===paidCount-1）的 endingBalance 應等於覆寫後的實際 principal
    expect(rows[1].endingBalance).toBe(21000);
    expect(rows[1].isPaid).toBe(true);
    // 未繳期數的起始餘額從覆寫後的值接續計算
    expect(rows[2].beginningBalance).toBe(21000);
    expect(rows[2].isPaid).toBe(false);
    // 最後一期仍正確歸零
    expect(rows[3].endingBalance).toBe(0);
  });

  it('已全數繳清（remainingPeriods=0）：所有期數皆標記為已繳', () => {
    const loan = makeLoan({ remainingPeriods: 0, originalPeriods: 3, monthlyPayment: 4000, principal: 0, initialPrincipal: 12000 });
    const rows = generateSchedule(loan);
    expect(rows.every(r => r.isPaid)).toBe(true);
  });

  it('有利息時，月付款含本金與利息兩部分，總和等於 monthlyPayment', () => {
    const loan = makeLoan({ interestRate: 12, monthlyPayment: 1054, originalPeriods: 12, remainingPeriods: 12, principal: 12000, initialPrincipal: 12000 });
    const rows = generateSchedule(loan);
    // 非最後一期：本金+利息應等於月付款（最後一期本金會被強制設為剩餘餘額，不受此限）
    for (const row of rows.slice(0, -1)) {
      expect(row.principal + row.interest).toBe(row.payment);
    }
  });
});

describe('calcEndDate', () => {
  it('remainingPeriods <= 0 時回傳「已到期」', () => {
    expect(calcEndDate('2026-01-01', 0)).toBe('已到期');
    expect(calcEndDate(undefined, -1)).toBe('已到期');
  });

  it('依 remainingPeriods 從 nextPaymentDate 往後推算到期日', () => {
    // remainingPeriods=1 代表下一期就是最後一期，到期日即 nextPaymentDate 本身
    expect(calcEndDate('2026-06-15', 1)).toBe('2026/6/15');
    expect(calcEndDate('2026-06-15', 3)).toBe('2026/8/15');
  });
});

describe('isPaymentDue', () => {
  it('未設定 nextPaymentDate 時回傳 false', () => {
    expect(isPaymentDue(undefined)).toBe(false);
  });

  it('到期日已過或為今天時回傳 true', () => {
    expect(isPaymentDue('2000-01-01')).toBe(true);
  });

  it('到期日在未來時回傳 false', () => {
    expect(isPaymentDue('2999-01-01')).toBe(false);
  });
});

describe('monthlyPrincipalRepayment', () => {
  it('月付扣掉當月利息就是還本金;已結清或本金為 0 的不計', async () => {
    const { monthlyPrincipalRepayment } = await import('./loanUtils');
    // 本金 1,200,000、年利率 2% → 月息 2,000;月付 10,000 → 還本 8,000
    expect(monthlyPrincipalRepayment([
      { principal: 1_200_000, interestRate: 2, monthlyPayment: 10_000 },
      { principal: 500_000, interestRate: 2, monthlyPayment: 10_000, closedDate: '2026-01-01' },
      { principal: 0, interestRate: 2, monthlyPayment: 10_000 },
    ])).toBe(8_000);
  });
});

describe('totalMonthlyLoanPayments', () => {
  it('不計已結清或剩餘本金為 0 的貸款', async () => {
    const { totalMonthlyLoanPayments } = await import('./loanUtils');
    expect(totalMonthlyLoanPayments([
      { principal: 100, monthlyPayment: 10 },
      { principal: 0, monthlyPayment: 20 },
      { principal: 100, monthlyPayment: 30, closedDate: '2026-01-01' },
    ])).toBe(10);
  });
});

describe('月底繳款日', () => {
  it('1/31 加一個月是 2 月底,不會跳到 3 月', () => {
    expect(calcEndDate('2027-01-31', 2)).toBe('2027/2/28');
    const rows = generateSchedule(makeLoan({ originalPeriods: 3, remainingPeriods: 3, nextPaymentDate: '2027-01-31' }));
    expect(rows.map(r => r.date)).toEqual(['2027/01/31', '2027/02/28', '2027/03/31']);
  });
});

describe('isPaymentDue 以當地日期比較', () => {
  it('到期日當天就算到期,前一天不算', () => {
    expect(isPaymentDue('2026-12-11', '2026-12-11')).toBe(true);
    expect(isPaymentDue('2026-12-12', '2026-12-11')).toBe(false);
  });
});

describe('記錄還款', () => {
  const loan = makeLoan({
    principal: 1_000_000, interestRate: 2.4, monthlyPayment: 20_000,
    originalPeriods: 60, remainingPeriods: 40, paymentDay: 31, nextPaymentDate: '2027-01-31',
  });

  it('記錄一期:扣本金、期數減一、下次繳款日往後一個月', () => {
    // 利息 2,000 → 還本 18,000
    expect(recordPayment(loan)).toMatchObject({ principal: 982_000, remainingPeriods: 39, nextPaymentDate: '2027-02-28' });
  });

  it('連續記錄後仍回到原本的繳款日(31 號),不會固定成 28 號', () => {
    expect(recordPayment(recordPayment(loan)).nextPaymentDate).toBe('2027-03-31');
  });

  it('繳款日與下次繳款日對不上時,以下次繳款日為準', () => {
    expect(recordPayment({ ...loan, paymentDay: 5, nextPaymentDate: '2027-01-12' }).nextPaymentDate).toBe('2027-02-12');
  });
});

describe('originalLoanAmount 初始貸款金額', () => {
  it('有填就用填的,不算估計', () => {
    expect(originalLoanAmount(makeLoan({ principal: 6000, remainingPeriods: 6 }))).toEqual({ amount: 12000, estimated: false });
  });

  it('沒填時用月付、利率與已還期數反推,而不是拿目前餘額充當', () => {
    expect(originalLoanAmount(makeLoan({ principal: 6000, remainingPeriods: 6, initialPrincipal: undefined })))
      .toEqual({ amount: 12000, estimated: true });

    // 100 萬、2%、240 期,月付 5,059;繳 60 期後的餘額反推回去應接近 100 萬
    let loan = makeLoan({ principal: 1_000_000, interestRate: 2, monthlyPayment: 5059, originalPeriods: 240, remainingPeriods: 240, initialPrincipal: undefined });
    for (let i = 0; i < 60; i++) loan = recordPayment(loan);
    const { amount, estimated } = originalLoanAmount(loan);
    expect(estimated).toBe(true);
    expect(Math.abs(amount - 1_000_000)).toBeLessThan(100);
  });

  it('一期都還沒繳時,初始金額就是目前餘額', () => {
    expect(originalLoanAmount(makeLoan({ initialPrincipal: undefined }))).toEqual({ amount: 12000, estimated: false });
  });

  it('月付連利息都不夠時無法反推,退回目前餘額', () => {
    expect(originalLoanAmount(makeLoan({ principal: 1_000_000, interestRate: 12, monthlyPayment: 100, remainingPeriods: 6, initialPrincipal: undefined })))
      .toEqual({ amount: 1_000_000, estimated: true });
  });

  it('還款表沒填初始金額時,已繳各期的餘額逐期遞減並接上目前餘額', () => {
    const rows = generateSchedule(makeLoan({ principal: 6000, remainingPeriods: 6, initialPrincipal: undefined }));
    expect(rows[0].beginningBalance).toBe(12000);
    expect(rows[5].endingBalance).toBe(6000);
    expect(rows).toHaveLength(12);
  });
});
