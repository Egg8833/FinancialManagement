import { test, expect } from './fixtures';

test.describe('分頁標題', () => {
  const TITLES: [path: string, title: string][] = [
    ['/', '資產羅盤 Compass - 個人資產管理'],
    ['/stocks', '投資組合 - 資產羅盤'],
    ['/cashflow', '收支管理 - 資產羅盤'],
    ['/debt', '負債管理 - 資產羅盤'],
    ['/health', '財務健康 - 資產羅盤'],
    ['/privacy', '隱私權政策 - 資產羅盤'],
  ];

  for (const [path, title] of TITLES) {
    test(`${path} 的標題為「${title}」`, async ({ seeded: page }) => {
      await page.goto(path);
      await expect(page).toHaveTitle(title);
    });
  }
});

test.describe('證券戶總覽', () => {
  test('依證券戶 / 依股票合併切換,集中風險提示', async ({ seeded: page }) => {
    await page.goto('/stocks');
    const summary = page.getByRole('heading', { name: '證券戶總覽' }).locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(summary).toBeVisible();
    await expect(summary.getByText('共 3 個證券戶 · 2 檔標的', { exact: false })).toBeVisible();

    await summary.getByRole('button', { name: '依股票合併' }).click();
    // 0050 市值 800,000 / 總市值 960,000 ≈ 83.3%,超過 30% 門檻
    await expect(summary.getByText(/單檔超過總市值 30%/)).toBeVisible();
    await expect(summary.getByText('合計 2 檔')).toBeVisible();
  });
});

test.describe('財務健康', () => {
  test('有待改善指標時顯示升級行動計畫', async ({ seeded: page }) => {
    await page.goto('/health');
    await expect(page.getByRole('heading', { name: '升級行動計畫' })).toBeVisible();
  });
});

test.describe('觸控裝置', () => {
  test('沒有滑鼠時,編輯與刪除按鈕仍看得到', async ({ seeded: page, isMobile }) => {
    test.skip(!isMobile, '桌機以滑鼠移上去顯示');
    await page.goto('/');
    for (const name of ['編輯項目', '編輯負債', '編輯目標']) {
      const button = page.getByRole('button', { name }).first();
      await expect(button).toBeAttached();
      // 透明度可能設在外層,逐層相乘才是實際看到的
      const opacity = await button.evaluate(el => {
        let o = 1;
        for (let n: Element | null = el; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
        return o;
      });
      expect(opacity, name).toBeGreaterThanOrEqual(0.5);
    }
  });
});
