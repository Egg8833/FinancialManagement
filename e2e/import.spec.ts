import { test, expect } from './fixtures';

test.describe('CSV / Excel 匯入', () => {
  test('匯入股票:預覽標出錯誤列,只匯入有效資料', async ({ seeded: page }) => {
    await page.goto('/stocks');
    await expect(page.getByText('960,000', { exact: true }).first()).toBeVisible();

    await page.getByRole('button', { name: '資料', exact: true }).click();
    await page.getByRole('menuitem', { name: /匯入 CSV/ }).or(page.getByText('匯入 CSV / Excel')).first().click();

    await page.getByRole('button', { name: /股票庫存/ }).click();
    await expect(page.getByText('步驟 2 / 3')).toBeVisible();

    const csv = '代號,股數,平均成本\nMSFT,10,4000\n,abc,\n';
    await page.locator('input[type="file"][accept=".csv,.xlsx"]').setInputFiles({
      name: 'stocks.csv', mimeType: 'text/csv', buffer: Buffer.from('﻿' + csv, 'utf-8'),
    });

    await expect(page.getByText('步驟 3 / 3')).toBeVisible();
    await expect(page.getByText(/1 筆有誤/)).toBeVisible();
    // 平均成本是每股價格:10 股 × 4,000 = 總成本 40,000
    await expect(page.getByRole('cell', { name: '40,000', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '確認匯入 1 筆有效資料' }).click();

    await expect(page.getByText('已匯入 1 筆股票')).toBeVisible();
    await expect(page.getByText('MSFT').first()).toBeVisible();
  });
});
