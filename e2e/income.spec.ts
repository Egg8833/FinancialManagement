import { test, expect } from './fixtures';

test.describe('股利自動計入收支、年度回顧', () => {
  test.beforeEach(async ({ seeded: page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e-income-seeded')) return;
      sessionStorage.setItem('e2e-income-seeded', '1');
      const now = new Date();
      const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      localStorage.setItem('app-dividends-v1', JSON.stringify([{
        id: 'e2e-div', symbol: '0050.TW', date: `${ym}-01`, dividendPerShare: 1, shares: 4000,
        currency: 'TWD', source: 'auto', type: 'cash',
      }]));
      localStorage.setItem('app-staking-v5', JSON.stringify([{
        id: 'e2e-pledge', name: '0050 質押', protocol: '元大', amount: 1_000_000, value: 1_000_000,
        apy: 2.5, stakingType: 'borrow', borrowDate: `${now.getFullYear() - 1}-01-01`,
      }]));
    });
  });

  test('收支頁本月出現自動股利收入,不可刪除', async ({ seeded: page }) => {
    await page.goto('/cashflow');
    const row = page.getByText('0050 股利').locator('xpath=ancestor::div[contains(@class,"px-4")][1]');
    await expect(row).toBeVisible();
    await expect(row.getByText('自動')).toBeVisible();
    await expect(row.getByText('4,000')).toBeVisible();
    await expect(row.getByRole('button', { name: '刪除' })).toHaveCount(0);
  });

  test('股利分頁算出扣掉稅與補充保費後的實際到手金額', async ({ seeded: page }) => {
    await page.addInitScript(() => {
      const y = new Date().getFullYear();
      localStorage.setItem('app-dividends-v1', JSON.stringify([{
        id: 'e2e-manual', symbol: '0056.TW', date: `${y}-01-15`, dividendPerShare: 10, shares: 10_000,
        currency: 'TWD', source: 'manual', type: 'cash',
      }]));
      localStorage.setItem('compass-tax-helper-v1', JSON.stringify({
        married: false, dependents: '0', salary: '1500000', spouseSalary: '', otherItemized: '', mortgageIds: [], interestOverride: { [y]: '0' },
      }));
    });
    await page.goto('/stocks');
    await page.getByRole('button', { name: '股利', exact: true }).first().click();
    const toggle = page.getByRole('button', { name: /股利所得稅與實際到手/ });
    await toggle.click();
    await page.getByLabel('所得年度').selectOption({ index: 1 });
    await expect(page.getByText('股利單獨以 28% 計稅')).toBeVisible();
    const net = page.getByLabel('股利實際到手');
    await expect(net).toContainText('健保補充保費');
    await expect(net).toContainText('實際到手');

    const amounts = (await net.innerText()).match(/[+−]? ?NT\$[\d,]+/g)!.map(t => ({
      sign: t.startsWith('−') ? -1 : 1, value: Number(t.replace(/[^\d]/g, '')),
    }));
    const [cash, tax, nhi, takeHome] = amounts;
    expect(cash.value).toBeGreaterThanOrEqual(100_000);
    expect(takeHome.value).toBe(cash.value + tax.sign * tax.value + nhi.sign * nhi.value);

    await page.getByRole('button', { name: '隱藏金額' }).first().click();
    await expect(net).not.toContainText(/\d,\d{3}/);
  });

  test('年度回顧顯示股利 vs 借款利息', async ({ seeded: page }) => {
    await page.goto('/review');
    const sec = page.locator('section').filter({ hasText: '股利 vs 借款利息' });
    await expect(sec).toBeVisible();
    await expect(sec.getByText('股利扣除利息')).toBeVisible();
    await expect(sec.getByText('NT$4,000')).toBeVisible();
  });
});
