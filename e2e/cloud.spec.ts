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

/** 可在測試中途改變的伺服器行為:回應延遲、是否已登出 */
type Behavior = { delayMs: number; signedOut: boolean };

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

async function signInWithFakeCloud(page: Page, server: FakeServer, behavior: Behavior = { delayMs: 0, signedOut: false }) {
  await mockMarketApis(page);
  await page.route('**/api/auth/session', async route => {
    await wait(behavior.delayMs);
    // Auth.js 未登入時回傳 JSON null
    if (behavior.signedOut) return route.fulfill({ contentType: 'application/json', body: 'null' });
    return route.fulfill({
      json: { user: { id: 'e2e-user', name: 'E2E 測試', email: 'e2e@test.local' }, expires: '2099-01-01T00:00:00.000Z' },
    });
  });
  await page.route('**/api/user/summary', route => route.fulfill({
    json: { assets: server.tables.assets.size > 0, liabilities: server.tables.liabilities.size > 0, snapshots: server.tables.snapshots.size > 0 },
  }));
  await page.route(/\/api\/user\/(assets|liabilities|snapshots|state)(\/|\?|$)/, async route => {
    await wait(behavior.delayMs);
    if (behavior.signedOut) return route.fulfill({ status: 401, json: { error: { code: 'unauthorized', message: '請先登入' } } });
    return handleUserApi(server, route);
  });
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

  test('資產過期提醒逐項計算:確認一項後,其他過期項目仍會提醒,重新整理後保留', async ({ page }) => {
    const old = new Date(Date.now() - 200 * 86_400_000).toISOString();
    const server = createFakeServer({
      assets: [{
        ...CLOUD_ASSETS[0], updatedAt: old,
        items: [{ id: 'a', name: '活存帳戶', amount: 1000 }, { id: 'b', name: '定存帳戶', amount: 2000 }],
      } as { id: string }],
    });
    await signInWithFakeCloud(page, server);
    await page.goto('/');
    await expect(page.getByText('2 項太久沒更新')).toBeVisible();

    await page.getByRole('button', { name: /「活存帳戶」6 個月沒更新/ }).click();
    await expect(page.getByText('1 項太久沒更新')).toBeVisible();
    await expect(page.getByRole('button', { name: /「活存帳戶」.*沒更新/ })).toBeHidden();
    await expect(page.getByRole('button', { name: /「定存帳戶」6 個月沒更新/ })).toBeVisible();

    await expect.poll(() => server.tables.assets.get('liquid')?.version).toBe(2);
    await page.reload();
    await expect(page.getByText('1 項太久沒更新')).toBeVisible();

    await page.getByRole('button', { name: /全部仍正確/ }).click();
    await expect(page.getByText('項太久沒更新')).toBeHidden();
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

  test('其他裝置先改過(409)時,以最新版本重送這次的修改,不丟失也不打擾', async ({ page }) => {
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

    // 衝突後重新載入、以最新版本(2)重送這次的修改,伺服器版本變成 3
    await expect.poll(() => server.tables.state.get('reportSchedule')?.version).toBe(3);
    expect(server.tables.state.get('reportSchedule')?.data).toEqual({ id: 'reportSchedule', value: 'none' });
    await expect(page.getByText('每週一自動寄送報表至')).toBeHidden();
    await expect(page.getByText('每月 1 日自動寄送報表至')).toBeHidden();
    await expect(page.getByText('資料已在其他裝置修改，已重新載入')).toBeHidden();
  });

  test('再次開站:伺服器回應前先顯示上次的資料,回應後換成最新資料', async ({ page }) => {
    const server = createFakeServer({ assets: CLOUD_ASSETS });
    const behavior: Behavior = { delayMs: 0, signedOut: false };
    await signInWithFakeCloud(page, server, behavior);
    await page.goto('/');
    await expect(page.getByText('雲端測試帳戶')).toBeVisible();
    // 等快取寫入本機
    await expect.poll(() => page.evaluate(() => localStorage.getItem('compass-cloud-cache-v1'))).toContain('雲端測試帳戶');

    // 其他裝置改了名稱;這次登入確認與資料都要 4 秒才回來
    server.tables.assets.set('liquid', {
      data: { ...CLOUD_ASSETS[0], items: [{ id: 'cloud-bank', name: '改名後的帳戶', amount: 1_234_567 }] }, version: 2,
    });
    behavior.delayMs = 4000;
    await page.reload();

    // 伺服器還沒回應:已顯示上次的資料與「同步中」
    await expect(page.getByText('雲端測試帳戶')).toBeVisible({ timeout: 2500 });
    await expect(page.getByRole('status').filter({ hasText: '同步中' })).toBeVisible({ timeout: 2500 });

    // 回應後:換成最新資料,「同步中」消失
    await expect(page.getByText('改名後的帳戶')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('status').filter({ hasText: '同步中' })).toBeHidden();
  });

  test('登入已過期:清掉本機快取、回到訪客模式,且不顯示載入失敗', async ({ page }) => {
    const server = createFakeServer({ assets: CLOUD_ASSETS });
    const behavior: Behavior = { delayMs: 0, signedOut: false };
    await signInWithFakeCloud(page, server, behavior);
    await page.goto('/');
    await expect(page.getByText('雲端測試帳戶')).toBeVisible();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('compass-cloud-cache-v1'))).toContain('雲端測試帳戶');

    behavior.signedOut = true;
    behavior.delayMs = 1000;
    await page.reload();

    await expect.poll(() => page.evaluate(() => localStorage.getItem('compass-cloud-cache-v1')), { timeout: 10_000 }).toBeNull();
    await expect(page.getByText('雲端測試帳戶')).toBeHidden();
    await expect(page.getByText('（未登入，資料只保存在這台裝置）')).toBeVisible();
    await expect(page.getByText('載入雲端資料失敗')).toBeHidden();
  });

  test('Google 姓名與信箱只在登入時顯示,不寫進本機(登出後不留在共用電腦)', async ({ page }) => {
    const server = createFakeServer({ assets: CLOUD_ASSETS });
    await signInWithFakeCloud(page, server);
    // 舊版會把 Google 帳號資料寫進這兩個鍵:登入後要清掉
    await page.addInitScript(() => {
      localStorage.setItem('app-user-name-v1', JSON.stringify('E2E 測試'));
      localStorage.setItem('app-user-email-v1', JSON.stringify('e2e@test.local'));
    });
    await page.goto('/settings');
    await expect(page.getByLabel('使用者名稱')).toHaveValue('E2E 測試');
    await expect(page.getByLabel('個人信箱')).toHaveValue('e2e@test.local');
    await expect.poll(() => page.evaluate(() => [
      localStorage.getItem('app-user-name-v1'), localStorage.getItem('app-user-email-v1'),
    ])).toEqual(['""', '""']);
  });

  test('負債載入失敗時,不會用少了負債的淨資產記錄當天快照', async ({ page }) => {
    const server = createFakeServer({ assets: CLOUD_ASSETS });
    await signInWithFakeCloud(page, server);
    await page.route('**/api/user/liabilities', route => route.fulfill({ status: 500, json: { error: { code: 'internal', message: '' } } }));
    const quoted = page.waitForResponse('**/api/quote**');
    await page.goto('/');
    await expect(page.getByText('載入雲端資料失敗，請重新整理頁面')).toBeVisible();
    await quoted;
    await page.waitForTimeout(1500);
    expect(server.writes.filter(w => w.table === 'snapshots')).toEqual([]);
  });

  test('雲端載入失敗的訊息會留在畫面上,直到自己關掉', async ({ page }) => {
    const server = createFakeServer({ assets: CLOUD_ASSETS });
    await signInWithFakeCloud(page, server);
    for (const table of ['liabilities', 'snapshots']) {
      await page.route(`**/api/user/${table}`, route => route.fulfill({ status: 500, json: { error: { code: 'internal', message: '' } } }));
    }
    await page.goto('/');
    const message = page.getByText('載入雲端資料失敗，請重新整理頁面');
    await expect(message.first()).toBeVisible();
    await page.waitForTimeout(4500);
    await expect(message).toHaveCount(1);
    await page.getByRole('button', { name: '關閉', exact: true }).click();
    await expect(message).toHaveCount(0);
  });

  test('對照:全部載入成功時,會記錄當天快照', async ({ page }) => {
    const server = createFakeServer({ assets: CLOUD_ASSETS });
    await signInWithFakeCloud(page, server);
    await page.goto('/');
    await expect.poll(() => server.writes.filter(w => w.table === 'snapshots').length).toBe(1);
  });
});
