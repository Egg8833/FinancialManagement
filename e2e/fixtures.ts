import { test as base, expect, type Page } from '@playwright/test';

/** 測試用持股:台股 0050(兩個證券戶)與美股 AAPL,都有買入日 */
export const STOCKS = [
  { id: 'e2e-0050-a', symbol: '0050.TW', shares: 3000, avgCost: 450_000, platform: '元大', sector: '其他', purchaseDate: '2024-01-02' },
  { id: 'e2e-0050-b', symbol: '0050.TW', shares: 1000, avgCost: 160_000, platform: '國泰', sector: '其他', purchaseDate: '2025-03-03' },
  { id: 'e2e-aapl', symbol: 'AAPL', shares: 20, avgCost: 4_000, platform: '複委託', sector: '科技', purchaseDate: '2024-06-03' },
];

/** 固定報價:0050 = 200、AAPL = 250 USD → 市值 800,000 + 20×250×32 = 960,000 */
const QUOTES = {
  '0050.TW': { price: 200, changePercent: 1.25, currency: 'TWD', shortName: '元大台灣50' },
  'AAPL': { price: 250, changePercent: -0.5, currency: 'USD', shortName: 'Apple Inc.' },
};

const DIVIDENDS: Record<string, { date: string; dividendPerShare: number }[]> = {
  '0050.TW': [{ date: '2026-01-22', dividendPerShare: 1 }, { date: '2026-07-21', dividendPerShare: 0.6 }],
  'AAPL': [{ date: '2026-02-09', dividendPerShare: 0.26 }, { date: '2026-05-11', dividendPerShare: 0.26 }, { date: '2026-08-10', dividendPerShare: 0.26 }, { date: '2026-11-09', dividendPerShare: 0.27 }],
};

/** 攔截外部市場資料 API(報價、股利、歷史股價、台股名稱),結果固定、不依賴網路 */
export async function mockMarketApis(page: Page) {
  await page.route('**/api/quote**', route => {
    const symbols = (new URL(route.request().url()).searchParams.get('symbols') ?? '').split(',');
    route.fulfill({ json: Object.fromEntries(symbols.filter(s => s in QUOTES).map(s => [s, QUOTES[s as keyof typeof QUOTES]])) });
  });
  await page.route('**/api/dividends/upcoming**', route => route.fulfill({ json: { announced: {}, history: DIVIDENDS } }));
  await page.route('**/api/dividends?**', route => {
    const symbol = new URL(route.request().url()).searchParams.get('symbol') ?? '';
    route.fulfill({ json: DIVIDENDS[symbol] ?? [] });
  });
  await page.route('**/api/history**', route => route.fulfill({ json: [] }));
  await page.route('**/api/twse-name**', route => route.fulfill({ json: {} }));
}

/** 攔截外部市場資料 API,並以訪客模式塞入測試資料 */
async function setup(page: Page) {
  await mockMarketApis(page);
  await page.addInitScript(stocks => {
    // 只在第一次載入時寫入,之後的操作(例如切換隱藏金額)才不會被覆蓋
    if (sessionStorage.getItem('e2e-seeded')) return;
    sessionStorage.setItem('e2e-seeded', '1');
    localStorage.setItem('app-stocks-v1', JSON.stringify(stocks));
    localStorage.setItem('app-dividends-v1', '[]');
    localStorage.setItem('app-fx-rates-v1', JSON.stringify({ USD: 32 }));
    localStorage.setItem('app-show-values', 'true');
    localStorage.setItem('compass-onboarding-done', 'true');
    localStorage.setItem('compass-getting-started-hidden', 'true');
  }, STOCKS);
}

export const test = base.extend<{ seeded: Page }>({
  seeded: async ({ page }, provide) => {
    await setup(page);
    await provide(page);
  },
});

export { expect };

/**
 * 頁面是否出現橫向捲軸(手機版面被撐開)。
 * 跟裝置寬度比:手機瀏覽器會把可視寬度放大到內容寬度,只比 clientWidth 抓不到。
 */
export async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  const width = page.viewportSize()!.width;
  return page.evaluate(w => document.documentElement.scrollWidth > w + 1, width);
}
