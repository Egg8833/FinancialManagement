import { test, expect, hasHorizontalOverflow } from './fixtures';

const PAGES = ['/', '/cashflow', '/debt', '/insurance', '/fire', '/health', '/review', '/settings', '/tools/pledge', '/tools/dividend-tax'];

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

  test('隱藏金額後首頁淨資產被遮住', async ({ seeded: page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: '隱藏金額' }).first().click();
    await expect(page.getByRole('button', { name: '顯示金額' }).first()).toBeVisible();
    await expect(page.getByText('****').first()).toBeVisible();
  });
});
