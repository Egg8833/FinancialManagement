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

  test('部分還款後開啟編輯,表單顯示還款後的金額(儲存不會把還款蓋回去)', async ({ seeded: page }) => {
    await page.goto('/debt');
    await page.getByRole('button', { name: '還款' }).first().click();
    await page.getByPlaceholder(/最多/).fill('400000');
    await page.getByRole('button', { name: '部分還款' }).click();
    await expect(page.getByText(/已部分還款 1 筆/)).toBeVisible();

    await page.getByRole('button', { name: '管理' }).first().click();
    const valueInput = page.getByText('借款金額', { exact: true }).locator('xpath=following-sibling::input[1]');
    await expect(valueInput).toHaveValue('600000');
  });

  test('部分還款、全部還清後:移到已還清,年度利息仍保留,可復原', async ({ seeded: page }) => {
    await page.goto('/debt');
    const cost = page.getByText('年度借款成本').locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(cost.getByText('25,000', { exact: true })).toHaveCount(2);

    // 部分還款 40 萬
    await page.getByRole('button', { name: '還款' }).first().click();
    await page.getByPlaceholder(/最多/).fill('400000');
    await page.getByRole('button', { name: '部分還款' }).click();
    await expect(page.getByText(/已部分還款 1 筆/)).toBeVisible();

    // 全部還清 → 從進行中消失、出現在已還清
    await page.getByRole('button', { name: '還款' }).first().click();
    await page.getByRole('button', { name: '全部還清' }).click();
    await expect(page.getByRole('button', { name: '還款' })).toHaveCount(0);
    const closed = page.getByRole('button', { name: /已還清（1）/ });
    await expect(closed).toBeVisible();

    // 年度借款成本仍有今年(還清前)的利息
    await expect(cost.getByText(/沒有質押借款或信貸還款/)).toHaveCount(0);
    await cost.getByRole('button', { name: '各筆明細' }).click();
    await expect(cost.getByText(/還清/).first()).toBeVisible();

    // 復原
    await closed.click();
    await page.getByRole('button', { name: '復原' }).click();
    await expect(page.getByRole('button', { name: '還款' })).toHaveCount(1);
  });
});
