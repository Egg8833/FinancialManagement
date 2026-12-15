import { test, expect } from './fixtures';

test.describe('收支搜尋', () => {
  test('搜尋篩選固定收支與一次性收支,無結果顯示空狀態,清空後恢復', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('compass-onboarding-done', 'true');
      localStorage.setItem('compass-getting-started-hidden', 'true');
    });
    await page.goto('/cashflow');
    const main = page.locator('main');
    const search = page.getByRole('textbox', { name: '搜尋收支項目' });
    await expect(main.getByText('家庭伙食')).toBeVisible();

    await search.fill('薪資');
    await expect(main.getByText('家庭伙食')).toHaveCount(0);
    await expect(main.getByText('薪資（本人）')).toBeVisible();

    // 類別也能搜
    await search.fill('交通');
    await expect(main.getByText('油錢與停車')).toBeVisible();
    await expect(main.getByText('薪資（本人）')).toHaveCount(0);

    await search.fill('不存在的項目');
    await expect(main.getByText('找不到符合「不存在的項目」的項目')).toBeVisible();

    await page.getByRole('button', { name: '清除搜尋' }).first().click();
    await expect(main.getByText('家庭伙食')).toBeVisible();
    await expect(main.getByText('薪資（本人）')).toBeVisible();
  });
});
