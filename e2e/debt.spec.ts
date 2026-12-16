import { test, expect, hasHorizontalOverflow } from './fixtures';

test.describe('負債頁:年度借款成本', () => {
  test.beforeEach(async ({ seeded: page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e-debt-seeded')) return;
      sessionStorage.setItem('e2e-debt-seeded', '1');
      // 去年初就借、沒有償還日 → 今年整年:100 萬 × 2.5% = 25,000
      localStorage.setItem('app-staking-v5', JSON.stringify([{
        id: 'e2e-pledge', name: '0050 質押', protocol: '元大', amount: 1_000_000, value: 1_000_000,
        apy: 2.5, stakingType: 'borrow', borrowDate: `${new Date().getFullYear() - 1}-01-01`,
      }]));
      localStorage.setItem('app-loans-v5', '[]');
    });
  });

  test('顯示今年質押利息,切換年份與隱藏金額', async ({ seeded: page }) => {
    await page.goto('/debt');
    const card = page.getByText('年度借款成本').locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(card).toBeVisible();
    // 質押利息與利息合計都是 25,000
    await expect(card.getByText('25,000', { exact: true })).toHaveCount(2);

    await card.getByRole('button', { name: '各筆明細' }).click();
    await expect(card.getByText('0050 質押')).toBeVisible();

    // 前年還沒借款
    await card.getByRole('button', { name: '上一年' }).click();
    await card.getByRole('button', { name: '上一年' }).click();
    await expect(card.getByText(/沒有質押借款或貸款還款/)).toBeVisible();
    await card.getByRole('button', { name: '下一年' }).click();
    await card.getByRole('button', { name: '下一年' }).click();

    await page.getByRole('button', { name: '隱藏金額' }).first().click();
    await expect(card.getByText('25,000')).toHaveCount(0);
  });

  test('設定擔保品後,顯示再跌多少會被追繳與各檔追繳價', async ({ seeded: page }) => {
    await page.addInitScript(() => {
      const stocks = JSON.parse(localStorage.getItem('app-stocks-v1') ?? '[]');
      // 元大 0050 3 張 × 200 = 60 萬擔保品、借 30 萬 → 追繳線 39 萬,再跌 35%、130 元
      localStorage.setItem('app-stocks-v1', JSON.stringify(stocks.map((s: { id: string }) =>
        s.id === 'e2e-0050-a' ? { ...s, collateralShares: 3000 } : s)));
      localStorage.setItem('app-staking-v5', JSON.stringify([{
        id: 'e2e-pledge', name: '0050 質押', protocol: '元大', amount: 300_000, value: 300_000, apy: 2.5, stakingType: 'borrow',
      }]));
    });
    await page.goto('/debt');
    const list = page.getByRole('region', { name: '追繳價' });
    await expect(list).toContainText('再跌 35.0%');
    await expect(list.getByRole('row', { name: /元大台灣50/ })).toContainText('130');
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test('部分還款後開啟編輯,表單顯示還款後的金額(儲存不會把還款蓋回去)', async ({ seeded: page }) => {
    await page.goto('/debt');
    await page.getByRole('button', { name: '還款' }).first().click();
    await page.getByLabel('部分還款金額（單位：萬）').fill('40');
    await page.getByRole('button', { name: '部分還款' }).click();
    await expect(page.getByText(/已部分還款 1 筆/)).toBeVisible();

    await page.getByRole('button', { name: '編輯', exact: true }).first().click();
    await expect(page.getByLabel('借款金額（單位：萬）')).toHaveValue('60');
  });

  test('部分還款、全部還清後:移到已還清,年度利息仍保留,可復原', async ({ seeded: page }) => {
    await page.goto('/debt');
    const cost = page.getByText('年度借款成本').locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(cost.getByText('25,000', { exact: true })).toHaveCount(2);

    // 部分還款 40 萬
    await page.getByRole('button', { name: '還款' }).first().click();
    await page.getByLabel('部分還款金額（單位：萬）').fill('40');
    await page.getByRole('button', { name: '部分還款' }).click();
    await expect(page.getByText(/已部分還款 1 筆/)).toBeVisible();

    // 全部還清 → 從進行中消失、出現在已還清
    await page.getByRole('button', { name: '還款' }).first().click();
    await page.getByRole('button', { name: '全部還清' }).click();
    await expect(page.getByRole('button', { name: '還款' })).toHaveCount(0);
    const closed = page.getByRole('button', { name: /已還清（1）/ });
    await expect(closed).toBeVisible();

    // 年度借款成本仍有今年(還清前)的利息
    await expect(cost.getByText(/沒有質押借款或貸款還款/)).toHaveCount(0);
    await cost.getByRole('button', { name: '各筆明細' }).click();
    await expect(cost.getByText(/還清/).first()).toBeVisible();

    // 復原
    await closed.click();
    await page.getByRole('button', { name: '復原' }).click();
    await expect(page.getByRole('button', { name: '還款' })).toHaveCount(1);
  });
});

test.describe('負債頁:信用卡', () => {
  test('勾選計入負債:本期應繳同步到總覽負債明細,按已繳自動移除', async ({ seeded: page }) => {
    const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('app-liabilities-v1') ?? '[]') as { id: string; name: string; amount: number }[]);
    await page.goto('/debt');
    await page.getByRole('button', { name: '新增信用卡' }).click();
    await page.getByPlaceholder('例：CUBE 卡').fill('測試卡');
    await page.getByPlaceholder('例：5', { exact: true }).fill('5');
    await page.getByPlaceholder('例：20', { exact: true }).fill('20');
    await page.getByLabel('本期應繳（單位：元）').fill('1000');
    await page.getByRole('button', { name: '新增', exact: true }).click();
    await expect(page.getByText('已計入負債', { exact: true })).toBeVisible();
    await expect.poll(async () => (await read()).find(l => l.name === '測試卡卡費')?.amount).toBe(1000);

    await page.getByRole('button', { name: '已繳' }).click();
    await expect.poll(async () => (await read()).some(l => l.name === '測試卡卡費')).toBe(false);
  });
});

test.describe('總覽:信用卡繳款提醒', () => {
  test('今天截止的卡費出現在總覽,點「繳完按已繳」到負債頁信用卡區', async ({ seeded: page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('e2e-card-alert-seeded')) return;
      sessionStorage.setItem('e2e-card-alert-seeded', '1');
      localStorage.setItem('app-credit-cards-v1', JSON.stringify([{
        id: 'e2e-card', name: '測試卡', bank: '', statementDay: 1, dueDay: new Date().getDate(), billAmount: 5000,
      }]));
    });
    await page.goto('/');
    const alert = page.getByText(/「測試卡」卡費 NT\$5,000，今天（\d+\/\d+）截止/);
    await expect(alert).toBeVisible();
    await page.getByRole('link', { name: '繳完按已繳' }).click();
    await expect(page).toHaveURL(/\/debt#section-card$/);
    await expect(page.locator('#section-card').getByRole('button', { name: '已繳' })).toBeVisible();
  });
});
