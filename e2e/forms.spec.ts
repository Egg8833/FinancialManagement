import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, hasHorizontalOverflow } from './fixtures';

const read = <T,>(page: Page, key: string) =>
  page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null') as unknown, key) as Promise<T>;

/** 完全沒有資料的訪客(fixtures 的持股也清掉) */
async function seedBlank(page: Page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-blank')) return;
    sessionStorage.setItem('e2e-blank', '1');
    for (const key of ['app-assets-v1', 'app-liabilities-v1', 'app-stocks-v1', 'app-loans-v5', 'app-staking-v5', 'app-annual-v1', 'app-goals-v1']) {
      localStorage.setItem(key, '[]');
    }
    localStorage.setItem('app-monthly-records-v1', '{}');
    localStorage.setItem('app-cashflow-template-v1', JSON.stringify({ income: [], expense: [] }));
  });
}

async function openDataMenu(page: Page, item: RegExp) {
  await page.getByRole('button', { name: '資料', exact: true }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

test.describe('表單與提示', () => {
  test('記一筆:預設單位是元,沒填金額時在欄位下提示,Esc 可關閉', async ({ seeded: page, isMobile }) => {
    test.skip(!isMobile, '記一筆按鈕只在手機顯示');
    await page.goto('/cashflow');
    const open = page.getByRole('button', { name: '記一筆' });
    await open.click();
    const dialog = page.getByRole('dialog', { name: '記一筆' });
    await dialog.getByRole('button', { name: '記下' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('請輸入金額');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    await open.click();
    await dialog.getByLabel('金額（單位：元）').fill('500');
    await dialog.getByRole('button', { name: '記下' }).click();
    await expect.poll(async () => (await read<{ amount: number }[]>(page, 'app-annual-v1'))?.map(e => e.amount)).toEqual([500]);
  });

  test('新增貸款:沒填必要欄位時逐欄提示,不會存檔', async ({ seeded: page }) => {
    await seedBlank(page);
    await page.goto('/debt');
    await page.getByRole('button', { name: '新增貸款' }).first().click();
    const form = page.getByPlaceholder('如：房貸、車貸、信貸').locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await form.getByRole('button', { name: '新增', exact: true }).click();
    await expect(form.getByRole('alert').first()).toBeVisible();
    await page.waitForTimeout(500);
    expect(await read<unknown[]>(page, 'app-loans-v5')).toEqual([]);
  });

  test('本月一次性支出:缺名稱或金額時在欄位下提示', async ({ seeded: page }) => {
    await page.goto('/cashflow');
    await page.getByRole('button', { name: '新增一次性支出' }).click();
    const row = page.getByRole('form', { name: '新增一次性支出' });
    await row.getByRole('button', { name: '新增', exact: true }).click();
    await expect(row.getByRole('alert')).toHaveText(['請輸入名稱', '請輸入金額']);
    await row.getByPlaceholder('項目名稱').fill('朋友婚禮');
    await row.getByLabel('金額（單位：元）').fill('3600');
    await row.getByRole('button', { name: '新增', exact: true }).click();
    await expect(page.getByText('朋友婚禮').first()).toBeVisible();
    await expect.poll(async () => (await read<{ amount: number }[]>(page, 'app-annual-v1'))?.map(e => e.amount)).toEqual([3600]);
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test('收支搜尋沒有符合的項目時會說明', async ({ seeded: page }) => {
    await page.goto('/cashflow');
    await page.getByLabel('搜尋項目名稱').fill('不存在的項目');
    await expect(page.getByText('找不到名稱含「不存在的項目」的項目')).toBeVisible();
  });

  test('還原備份:按鈕寫明覆蓋,而且會先下載一份目前的資料', async ({ seeded: page, isMobile }) => {
    test.skip(isMobile, '流程相同,桌機檢查即可');
    await page.goto('/settings');
    await page.locator('input[type="file"][accept=".json"]').last().setInputFiles({
      name: 'backup.json', mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ version: 3, assets: [], liabilities: [], stockItems: [] })),
    });
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('先下載一份目前的資料');
    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: '還原並覆蓋' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toContain('還原前');
    const saved = JSON.parse(readFileSync(await file.path(), 'utf-8')) as { stockItems: unknown[] };
    expect(saved.stockItems).toHaveLength(3);
    await expect.poll(async () => (await read<unknown[]>(page, 'app-stocks-v1'))?.length).toBe(0);
  });

  test('匯入支出:有日期的記在該月一次性,沒日期的列為每月固定', async ({ seeded: page, isMobile }) => {
    test.skip(isMobile, '資料選單只在桌機檢查');
    await seedBlank(page);
    await page.goto('/cashflow');
    await openDataMenu(page, /匯入 CSV/);
    await page.getByRole('button', { name: /支出項目/ }).click();
    await page.locator('input[type="file"][accept=".csv,.xlsx"]').setInputFiles({
      name: 'expense.csv', mimeType: 'text/csv',
      buffer: Buffer.from('日期,項目,類別,金額\n2026-03-05,機票,旅遊,12000\n,房租,居住,15000\n2026/13/40,壞資料,其他,1\n', 'utf-8'),
    });
    await expect(page.getByRole('row', { name: /機票/ })).toContainText('2026-03-05');
    await expect(page.getByRole('row', { name: /房租/ })).toContainText('每月固定');
    await expect(page.getByRole('row', { name: /壞資料/ })).toContainText('日期格式錯誤');
    await page.getByRole('button', { name: /確認匯入 2 筆/ }).click();
    await expect(page.getByText('已匯入 2 筆支出（每月固定 1 筆、單月 1 筆）')).toBeVisible();

    await expect.poll(async () => (await read<{ name: string; year: number; month: number; amount: number }[]>(page, 'app-annual-v1'))
      ?.map(e => [e.name, e.year, e.month, e.amount])).toEqual([['機票', 2026, 3, 12000]]);
    expect((await read<{ expense: { name: string }[] }>(page, 'app-cashflow-template-v1')).expense.map(i => i.name)).toContain('房租');
    // 匯入的固定項目要馬上看得到
    await expect(page.getByText('房租').first()).toBeVisible();
  });

  test('匯入視窗按 Esc 可關閉', async ({ seeded: page, isMobile }) => {
    test.skip(isMobile, '資料選單只在桌機檢查');
    await page.goto('/cashflow');
    await openDataMenu(page, /匯入 CSV/);
    await expect(page.getByText('步驟 1 / 3')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText('步驟 1 / 3')).toHaveCount(0);
  });

  test('沒有資料時健康頁與首頁不顯示分數,改為引導填寫', async ({ seeded: page }) => {
    await seedBlank(page);
    await page.goto('/health');
    await expect(page.getByText('再填 3 項就能算出分數')).toBeVisible();
    await expect(page.getByRole('link', { name: '填寫每月收入' })).toBeVisible();
    await expect(page.getByText('各項指標詳情')).toHaveCount(0);
    await page.goto('/');
    await expect(page.getByText('填完資料就有分數')).toBeVisible();
  });

  test('空白新使用者的首頁收起沒有內容的區塊,財務目標按了才展開', async ({ seeded: page }) => {
    await seedBlank(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '資產分佈' })).toBeVisible();
    await expect(page.getByText('今日變化')).toHaveCount(0);
    await expect(page.getByText('本月收入')).toHaveCount(0);
    await expect(page.getByText('淨值歷史趨勢')).toHaveCount(0);
    await expect(page.getByText(/每日資產紀錄/)).toHaveCount(0);
    // 總資產、總負債都是 0,只留淨資產卡;空的類別卡不顯示 NT$0
    await expect(page.getByText('含股票市值，股價即時更新')).toHaveCount(0);
    await expect(page.getByText('記下資產與負債後')).toBeVisible();
    await page.getByRole('button', { name: /建立常用類別/ }).click();
    await expect(page.getByRole('button', { name: '新增項目' })).toHaveCount(4);
    await expect(page.locator('#section-assets h4')).toHaveCount(0);
    // 財務健康卡照常引導填寫
    await expect(page.getByText('填完資料就有分數')).toBeVisible();
    // 財務目標縮成一行,展開後是完整的目標區
    await expect(page.getByText('尚無財務目標')).toHaveCount(0);
    await page.getByRole('button', { name: '設定財務目標' }).click();
    await expect(page.getByText('尚無財務目標')).toBeVisible();
  });

  test('空白新使用者:從入門清單或年度回顧前往財務目標時直接展開', async ({ seeded: page }) => {
    await seedBlank(page);
    await page.addInitScript(() => localStorage.removeItem('compass-getting-started-hidden'));
    await page.goto('/');
    // 手機只顯示下一步,要先展開全部步驟
    const showAll = page.getByRole('button', { name: /查看全部 \d+ 個步驟/ });
    await expect(page.getByText('新手入門')).toBeVisible();
    if (await showAll.isVisible()) await showAll.click();
    await page.getByRole('button', { name: '建立目標' }).click();
    await expect(page.getByText('尚無財務目標')).toBeVisible();
    // 年度回顧的「設定第一個目標」連到 /#section-goals
    await page.goto('/review');
    await page.getByRole('link', { name: '設定第一個目標' }).click();
    await expect(page.getByText('尚無財務目標')).toBeVisible();
  });

  test('未登入:自動報表停用並說明原因,不顯示信箱欄位', async ({ seeded: page }) => {
    await page.goto('/settings');
    await expect(page.getByRole('button', { name: '登入後啟用' })).toBeVisible();
    await expect(page.getByRole('button', { name: '每週', exact: true })).toBeDisabled();
    await expect(page.getByRole('checkbox', { name: /除息前 Email 提醒/ })).toBeDisabled();
    await expect(page.getByLabel('個人信箱')).toHaveCount(0);
  });

  test('年度總覽:收入用紅色、支出用綠色,與其他頁一致', async ({ seeded: page }) => {
    await page.goto('/cashflow#annual');
    await expect(page.getByRole('heading', { name: '年度現金流追蹤' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: /^收入小計/ })).toHaveClass(/rose/);
    await expect(page.getByRole('columnheader', { name: /^支出小計/ })).toHaveClass(/emerald/);
  });

  test('FIRE 比較:情境 A 帶入單一情境目前的設定', async ({ seeded: page }) => {
    await page.goto('/fire');
    await page.getByLabel('當前年齡').first().fill('41');
    await page.getByLabel('目標退休年齡').first().fill('40');
    await expect(page.getByText('目標退休年齡要大於目前年齡')).toBeVisible();
    await page.getByLabel('目標退休年齡').first().fill('62');
    await expect(page.getByText('目標退休年齡要大於目前年齡')).toHaveCount(0);
    await page.getByRole('button', { name: 'A/B 比較' }).click();
    await expect(page.getByLabel('當前年齡').first()).toHaveValue('41');
    await expect(page.getByLabel('目標退休年齡').first()).toHaveValue('62');
  });

  test('FIRE 直接開啟時,淨資產會等報價回來後更新,手動改過就不再跟著變', async ({ seeded: page }) => {
    await page.route('**/api/quote**', async route => {
      await new Promise(r => setTimeout(r, 1500));
      await route.fallback();
    });
    await page.goto('/fire');
    const netWorth = page.getByLabel('現有可投資淨資產（TWD）').first();
    const before = await netWorth.inputValue();
    await expect.poll(() => netWorth.inputValue(), { timeout: 8000 }).not.toBe(before);
    const live = await netWorth.inputValue();
    await netWorth.fill('1234567');
    await page.getByRole('button', { name: '帶入最新數字' }).click();
    await expect(netWorth).toHaveValue(live);

    const quoted = page.waitForResponse('**/api/quote**');
    await page.reload();
    await netWorth.fill('1234567');
    await quoted;
    await page.waitForTimeout(500);
    await expect(netWorth).toHaveValue('1234567');
  });

  test('健康評分:單一個股過度集中會扣分並寫出原因,只有 ETF 不會', async ({ seeded: page }) => {
    const hold = (symbol: string) => [{ id: 's1', symbol, shares: 10000, avgCost: 1_000_000, platform: '元大' }];
    const price = { price: 2000, changePercent: 0, currency: 'TWD' };
    await page.route('**/api/quote**', route => route.fulfill({ json: {
      '2330.TW': { ...price, shortName: '台積電', isFund: false }, '0050.TW': { ...price, shortName: '元大台灣50', isFund: true },
    } }));
    const open = async (symbol: string) => {
      // 每次載入前寫入(後加的覆蓋先加的);載入後才寫會被頁面存檔蓋掉
      await page.addInitScript(v => localStorage.setItem('app-stocks-v1', JSON.stringify(v)), hold(symbol));
      await page.goto('/health');
    };
    await open('2330.TW');
    await expect(page.getByText(/台積電占投資 \d+%，一檔大跌/)).toBeVisible();
    await expect(page.getByText('單一個股集中', { exact: true })).toBeVisible();
    await open('0050.TW');
    await expect(page.getByText('各項指標詳情')).toBeVisible();
    await expect(page.getByText(/^當前：[\d.]+%$/).first()).toBeVisible();
    await expect(page.getByText('單一個股集中', { exact: true })).toHaveCount(0);
  });

  test('股票頁:只有 ETF 時不出現集中警示,單一個股才會', async ({ seeded: page }) => {
    const price = { price: 200, changePercent: 0, currency: 'TWD' };
    await page.route('**/api/quote**', route => route.fulfill({ json: { '2330.TW': price, '0050.TW': price } }));
    for (const [symbol, warned] of [['0050.TW', false], ['2330.TW', true]] as const) {
      await page.addInitScript(v => localStorage.setItem('app-stocks-v1', JSON.stringify(v)),
        [{ id: 's1', symbol, shares: 1000, avgCost: 100_000, platform: '元大' }]);
      await page.goto('/stocks');
      await page.getByRole('button', { name: '績效與配置', exact: true }).click();
      await expect(page.getByText('目前市值')).toBeVisible();
      await expect(page.getByText('持倉集中度警示')).toHaveCount(warned ? 1 : 0);
    }
  });

  test('貸款再融資試算:填入費用後顯示淨節省與回本時間', async ({ seeded: page }) => {
    await page.goto('/debt');
    await page.getByRole('button', { name: /貸款再融資試算/ }).click();
    await page.getByLabel('新利率（%）').fill('1.5');
    await expect(page.getByText('利息節省（未扣費用）')).toBeVisible();
    await page.getByLabel(/^轉貸費用/).first().fill('30000');
    await expect(page.getByText('扣掉費用後淨節省')).toBeVisible();
    await expect(page.getByText(/約 \d+ 個月後回本/)).toBeVisible();
    await page.getByLabel('新利率（%）').fill('0');
    await expect(page.getByText('請輸入有效利率（0.1% - 30%）')).toBeVisible();
  });

  test('新增資產:缺欄位時提示,成功後有完成訊息', async ({ seeded: page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '新增項目' }).first().click();
    await page.getByRole('button', { name: '新增', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: '請輸入名稱' })).toBeVisible();
    await page.getByPlaceholder('項目名稱').fill('測試帳戶');
    await page.getByLabel('金額（單位：萬）').fill('12');
    await page.getByRole('button', { name: '新增', exact: true }).click();
    await expect(page.getByText('已新增「測試帳戶」')).toBeVisible();
    await expect.poll(async () => JSON.stringify(await read(page, 'app-assets-v1'))).toContain('120000');
  });

  test('名詞解釋在手機點一下就會顯示', async ({ seeded: page, isMobile }) => {
    test.skip(!isMobile, '桌機用滑鼠移上去');
    await page.goto('/fire');
    await page.getByRole('button', { name: /這頁可以幫你做什麼/ }).click();
    await page.getByRole('button', { name: /^FIRE/ }).first().tap();
    await expect(page.getByRole('tooltip').first()).toBeVisible();
  });
});
