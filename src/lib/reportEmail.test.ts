import { describe, expect, it } from 'vitest';
import { generateAssetReportHtml, type ReportPayload } from './reportEmail';
import { buildBillReminderHtml, buildPriceAlertHtml, billReminderSubject } from './alertEmails';

const XSS = '<img src=x onerror=alert(1)>';

function payload(over: Partial<ReportPayload> = {}): ReportPayload {
  return {
    totalAssets: 1_000_000, totalLiabilities: 200_000, netWorth: 800_000,
    totalMonthlyIncome: 60_000, totalMonthlyExpense: 40_000, monthlyNetCashFlow: 20_000,
    combinedAssets: [{ title: '流動資金', items: [{ name: '活存', amount: 1_000_000 }] }],
    combinedLiabilities: [{ name: '信用卡', amount: 200_000 }],
    loans: [], pledgeItems: [], stockItems: [],
    usdToTwd: 32, generatedAt: '2026-12-13T00:00:00Z',
    ...over,
  };
}

/** 取出某個標籤後面那一格的文字顏色 */
function colorAfter(html: string, label: string): string | undefined {
  return html.match(new RegExp(`${label}</td><td[^>]*color:(#[0-9a-f]{6})`))?.[1];
}

describe('資產報表信', () => {
  it('現金流顏色與 app 一致:收入紅、支出綠,結餘正數藍、負數紅', () => {
    const html = generateAssetReportHtml(payload());
    expect(colorAfter(html, '每月收入')).toBe('#dc2626');
    expect(colorAfter(html, '每月支出')).toBe('#059669');
    expect(colorAfter(html, '本月結餘')).toBe('#1d4ed8');
    const deficit = generateAssetReportHtml(payload({ monthlyNetCashFlow: -5_000 }));
    expect(colorAfter(deficit, '本月結餘')).toBe('#dc2626');
  });

  it('使用者自訂的名稱一律跳脫,不會變成信件裡的 HTML', () => {
    const html = generateAssetReportHtml(payload({
      combinedAssets: [{ title: XSS, items: [{ name: XSS, amount: 1 }] }],
      combinedLiabilities: [{ name: XSS, description: XSS, amount: 1 }],
      loans: [{ name: XSS, bank: XSS, principal: 1, interestRate: 1, monthlyPayment: 1, remainingPeriods: 1 }],
      stockItems: [{
        symbol: '2330.TW', shortName: XSS, platform: XSS, shares: 1000, avgCost: 500, currentPrice: 600,
        currency: 'TWD', changePercent: 1, marketValueTWD: 600_000, costBasis: 500_000,
        unrealizedPnL: 100_000, unrealizedPnLPct: 20,
      }],
    }));
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
});

describe('提醒信', () => {
  it('繳費提醒:帳單名稱與備註跳脫,主旨寫出第一筆與筆數', () => {
    const items = [
      { kind: 'card' as const, name: XSS, dueDate: '2026-12-20', daysLeft: 7, amount: 5000, note: XSS },
      { kind: 'premium' as const, name: '壽險', dueDate: '2026-12-25', daysLeft: 12, amount: 3000 },
    ];
    const html = buildBillReminderHtml(items);
    expect(html).not.toContain('<img');
    expect(html).toContain('NT$ 8,000');
    expect(billReminderSubject(items)).toBe(`[繳費提醒] ${XSS} 等 2 筆帳單即將到期`);
  });

  it('到價提醒:股票名稱跳脫;達到目標價用紅色、跌破停損用綠色(台股漲紅跌綠)', () => {
    const html = buildPriceAlertHtml([
      { symbol: '2330.TW', name: XSS, hit: 'above', target: 600, price: 610, currency: 'TWD' },
      { symbol: 'AAPL', hit: 'below', target: 150, price: 140, currency: 'USD' },
    ]);
    expect(html).not.toContain('<img');
    expect(html).toMatch(/color:#dc2626;">達到目標價/);
    expect(html).toMatch(/color:#059669;">跌破停損價/);
    expect(html).toContain('$140');
  });
});
