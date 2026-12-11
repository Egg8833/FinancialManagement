import { test, expect, hasHorizontalOverflow } from './fixtures';

const PAGES = ['/', '/cashflow', '/debt', '/insurance', '/fire', '/health', '/review', '/settings'];

test.describe('各頁面', () => {
  for (const path of PAGES) {
    test(`${path} 可正常開啟、沒有執行錯誤、手機不出現橫向捲軸`, async ({ seeded: page }, info) => {
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(path);
      await expect(page.locator('main, [role="main"], body').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      expect(errors, errors.join('\n')).toEqual([]);
      if (info.project.name === 'mobile') {
        expect(await hasHorizontalOverflow(page)).toBe(false);
      }
    });
  }

  test('移除的公開試算頁轉到咻好工具站,sitemap 不再列出', async ({ request }) => {
    for (const [from, to] of [['/tools/pledge', 'pledge-maintenance'], ['/tools/dividend-tax', 'income-tax']]) {
      const res = await request.get(from, { maxRedirects: 0 });
      expect(res.status()).toBe(307);
      expect(res.headers().location).toBe(`https://shohao.com/zh-tw/tools/${to}/`);
    }
    expect(await (await request.get('/sitemap.xml')).text()).not.toContain('/tools/');
    expect(await (await request.get('/robots.txt')).text()).toContain('/sitemap.xml');
  });

  test('報稅小幫手:未成年子女與 70 歲以上的免稅額加成會降低稅額', async ({ seeded: page }) => {
    await page.goto('/review');
    const card = page.locator('section', { hasText: '報稅小幫手' }).last();
    await card.getByRole('button', { name: /報稅小幫手/ }).click();
    const net = card.getByText(/綜合所得淨額（不含股利）/);
    await card.getByLabel('本人全年薪資').fill('1500000');
    await card.getByLabel('受扶養人數').fill('2');
    const before = await net.innerText();
    await card.getByLabel('滿 70 歲人數').fill('1');
    await expect(net).not.toHaveText(before);
  });

  test('隱藏金額後首頁淨資產被遮住', async ({ seeded: page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: '隱藏金額' }).first().click();
    await expect(page.getByRole('button', { name: '顯示金額' }).first()).toBeVisible();
    await expect(page.getByText('****').first()).toBeVisible();
  });
});
