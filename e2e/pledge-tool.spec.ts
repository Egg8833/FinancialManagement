import { test as base, expect } from '@playwright/test';
import { mockMarketApis } from './fixtures';

/** 第一次來的訪客:沒有任何本機資料,主站會顯示範例資料與新手視窗 */
const test = base.extend({
  page: async ({ page }, provide) => {
    await mockMarketApis(page);
    await provide(page);
  },
});

test('不執行 JS 也讀得到標題、說明與試算結果', async ({ request }) => {
  const html = await (await request.get('/tools/pledge')).text();
  expect(html).toContain('股票質押維持率試算</h1>');
  expect(html).toContain('維持率 = 擔保品市值 ÷ 借款金額');
  expect(html).toContain('166.7');
  expect(html).toContain('application/ld+json');
  expect(html).toMatch(/<link rel="canonical" href="[^"]+\/tools\/pledge"/);
  expect(html).toMatch(/<meta property="og:image" content="[^"]+"/);
});

test('sitemap 與 robots 指到公開頁', async ({ request }) => {
  expect(await (await request.get('/sitemap.xml')).text()).toContain('/tools/pledge</loc>');
  expect(await (await request.get('/robots.txt')).text()).toContain('/sitemap.xml');
});

test('輸入代號帶入股價,算出維持率與追繳股價', async ({ page }) => {
  await page.goto('/tools/pledge');
  await expect(page.getByText('歡迎使用資產羅盤')).toHaveCount(0);
  await page.getByLabel('股票代號').fill('0050');
  // 測試報價 0050 = 200 元:10 張 = 200 萬
  await expect(page.getByLabel('股價（元）')).toHaveValue('200');
  await page.getByLabel('借款金額（萬元）').fill('100');
  await expect(page.getByTestId('pledge-ratio')).toHaveText('200.0%');
  // 追繳線市值 130 萬 → 股價 130
  await expect(page.getByLabel('試算結果')).toContainText('130 元時會碰到追繳線');
});

test('存進資產羅盤:確認後清除範例資料,負債頁算得出同樣的維持率', async ({ page }) => {
  await page.goto('/tools/pledge');
  await page.getByRole('button', { name: /存進資產羅盤/ }).click();
  await expect(page.getByRole('alert').filter({ hasText: '股票代號' })).toBeVisible();

  await page.getByLabel('股票代號').fill('0050');
  await expect(page.getByLabel('股價（元）')).toHaveValue('200');
  await page.getByLabel('借款金額（萬元）').fill('100');
  await page.getByRole('button', { name: /存進資產羅盤/ }).click();

  const dialog = page.getByRole('dialog', { name: '存入剛才的質押試算？' });
  await expect(dialog).toBeVisible();
  await expect(page.getByText('歡迎使用資產羅盤')).toHaveCount(0);
  await dialog.getByLabel('券商（選填）').fill('元大');
  await dialog.getByRole('button', { name: '存入', exact: true }).click();

  await expect(page.getByText('200.0%').first()).toBeVisible();
  const saved = await page.evaluate(() => ({
    stocks: JSON.parse(localStorage.getItem('app-stocks-v1')!),
    pledges: JSON.parse(localStorage.getItem('app-staking-v5')!),
    loans: JSON.parse(localStorage.getItem('app-loans-v5')!),
  }));
  expect(saved.stocks).toMatchObject([{ symbol: '0050.TW', platform: '元大', shares: 10_000, collateralShares: 10_000, avgCost: 2_000_000 }]);
  expect(saved.pledges).toMatchObject([{ protocol: '元大', value: 1_000_000 }]);
  expect(saved.loans).toEqual([]);

  // 重新整理不會再問一次
  await page.reload();
  await expect(page.getByText('200.0%').first()).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test('選擇不存入時不寫入資料,回到一般的新手視窗', async ({ page }) => {
  await page.goto('/tools/pledge');
  await page.getByLabel('股票代號').fill('0050');
  await expect(page.getByLabel('股價（元）')).toHaveValue('200');
  await page.getByRole('button', { name: /存進資產羅盤/ }).click();
  await page.getByRole('button', { name: '不存入' }).click();
  await expect(page.getByText('歡迎使用資產羅盤')).toBeVisible();
});
