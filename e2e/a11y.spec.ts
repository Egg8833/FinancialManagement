import { test, expect } from './fixtures';

/** 每一頁的可見按鈕都要有可讀名稱(文字、aria-label 或 title),螢幕閱讀器才不會只念「按鈕」 */
const PAGES = ['/', '/cashflow', '/debt', '/insurance', '/stocks', '/fire', '/health', '/review', '/settings', '/tools/pledge', '/tools/dividend-tax'];

for (const path of PAGES) {
  test(`${path} 所有按鈕都有可讀名稱`, async ({ seeded: page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const unnamed = await page.evaluate(() =>
      [...document.querySelectorAll('button')]
        .filter(b => b.offsetParent !== null) // 只看可見的
        .filter(b => !(b.innerText.trim() || b.getAttribute('aria-label') || b.getAttribute('title') || b.getAttribute('aria-labelledby')))
        .map(b => b.outerHTML.slice(0, 160)),
    );
    expect(unnamed, `沒有名稱的按鈕:\n${unnamed.join('\n')}`).toEqual([]);
  });
}

/** 每一頁的可見輸入框、下拉選單都要有標籤(label 關聯、包在 label 內、aria-label 或 title) */
for (const path of PAGES) {
  test(`${path} 所有輸入框都有標籤`, async ({ seeded: page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const unnamed = await page.evaluate(() => [...document.querySelectorAll('input, select, textarea')]
      .filter(el => (el as HTMLElement).offsetParent !== null && (el as HTMLInputElement).type !== 'hidden')
      .filter(el => {
        const e = el as HTMLInputElement;
        if (e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.title) return false;
        if (e.closest('label')) return false;
        if (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)) return false;
        return true;
      })
      .map(el => el.outerHTML.slice(0, 160)));
    expect(unnamed, `沒有標籤的輸入框:\n${unnamed.join('\n')}`).toEqual([]);
  });
}
