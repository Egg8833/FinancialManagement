import { test, expect, hasHorizontalOverflow } from './fixtures';

test.describe('股票頁', () => {
  test('總市值依報價換算,隱藏金額後畫面上不再出現金額', async ({ seeded: page }) => {
    await page.goto('/stocks');
    const total = page.getByText('960,000', { exact: true }).first();
    await expect(total).toBeVisible();

    await page.getByRole('button', { name: '隱藏金額' }).first().click();
    await expect(page.getByText('960,000')).toHaveCount(0);
    // 個別持股市值、成本也要遮住
    await expect(page.getByText('800,000')).toHaveCount(0);
    await expect(page.getByText('****').first()).toBeVisible();
  });

  test('股利分頁:同代號合併、顯示 0050 下次配息(半年配取去年同期)', async ({ seeded: page }) => {
    // 首頁「即將配息」以 #dividends 直接開啟股利分頁
    await page.goto('/stocks#dividends');

    const card = page.getByText('接下來的配息').locator('xpath=ancestor::div[contains(@class,"rounded-xl")][1]');
    await expect(card).toBeVisible();
    // 0050 兩個證券戶合計 4,000 股 × 去年 1 月每股 1 元
    await expect(card.getByText('元大台灣50')).toBeVisible();
    await expect(card.getByText('NT$4,000')).toBeVisible();
  });

  test('手機寬度不出現橫向捲軸', async ({ seeded: page }, info) => {
    test.skip(info.project.name !== 'mobile', '只在手機尺寸檢查');
    await page.goto('/stocks');
    await expect(page.getByText('960,000').first()).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await page.getByRole('button', { name: '績效與配置' }).click();
    await expect(page.getByText('含息總報酬率')).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await page.getByRole('button', { name: '股利', exact: true }).click();
    await expect(page.getByText('接下來的配息')).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });
});
