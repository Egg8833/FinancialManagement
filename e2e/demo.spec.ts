import { test, expect } from './fixtures';

const LIQUID = { id: 'liquid', title: '流動資金', description: '現金、活存、定存與數位支付', colorClass: 'bg-emerald-400', bgClass: 'bg-emerald-50', updatedAt: '' };

test.describe('範例資料', () => {
  test('從範例開始又加了自己的資料:不說「目前是範例資料」,移除範例時自己的資料留著', async ({ seeded: page }) => {
    await page.addInitScript(cat => {
      if (sessionStorage.getItem('e2e-mixed')) return;
      sessionStorage.setItem('e2e-mixed', '1');
      localStorage.setItem('app-assets-v1', JSON.stringify([{ ...cat, items: [
        { id: 'l1', name: '薪轉帳戶活存', amount: 280000 },
        { id: '1765600000000', name: '我的活存', amount: 123000 },
      ] }]));
      localStorage.setItem('app-liabilities-v1', '[]');
    }, LIQUID);
    await page.goto('/');
    await expect(page.getByText('我的活存')).toBeVisible();
    await expect(page.getByText('目前顯示的是「範例資料」')).toHaveCount(0);

    await page.getByRole('button', { name: '移除範例項目' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('你自己新增的');
    await dialog.getByRole('button', { name: '移除範例項目' }).click();

    await expect(page.getByText('薪轉帳戶活存')).toHaveCount(0);
    await expect(page.getByText('我的活存')).toBeVisible();
    // 持股(自己的)也還在
    await page.goto('/stocks');
    await expect(page.getByText('元大台灣50').first()).toBeVisible();
  });

  test('全部都是範例:照常顯示範例說明,清除後回到空白', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('compass-onboarding-done', 'true');
      localStorage.setItem('compass-getting-started-hidden', 'true');
    });
    await page.goto('/');
    await expect(page.getByText('目前顯示的是「範例資料」')).toBeVisible();
    await page.getByRole('button', { name: /清除範例，填自己的資料/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: '清除範例' }).click();
    await expect(page.getByText('還沒有任何資產項目')).toBeVisible();
    await expect(page.getByText('目前顯示的是「範例資料」')).toHaveCount(0);
  });
  test('還混著範例的自己資料:重新開啟新手引導不跳歡迎視窗(選情境會蓋掉自己的資料)', async ({ seeded: page }) => {
    await page.addInitScript(cat => {
      if (sessionStorage.getItem('e2e-mixed')) return;
      sessionStorage.setItem('e2e-mixed', '1');
      localStorage.setItem('app-assets-v1', JSON.stringify([{ ...cat, items: [
        { id: 'l1', name: '薪轉帳戶活存', amount: 280000 },
        { id: '1765600000000', name: '我的活存', amount: 123000 },
      ] }]));
      localStorage.setItem('app-liabilities-v1', '[]');
    }, LIQUID);
    await page.goto('/settings');
    await page.getByRole('button', { name: '重新顯示新手引導' }).click();
    await expect(page.getByText('已重新開啟入門清單與各頁說明')).toBeVisible();

    await page.goto('/');
    await expect(page.getByText('我的活存')).toBeVisible();
    await expect(page.getByRole('heading', { name: /歡迎使用資產羅盤/ })).toHaveCount(0);
  });
});
