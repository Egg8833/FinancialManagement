import { test, expect } from './fixtures';

test.describe('負債頁:年度借款成本', () => {
  test.beforeEach(async ({ seeded: page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e-debt-seeded')) return;
      sessionStorage.setItem('e2e-debt-seeded', '1');
      // 去年初就借、沒有償還日 → 今年整年:100 萬 × 2.5% = 25,000
      localStorage.setItem('app-staking-v5', JSON.stringify([{
        id: 'e2e-pledge', name: '0050 質押', protocol: '元大', amount: 1_000_000, value: 1_000_000,
        apy: 2.5, stakingType: 'borrow', borrowDate: `${new Date().getFullYear() - 1}-01-01`,
      }]));
      localStorage.setItem('app-loans-v5', '[]');
    });
  });

  test('顯示今年質押利息,切換年份與隱藏金額', async ({ seeded: page }) => {
    await page.goto('/debt');
    const card = page.getByText('年度借款成本').locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(card).toBeVisible();
    // 質押利息與利息合計都是 25,000
    await expect(card.getByText('25,000', { exact: true })).toHaveCount(2);

    await card.getByRole('button', { name: '各筆明細' }).click();
    await expect(card.getByText('0050 質押')).toBeVisible();

    // 前年還沒借款
    await card.getByRole('button', { name: '上一年' }).click();
    await card.getByRole('button', { name: '上一年' }).click();
    await expect(card.getByText(/沒有質押借款或信貸還款/)).toBeVisible();
    await card.getByRole('button', { name: '下一年' }).click();
    await card.getByRole('button', { name: '下一年' }).click();

    await page.getByRole('button', { name: '隱藏金額' }).first().click();
    await expect(card.getByText('25,000')).toHaveCount(0);
  });
});
