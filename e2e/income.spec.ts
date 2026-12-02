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

  test('年度回顧顯示股利 vs 借款利息', async ({ seeded: page }) => {
    await page.goto('/review');
    const sec = page.locator('section').filter({ hasText: '股利 vs 借款利息' });
    await expect(sec).toBeVisible();
    await expect(sec.getByText('股利扣除利息')).toBeVisible();
    await expect(sec.getByText('NT$ 4,000')).toBeVisible();
  });
});
