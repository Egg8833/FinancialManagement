import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

/**
 * 「隱藏金額」開啟後,每一頁(含各分頁)的畫面上都不應再出現任何千分位金額(例如 12,345)。
 * 逐頁掃描主要內容的可見文字,任何遺漏遮罩的金額都會被列出來。
 * 新增金額顯示請用 useMoneyFormat / makeMoneyFormat,不要自己 toLocaleString。
 */
const TARGETS: { path: string; tab?: string }[] = [
  { path: '/' },
  { path: '/cashflow' },
  { path: '/cashflow', tab: '類別分析' },
  { path: '/cashflow', tab: '年度總覽' },
  { path: '/debt' },
  { path: '/stocks' },
  { path: '/stocks', tab: '績效與配置' },
  { path: '/stocks', tab: '股利' },
  { path: '/insurance' },
  { path: '/fire' },
  { path: '/health' },
  { path: '/review' },
];

/** 千分位數字;四位數以上的金額一定會帶逗號 */
const AMOUNT = /\d{1,3}(?:,\d{3})+(?:\.\d+)?/g;

async function findLeaks(page: Page): Promise<{ leaks: string[]; lines: string[] }> {
  const text = await page.locator('main').innerText();
  // 標記 data-public-amount 的是固定的試算假設(例如「每月多存 5,000 元」),不是使用者的資料
  const publicTexts = await page.locator('main [data-public-amount]').allInnerTexts();
  const allowed = new Set(publicTexts.flatMap(t => t.match(AMOUNT) ?? []));
  const leaks = [...new Set(text.match(AMOUNT) ?? [])].filter(n => !allowed.has(n));
  // 列出每個外露數字所在的那一行,方便定位
  const lines = text.split('\n').filter(l => leaks.some(n => l.includes(n)));
  // 輸入框的值不在 innerText 裡:預先帶入個人金額的輸入框(例如 FIRE 的淨資產)也不能露出
  const inputLeaks = await page.locator('main').evaluate(main => [...main.querySelectorAll('input')]
    .filter(i => i.offsetParent !== null && !['password', 'range', 'hidden', 'checkbox', 'radio', 'date'].includes(i.type))
    .filter(i => /\d{4,}|\d,\d{3}/.test(i.value))
    .map(i => `輸入框「${i.getAttribute('aria-label') || i.labels?.[0]?.innerText || i.name}」= ${i.value}`));
  return { leaks: [...leaks, ...inputLeaks], lines: [...lines, ...inputLeaks] };
}

for (const { path, tab } of TARGETS) {
  test(`${path}${tab ? `(${tab})` : ''} 隱藏金額後沒有任何金額外露`, async ({ seeded: page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: '隱藏金額' }).first().click();
    await expect(page.getByRole('button', { name: '顯示金額' }).first()).toBeVisible();
    if (tab) {
      await page.getByRole('button', { name: tab, exact: true }).first().click();
      await page.waitForLoadState('networkidle');
    }

    const { leaks, lines } = await findLeaks(page);
    expect(leaks, `外露的金額:\n${lines.join('\n')}`).toEqual([]);
  });
}
