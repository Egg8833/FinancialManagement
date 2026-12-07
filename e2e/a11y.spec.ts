import { test, expect } from './fixtures';

/** 每一頁的可見按鈕都要有可讀名稱(文字、aria-label 或 title),螢幕閱讀器才不會只念「按鈕」 */
const PAGES = ['/', '/cashflow', '/debt', '/stocks', '/fire', '/health', '/review', '/settings'];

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
