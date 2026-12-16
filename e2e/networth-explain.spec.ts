import { test, expect } from './fixtures';

/** 淨值走勢圖下方的變動原因:測試資料是三個月的假快照(最後一筆是今天,不會再自動記錄) */
test.describe('總覽:淨值變動原因', () => {
  test.beforeEach(async ({ seeded: page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e-nw-explain-seeded')) return;
      sessionStorage.setItem('e2e-nw-explain-seeded', '1');
      const day = (ago: number) => {
        const d = new Date(Date.now() - ago * 86400_000);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      };
      const snap = (ago: number, liquid: number, stock: number) => ({
        id: `e2e-snap-${ago}`, date: day(ago),
        totalAssets: liquid + stock, totalLiabilities: 0, netWorth: liquid + stock,
        liquid, investment: stock, fixed: 0, receivable: 0,
        detail: {
          as: [{ k: 'auto-stocks', n: '自動化股票投資', a: stock }],
          li: [], st: [{ k: 'e2e-2330', n: '2330', a: stock }], ex: [], inc: 0, exp: 0,
        },
      });
      // 股票先大跌 200 萬,之後存款多 10 萬
      localStorage.setItem('app-snapshots-v1', JSON.stringify([
        snap(80, 1_000_000, 5_000_000),
        snap(45, 1_000_000, 3_000_000),
        snap(0, 1_100_000, 3_000_000),
      ]));
    });
  });

  test('顯示期間變化、主要來源與變動最大的月份;區間不足時不顯示', async ({ seeded: page }) => {
    await page.goto('/');
    const explain = page.getByRole('region', { name: '淨值變動原因' });
    // 圖表捲到附近才載入
    await page.getByRole('heading', { name: '負債明細' }).scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 2000);
    await expect(page.getByRole('heading', { name: '淨值歷史趨勢' })).toBeVisible();
    await expect(explain).toBeVisible();
    await expect(explain).toContainText('淨值−190萬');
    await expect(explain).toContainText('股價漲跌−200萬');
    await expect(explain).toContainText('存款與現金+10萬');
    await expect(explain).toContainText(/變動最大的月份：.*−200萬，主要因為股價漲跌/);
    await expect(explain).toContainText('依每天記錄的持股市值估算');

    // 1M 只剩今天一筆,不足 2 筆 → 不顯示拆解
    await page.getByRole('button', { name: '1M', exact: true }).click();
    await expect(explain).toBeHidden();
  });

  test('點圖上的某一天:打開那天的資產明細', async ({ seeded: page }) => {
    await page.goto('/');
    await page.getByRole('heading', { name: '負債明細' }).scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 2000);
    const chart = page.locator('.recharts-wrapper').filter({ has: page.locator('.recharts-line') }).last();
    await chart.scrollIntoViewIfNeeded();
    const box = (await chart.boundingBox())!;
    // 最右邊是今天那一筆
    const x = box.x + box.width - 12, y = box.y + box.height / 2;
    await page.mouse.move(x - 20, y);
    await page.mouse.move(x, y);
    await page.mouse.click(x, y);
    const today = new Date();
    const ymd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    await expect(page.getByRole('dialog', { name: `${ymd} 資產明細` })).toBeVisible();
  });
});
