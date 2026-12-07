import { test, expect, type Page, type Route } from '@playwright/test';
import { mockMarketApis } from './fixtures';

/**
 * 登入(雲端)模式的畫面流程。
 * 不連真的 Google 與資料庫:攔截 /api/auth/session 假裝已登入,
 * /api/user/* 以記憶體模擬伺服器(含樂觀鎖 version),驗證前端讀寫雲端的行為。
 */

type Row = { data: unknown; version: number };
type FakeServer = {
  tables: Record<string, Map<string, Row>>;
  /** 下一次 PATCH 該 id 時回 409(模擬其他裝置先改過) */
  conflictOnce: Set<string>;
  writes: { method: string; table: string; id?: string }[];
};

const TABLES = ['assets', 'liabilities', 'snapshots', 'state'] as const;

function createFakeServer(seed: Partial<Record<(typeof TABLES)[number], { id: string }[]>>): FakeServer {
  const tables: FakeServer['tables'] = {};
  for (const t of TABLES) {
    tables[t] = new Map((seed[t] ?? []).map(d => [d.id, { data: d, version: 1 }]));
  }
  return { tables, conflictOnce: new Set(), writes: [] };
}

async function handleUserApi(server: FakeServer, route: Route) {
  const req = route.request();
  const url = new URL(req.url());
  const [, , , table, rawId] = url.pathname.split('/'); // /api/user/<table>/<id>
  const rows = server.tables[table];
  if (!rows) return route.fulfill({ status: 404, json: { error: { code: 'not_found', message: '' } } });
  const id = rawId ? decodeURIComponent(rawId) : undefined;
  const method = req.method();
  const body = req.postDataJSON?.() as { data?: unknown; version?: number } | undefined;

  if (method === 'GET') {
    return route.fulfill({ json: { items: [...rows].map(([rid, r]) => ({ id: rid, data: r.data, version: r.version })) } });
  }
  server.writes.push({ method, table, id });
  if (method === 'POST') {
    const d = body!.data as { id: string };
    rows.set(d.id, { data: d, version: 1 });
    return route.fulfill({ status: 201, json: { version: 1 } });
  }
  if (method === 'PUT') {
    rows.clear();
    for (const d of body!.data as { id: string }[]) rows.set(d.id, { data: d, version: 1 });
    return route.fulfill({ json: { ok: true } });
  }
  if (method === 'PATCH' && id) {
    const row = rows.get(id);
    if (!row) return route.fulfill({ status: 404, json: { error: { code: 'not_found', message: '' } } });
    if (server.conflictOnce.delete(id) || row.version !== body!.version) {
      return route.fulfill({ status: 409, json: { error: { code: 'version_conflict', message: '資料已在其他裝置修改' } } });
    }
    row.data = body!.data;
    row.version += 1;
    return route.fulfill({ json: { version: row.version } });
  }
  if (method === 'DELETE' && id) {
    rows.delete(id);
    return route.fulfill({ json: { ok: true } });
  }
  return route.fulfill({ status: 405, json: { error: { code: 'method_not_allowed', message: '' } } });
}

async function signInWithFakeCloud(page: Page, server: FakeServer) {
  await mockMarketApis(page);
  await page.route('**/api/auth/session', route => route.fulfill({
    json: { user: { name: 'E2E 測試', email: 'e2e@test.local' }, expires: '2099-01-01T00:00:00.000Z' },
  }));
  await page.route('**/api/user/summary', route => route.fulfill({
    json: { assets: server.tables.assets.size > 0, liabilities: server.tables.liabilities.size > 0, snapshots: server.tables.snapshots.size > 0 },
  }));
  await page.route(/\/api\/user\/(assets|liabilities|snapshots|state)(\/|\?|$)/, route => handleUserApi(server, route));
  await page.addInitScript(() => {
    localStorage.setItem('app-show-values', 'true');
    localStorage.setItem('compass-onboarding-done', 'true');
    localStorage.setItem('compass-getting-started-hidden', 'true');
  });
}

const CLOUD_ASSETS = [{
  id: 'liquid', title: '流動資金', description: '', colorClass: 'text-sky-600', bgClass: 'bg-sky-50',
  updatedAt: '2026-12-01', items: [{ id: 'cloud-bank', name: '雲端測試帳戶', amount: 1_234_567 }],
}];

test.describe('雲端模式', () => {
  test('首頁顯示雲端的資料,而不是訪客範例', async ({ page }) => {
    const server = createFakeServer({ assets: CLOUD_ASSETS });
    await signInWithFakeCloud(page, server);
    await page.goto('/');
    await expect(page.getByText('雲端測試帳戶')).toBeVisible();
    await expect(page.getByText('1,234,567').first()).toBeVisible();
  });

  test('設定變更寫到雲端、不寫進訪客資料,重新整理後仍保留', async ({ page }) => {
    const server = createFakeServer({ assets: CLOUD_ASSETS });
    await signInWithFakeCloud(page, server);
    await page.goto('/settings');

    const weekly = page.getByRole('button', { name: '每週', exact: true });
    await weekly.click();
    await expect(page.getByText('每週一自動寄送報表至')).toBeVisible();
    await expect.poll(() => server.tables.state.get('reportSchedule')?.data).toEqual({ id: 'reportSchedule', value: 'weekly' });
    // 登入時的變更不能寫進訪客的本機資料(登出後訪客資料應維持原樣)
    expect(await page.evaluate(() => localStorage.getItem('app-report-schedule-v1'))).not.toContain('weekly');

    await page.reload();
    await expect(page.getByText('每週一自動寄送報表至')).toBeVisible();

    // 再改一次:這次是 PATCH(帶 version),伺服器版本遞增
    await page.getByRole('button', { name: '每月', exact: true }).click();
    await expect.poll(() => server.tables.state.get('reportSchedule')?.version).toBe(2);
  });

  test('其他裝置先改過(409)時提示並改用伺服器的值', async ({ page }) => {
    const server = createFakeServer({
      assets: CLOUD_ASSETS,
      state: [{ id: 'reportSchedule', value: 'weekly' } as { id: string }],
    });
    await signInWithFakeCloud(page, server);
    await page.goto('/settings');
    await expect(page.getByText('每週一自動寄送報表至')).toBeVisible();

    // 模擬另一台裝置把設定改成每月
    server.tables.state.set('reportSchedule', { data: { id: 'reportSchedule', value: 'monthly' }, version: 2 });
    await page.getByRole('button', { name: '不自動寄送', exact: true }).click();

    await expect(page.getByText('資料已在其他裝置修改，已重新載入')).toBeVisible();
    await expect(page.getByText('每月 1 日自動寄送報表至')).toBeVisible();
    expect(server.tables.state.get('reportSchedule')?.data).toEqual({ id: 'reportSchedule', value: 'monthly' });
  });
});
