import { test, expect } from '@playwright/test';
import { generateAssetReportHtml } from '../src/lib/reportEmail';
import { buildBillReminderHtml, buildPledgeAlertHtml } from '../src/lib/alertEmails';

/** 信件在手機寬度下的排版:表格比外框寬時,右側數字會被切掉(外框 overflow:hidden,不會出現捲軸) */
const MAILS: Record<string, string> = {
  資產報表: generateAssetReportHtml({
    totalAssets: 123_456_789, totalLiabilities: 23_800_000, netWorth: 99_656_789,
    totalMonthlyIncome: 198_000, totalMonthlyExpense: 166_000, monthlyNetCashFlow: 32_000,
    combinedAssets: [{ title: '流動資金', items: [{ name: '活存', amount: 12_345_678 }] }],
    combinedLiabilities: [{ name: '房貸', amount: 23_800_000 }],
    loans: [{ name: '房貸', bank: '台灣銀行', principal: 23_800_000, interestRate: 2.1, monthlyPayment: 118_000, remainingPeriods: 240 }],
    pledgeItems: [], usdToTwd: 32, generatedAt: '2026-12-11T01:00:00Z',
    stockItems: [{
      symbol: '2330.TW', shortName: '台積電', platform: '元大證券', shares: 12_500, avgCost: 1, currentPrice: 2_010, currency: 'TWD',
      changePercent: -4.74, marketValueTWD: 25_125_000, costBasis: 1, unrealizedPnL: 12_515_000, unrealizedPnLPct: 101,
    }],
    pledgeRatioData: [{
      platform: '元大證金', ratio: 155.1, totalBorrowValue: 12_100_000, totalCollateralValueTWD: 18_257_000, buffer: 2_527_000, shortage: 0, isRed: false, isYellow: true,
    }],
  }),
  質押警示: buildPledgeAlertHtml({
    isDanger: false, platformName: '元大證金', ratio: 155.1,
    pledgeData: [{
      platform: '元大證金', ratio: 155.1, borrowValue: 1, collateralValue: 1,
      callPrices: { dropPct: 16.2, holdings: [{ symbol: '00937B.TWO', name: '群益ESG投等債20+', price: 14.82, callPrice: 12.42 }] },
    }],
  }),
  繳費提醒: buildBillReminderHtml([
    { kind: 'card', name: '國泰 CUBE', dueDate: '2026-12-12', daysLeft: 1, amount: 123_456, note: '自動扣繳，請確認帳戶餘額' },
  ]),
};

for (const [name, html] of Object.entries(MAILS)) {
  test(`${name}信在手機寬度下內容不會被切掉`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.setContent(html);
    const cut = await page.evaluate(() => [...document.querySelectorAll('td, th, p')]
      .filter(el => el.getBoundingClientRect().right > document.body.firstElementChild!.getBoundingClientRect().right - 20)
      .map(el => el.textContent?.trim().slice(0, 30)));
    expect(cut).toEqual([]);
  });
}
