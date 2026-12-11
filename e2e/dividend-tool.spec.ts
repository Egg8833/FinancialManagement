import { test as base, expect } from '@playwright/test';
import { mockMarketApis } from './fixtures';

const test = base.extend({
  page: async ({ page }, provide) => {
    await mockMarketApis(page);
    await provide(page);
  },
});

test('不執行 JS 也讀得到標題、說明與試算結果', async ({ request }) => {
  const html = await (await request.get('/tools/dividend-tax')).text();
  expect(html).toContain('股利所得稅與健保補充保費試算</h1>');
  expect(html).toContain('二代健保補充保費怎麼算');
  expect(html).toContain('200,960'); // 預設範例的到手金額
  expect(html).toMatch(/<link rel="canonical" href="[^"]+\/tools\/dividend-tax"/);
  expect(html).toMatch(/<meta property="og:image" content="[^"]+dividend-tax[^"]+"/);
  expect(await (await request.get('/sitemap.xml')).text()).toContain('/tools/dividend-tax</loc>');
});

test('直接填股利:所得提高後建議改為分開計稅', async ({ page }) => {
  await page.goto('/tools/dividend-tax');
  await expect(page.getByTestId('better-option')).toHaveText('合併計稅');
  await page.getByLabel('全年薪資（萬元）').fill('800');
  await page.getByLabel('全年股利（萬元）').fill('100');
  await expect(page.getByTestId('better-option')).toHaveText('分開計稅');
  // 100 萬 − 28 萬 − 補充保費 21,100
  await expect(page.getByTestId('take-home')).toHaveText('698,900 元');
});

test('用持股估算:依最近一年配息算出全年股利', async ({ page }) => {
  // 固定在 2026-12-11,最近一年的 0050 配息為 1 + 0.6 元
  await page.clock.setFixedTime(new Date('2026-12-11T04:00:00Z'));
  await page.route('**/api/dividends?**', route => {
    const symbol = new URL(route.request().url()).searchParams.get('symbol');
    return route.fulfill({ json: symbol === '0050.TW' ? [{ date: '2025-07-21', dividendPerShare: 9 }, { date: '2026-01-22', dividendPerShare: 1 }, { date: '2026-07-21', dividendPerShare: 0.6 }] : [] });
  });
  await page.goto('/tools/dividend-tax');
  await page.getByLabel('用持股估算').check();
  await page.getByLabel('股票代號').fill('0050');
  await page.getByLabel('張數').fill('30');
  await expect(page.getByText('最近一年配息 2 次，每股共 1.6 元')).toBeVisible();
  const result = page.getByLabel('試算結果');
  await expect(result).toContainText('48,000 元');
  await expect(result).toContainText('1 次達 2 萬元'); // 30,000 達門檻、18,000 未達
});
