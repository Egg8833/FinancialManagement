import { test, expect, hasHorizontalOverflow } from './fixtures';

const PAGES = ['/', '/cashflow', '/debt', '/insurance', '/fire', '/health', '/review', '/settings'];

test.describe('各頁面', () => {
  for (const path of [...PAGES, '/stocks']) {
    test(`${path} 在 360 與 390px 手機不出現橫向捲軸`, async ({ seeded: page, isMobile }) => {
      test.skip(!isMobile, '只檢查手機版面');
      for (const width of [360, 390]) {
        await page.setViewportSize({ width, height: 780 });
        await page.goto(path);
        await expect(page.locator('main h1').first()).toBeVisible();
        expect(await hasHorizontalOverflow(page), `${width}px`).toBe(false);
      }
    });
  }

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

  test('分享預覽:伺服器 HTML 帶 OpenGraph / Twitter 標籤,預覽圖可取得', async ({ request }) => {
    const html = await (await request.get('/')).text();
    for (const tag of ['og:title', 'og:description', 'og:image', 'og:url', 'og:site_name', 'og:locale']) {
      expect(html, tag).toContain(`property="${tag}"`);
    }
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    const image = html.match(/property="og:image" content="([^"]+)"/)?.[1];
    expect(image).toBeTruthy();
    const res = await request.get(new URL(image!).pathname + new URL(image!).search);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/png');
  });

  test('不預先下載隱私權政策、服務條款的內容(很少人點,手機側欄的連結也會被預先載入)', async ({ seeded: page }) => {
    const legal: string[] = [];
    page.on('request', r => {
      const u = new URL(r.url());
      if (/^\/(privacy|terms)$/.test(u.pathname) && r.headers()['next-router-prefetch']) legal.push(u.pathname);
    });
    // 等主要分頁的內容預先載入過,證明預先載入已經跑完一輪
    const navPrefetched = page.waitForRequest(r =>
      new URL(r.url()).pathname === '/debt' && (r.headers()['next-router-segment-prefetch'] ?? '').includes('__PAGE__'));
    await page.goto('/');
    await expect(page.locator('main h1').first()).toBeVisible();
    await navPrefetched;
    await page.waitForTimeout(1500);
    expect(legal).toEqual([]);
  });

  test('首頁圖表捲到附近才載入,捲下去後正常顯示', async ({ seeded: page, isMobile }) => {
    await page.goto('/');
    await expect(page.locator('main h1').first()).toBeVisible();
    // 手機首屏離圖表很遠:還沒載入
    if (isMobile) await expect(page.getByRole('heading', { name: '資產配置分析' })).toHaveCount(0);
    await page.getByRole('heading', { name: '負債明細' }).scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 2000);
    await expect(page.getByRole('heading', { name: '資產配置分析' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '淨值歷史趨勢' })).toBeVisible();
  });

  test('上次確認是未登入:不等登入狀態確認就顯示內容;沒確認過的仍要等', async ({ seeded: page }) => {
    const slowSession = () => page.route('**/api/auth/session', async route => {
      await new Promise(r => setTimeout(r, 8000));
      await route.fulfill({ json: null });
    });
    await slowSession();
    await page.goto('/');
    // 第一次:還沒確認過,登入狀態回來前只顯示外框
    await expect(page.getByRole('status', { name: '載入中' })).toBeVisible();
    await expect(page.locator('main h1').first()).toBeVisible({ timeout: 15_000 });
    // 確認未登入後重新整理:不等登入狀態就顯示內容
    await page.reload();
    await expect(page.locator('main h1').first()).toBeVisible({ timeout: 4000 });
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

  test('隱藏金額時,借款總額度與再平衡的組合總市值也被遮住', async ({ seeded: page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('app-show-values', 'false');
      localStorage.setItem('app-staking-v5', JSON.stringify([
        { id: 'e2e-pledge', name: '股票質押', protocol: '元大', amount: 0, value: 500_000, apy: 2.5, borrowDate: '2025-01-02' },
      ]));
      localStorage.setItem('app-borrowing-limits-v1', JSON.stringify({ 元大: 3_000_000 }));
      localStorage.setItem('app-rebalance-targets-v1', JSON.stringify({ 科技: 60, 其他: 40 }));
    });
    const amountInWan = /\d[\d,.]*\s?萬/;

    await page.goto('/debt');
    await expect(page.getByText('剩餘可借款額度').first()).toBeVisible();
    expect(await page.locator('main').innerText()).not.toMatch(amountInWan);

    await page.goto('/stocks#performance');
    await page.getByRole('button', { name: /投資組合再平衡/ }).click();
    await expect(page.getByText(/建議金額依目前組合總市值/)).toBeVisible();
    expect(await page.locator('main').innerText()).not.toMatch(amountInWan);
  });

  test('清除所有資料(設定頁危險區,要輸入「刪除」):預算與年度手動調整也會清掉,且不會留下快照', async ({ seeded: page, isMobile }) => {
    test.skip(isMobile, '流程相同,桌機檢查即可');
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e-clear-seeded')) return;
      sessionStorage.setItem('e2e-clear-seeded', '1');
      localStorage.setItem('compass-category-budgets', JSON.stringify({ 餐飲: 8000 }));
      localStorage.setItem('app-monthly-overrides-v1', JSON.stringify({ '2026-1': { fixedIncome: 1 } }));
    });
    const read = (key: string) => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null') as unknown, key);
    await page.goto('/cashflow#annual');
    await expect(page.getByRole('heading', { name: '年度現金流追蹤' })).toBeVisible();
    // 先等當天快照自動記錄完成,才能確認清除後沒有殘留
    await expect.poll(async () => ((await read('app-snapshots-v1')) as unknown[] | null)?.length).toBe(1);
    await page.goto('/settings');
    await page.getByRole('button', { name: '清除所有資料…' }).click();
    const confirmBtn = page.getByRole('button', { name: '永久清除所有資料' });
    await expect(confirmBtn).toBeDisabled();
    await page.getByLabel('輸入「刪除」確認清除所有資料').fill('刪除');
    await confirmBtn.click();
    await expect.poll(() => read('app-assets-v1')).toEqual([]);
    await expect.poll(() => read('app-stocks-v1')).toEqual([]);
    await expect.poll(() => read('compass-category-budgets')).toEqual({});
    await page.waitForTimeout(1000);
    expect(await read('app-snapshots-v1')).toEqual([]);
    expect((await read('app-monthly-overrides-v1')) ?? {}).toEqual({});
  });
});
