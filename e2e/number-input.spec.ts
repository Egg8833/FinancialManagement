import { test, expect } from './fixtures';

test.describe('數字欄位', () => {
  test('手機叫出數字鍵盤;桌機滑鼠滾輪不會改到已聚焦欄位的數字', async ({ seeded: page, isMobile }) => {
    await page.goto('/debt');
    await page.getByRole('button', { name: '新增信用卡' }).click();
    const due = page.getByPlaceholder('例：20', { exact: true });
    await expect(due).toHaveAttribute('inputmode', 'numeric');
    test.skip(isMobile, '滑鼠滾輪只有桌機');

    await due.fill('20');
    await due.hover();
    await page.mouse.wheel(0, -300);
    await page.mouse.wheel(0, -300);
    await expect(due).toHaveValue('20');
    await expect(due).not.toBeFocused();
  });
});
