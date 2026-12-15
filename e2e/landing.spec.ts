import { test, expect, hasHorizontalOverflow } from './fixtures';

// 第一次來的訪客:沒有造訪紀錄、沒有登入
test.use({ storageState: { cookies: [], origins: [] } });

test.describe('首頁介紹頁', () => {
  test('伺服器 HTML 就有介紹內容(不需等 JS),網址仍是「/」', async ({ request, page }) => {
    const html = await (await request.get('/')).text();
    expect(html).toContain('正往哪個方向走');
    expect(html).toContain('兩種用法，資料放在不同地方');
    expect(html).toContain('一定要登入嗎？資料存在哪裡？');
    expect(html).toContain('rel="canonical"');
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);
    expect(ld).toMatchObject({ '@type': 'WebApplication', applicationCategory: 'FinanceApplication', inLanguage: 'zh-TW' });

    await page.goto('/');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('看清你的錢');
  });

  test('手機 360px 不出現橫向捲軸', async ({ page, isMobile }) => {
    test.skip(!isMobile, '只檢查手機版面');
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test('按「免費開始使用」進 app,之後再進「/」直接是 app', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: '免費開始使用' }).first().click();
    await expect(page.getByRole('heading', { name: /歡迎使用資產羅盤/ })).toBeVisible();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /歡迎使用資產羅盤/ })).toBeVisible();
    await expect(page.getByText('正往哪個方向走')).toHaveCount(0);
  });

  test('瀏覽器裡已有資料的訪客(舊使用者)自動進 app', async ({ seeded: page }) => {
    await page.goto('/');
    await expect(page.locator('main h1').first()).not.toContainText('看清你的錢');
    await expect(page.getByText('正往哪個方向走')).toHaveCount(0);
    expect((await page.context().cookies()).some(c => c.name === 'compass_visited')).toBe(true);
  });

  test('搜尋引擎:介紹頁與法律頁可收錄,app 內頁 noindex', async ({ request }) => {
    const robotsOf = async (path: string) =>
      (await (await request.get(path)).text()).match(/<meta name="robots" content="([^"]+)"/)?.[1] ?? null;
    expect(await robotsOf('/')).toBeNull();
    for (const path of ['/privacy', '/terms']) expect(await robotsOf(path), path).toBe('index, follow');
    for (const path of ['/cashflow', '/stocks', '/settings']) expect(await robotsOf(path), path).toBe('noindex, follow');
  });

  test('其他頁面不受影響:直接開 /cashflow 仍是 app', async ({ page }) => {
    await page.goto('/cashflow');
    await expect(page.getByText('正往哪個方向走')).toHaveCount(0);
  });
});
