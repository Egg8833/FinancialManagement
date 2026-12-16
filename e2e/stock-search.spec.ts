import { test, expect } from './fixtures';

test.describe('新增持股', () => {
  test('台股可打中文名稱從清單選;不記得成本可用今天股價估', async ({ seeded: page }) => {
    // fixtures 的 twse-name 攔截之後註冊,這裡的優先
    await page.route('**/api/twse-name?q=**', route =>
      route.fulfill({ json: { results: [{ code: '0050', name: '元大台灣50' }, { code: '006208', name: '富邦台50' }] } }));
    await page.goto('/stocks');
    await page.getByRole('button', { name: /新增股票/ }).first().click();
    const symbolInput = page.getByPlaceholder('代號或名稱，例：2330、台積電');
    await symbolInput.fill('台灣50');
    await expect(page.getByText('請從下方清單選一檔')).toHaveCount(0);
    await page.getByRole('option', { name: /元大台灣50/ }).click();
    await expect(symbolInput).toHaveValue('0050');
    await expect(page.getByRole('listbox', { name: '符合的股票' })).toHaveCount(0);

    await page.getByLabel(/數量/).first().fill('1'); // 台股預設單位「張」= 1000 股
    await page.getByRole('button', { name: '不記得？用今天股價估' }).click();
    // 固定報價 0050 = 200 → 1000 股 = 200,000
    await expect(page.getByPlaceholder('例：600000')).toHaveValue('200000');
    await expect(page.getByText(/已用今天股價 200 估算/)).toBeVisible();
  });
});
