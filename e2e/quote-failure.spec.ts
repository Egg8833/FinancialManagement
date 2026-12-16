import { test, expect } from './fixtures';

const read = (page: import('@playwright/test').Page, key: string) =>
  page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null') as unknown, key);

test.describe('股價抓不到', () => {
  test('總覽、投資頁都說明以成本計算;不記今天的快照;重新抓取成功後提示消失', async ({ seeded: page }) => {
    // 後註冊的攔截優先:報價 API 全部失敗
    let failing = true;
    await page.route('**/api/quote**', route => (failing ? route.fulfill({ status: 503, body: '' }) : route.fallback()));

    await page.goto('/');
    const notice = page.getByRole('status').filter({ hasText: '股價暫時抓不到' });
    await expect(notice).toContainText('0050、AAPL 先以買進成本計算');
    await page.waitForTimeout(1500);
    expect(((await read(page, 'app-snapshots-v1')) as unknown[] | null) ?? []).toHaveLength(0);

    // 投資頁:持股列表不會一直停在載入中
    await page.goto('/stocks');
    await expect(notice).toBeVisible();
    await expect(page.getByText('AAPL').first()).toBeVisible();

    failing = false;
    await notice.getByRole('button', { name: '重新抓取' }).click();
    await expect(notice).toBeHidden();
    // 抓到股價後才記錄今天的快照
    await expect.poll(async () => ((await read(page, 'app-snapshots-v1')) as unknown[] | null)?.length ?? 0).toBe(1);
  });
});
