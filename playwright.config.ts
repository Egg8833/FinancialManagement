import { defineConfig, devices } from '@playwright/test';

/**
 * 畫面層 E2E 測試(npm run test:e2e)。
 * 本機:沿用已在跑的 `npm run dev`(port 3000);沒在跑就自動啟動。
 * 外部報價/除息 API 在測試內攔截,結果固定、不依賴網路。
 */
const PORT = Number(process.env.E2E_PORT ?? 3000);

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    // 已有造訪紀錄:「/」直接進 app(第一次造訪的介紹頁另外在 landing.spec.ts 測)
    storageState: {
      cookies: [{ name: 'compass_visited', value: '1', domain: 'localhost', path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' }],
      origins: [],
    },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // CI 跑正式建置版;本機沿用開發伺服器
    command: process.env.CI ? `npm run build && npx next start -p ${PORT}` : `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
});
