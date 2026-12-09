import { vi } from 'vitest';
vi.mock('../auth', () => ({ auth: vi.fn() }));

import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb, createTestUser } from '../db/testDb';
import type { Db } from '../db/client';
import { assets } from '../db/schema';
import { createEntityStore } from './entityStore';
import { createCollectionHandlers, createItemHandlers } from './entityHandlers';
import { ApiError } from './apiHelpers';
import { z } from 'zod';

const schema = z.object({ id: z.string(), title: z.string() });
const store = createEntityStore(assets);
let db: Db;

function makeDeps(userId: string | null) {
  return {
    store, schema, getDb: () => db,
    getUserId: async () => {
      if (!userId) throw new ApiError(401, 'unauthorized', '請先登入');
      return userId;
    },
  };
}

const req = (body?: unknown) => new Request('http://test/api', {
  method: 'POST',
  body: body === undefined ? undefined : JSON.stringify(body),
});
const idCtx = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(async () => {
  db = await createTestDb();
  await createTestUser(db, 'u1');
});

describe('entityHandlers', () => {
  it('未登入 → 401', async () => {
    const h = createCollectionHandlers(makeDeps(null));
    const res = await h.GET(req());
    expect(res.status).toBe(401);
  });

  it('POST 非法 body → 422', async () => {
    const h = createCollectionHandlers(makeDeps('u1'));
    const res = await h.POST(req({ data: { id: 'a1' } })); // 缺 title
    expect(res.status).toBe(422);
  });

  it('POST → 201,GET 讀回', async () => {
    const h = createCollectionHandlers(makeDeps('u1'));
    const post = await h.POST(req({ data: { id: 'a1', title: '流動' } }));
    expect(post.status).toBe(201);
    const get = await h.GET(req());
    const body = await get.json();
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({ id: 'a1', version: 1 });
  });

  it('PATCH version 不符 → 409;相符 → 回新 version', async () => {
    const col = createCollectionHandlers(makeDeps('u1'));
    const item = createItemHandlers(makeDeps('u1'));
    await col.POST(req({ data: { id: 'a1', title: '舊' } }));
    const conflict = await item.PATCH(req({ data: { id: 'a1', title: '新' }, version: 9 }), idCtx('a1'));
    expect(conflict.status).toBe(409);
    const ok = await item.PATCH(req({ data: { id: 'a1', title: '新' }, version: 1 }), idCtx('a1'));
    expect((await ok.json()).version).toBe(2);
  });

  it('PATCH 網址 id 與資料 id 不一致 → 422', async () => {
    const col = createCollectionHandlers(makeDeps('u1'));
    const item = createItemHandlers(makeDeps('u1'));
    await col.POST(req({ data: { id: 'a1', title: '舊' } }));
    const res = await item.PATCH(req({ data: { id: 'a2', title: '新' }, version: 1 }), idCtx('a1'));
    expect(res.status).toBe(422);
  });

  it('DELETE 不存在 → 404', async () => {
    const item = createItemHandlers(makeDeps('u1'));
    const res = await item.DELETE(req(), idCtx('nope'));
    expect(res.status).toBe(404);
  });

  it('PUT 整批取代', async () => {
    const h = createCollectionHandlers(makeDeps('u1'));
    await h.POST(req({ data: { id: 'old', title: 'x' } }));
    const put = await h.PUT(req({ data: [{ id: 'n1', title: 'a' }, { id: 'n2', title: 'b' }] }));
    expect(put.status).toBe(200);
    const body = await (await h.GET(req())).json();
    expect(body.items.map((r: { id: string }) => r.id)).toEqual(['n1', 'n2']);
  });

  it('本文超過大小上限 → 413', async () => {
    const h = createCollectionHandlers(makeDeps('u1'));
    const big = 'x'.repeat(4 * 1024 * 1024 + 10);
    const res = await h.POST(req({ data: { id: 'a1', title: big } }));
    expect(res.status).toBe(413);
  });

  it('寫入前執行 beforeWrite,丟出 429 就不寫入;GET 不受影響', async () => {
    const beforeWrite = vi.fn(async () => { throw new ApiError(429, 'rate_limited'); });
    const h = createCollectionHandlers({ ...makeDeps('u1'), beforeWrite });
    const res = await h.POST(req({ data: { id: 'a1', title: 'x' } }));
    expect(res.status).toBe(429);
    expect(beforeWrite).toHaveBeenCalledWith(db, 'u1');
    expect((await h.GET(req())).status).toBe(200);
    expect(await store.hasAny(db, 'u1')).toBe(false);
  });
});

describe('entityHandlers 摘要與保留細項', () => {
  const snapSchema = z.object({ id: z.string(), date: z.string(), detail: z.object({ x: z.number() }).optional() });
  const deps = () => ({
    ...makeDeps('u1'), schema: snapSchema,
    summary: { omit: 'detail', flag: 'hasDetail' },
    preserve: {
      needsExisting: (d: unknown) => !(d as { detail?: unknown }).detail,
      merge: (inc: unknown, ex: unknown) => ({ ...(inc as object), detail: (ex as { detail?: unknown }).detail }),
    },
  });
  const get = (url: string) => new Request(url);
  const put = (data: unknown) => new Request('http://test/api', { method: 'PUT', body: JSON.stringify({ data }) });

  it('列表回傳摘要;?full=1 回傳完整;單筆 GET 回傳完整', async () => {
    const col = createCollectionHandlers(deps());
    const item = createItemHandlers(deps());
    await col.POST(req({ data: { id: 's1', date: 'd', detail: { x: 1 } } }));
    await col.POST(req({ data: { id: 's2', date: 'e' } }));
    const summary = await (await col.GET(get('http://test/api'))).json();
    expect(summary.items.map((i: { data: unknown }) => i.data)).toEqual([
      { id: 's1', date: 'd', hasDetail: true },
      { id: 's2', date: 'e' },
    ]);
    const full = await (await col.GET(get('http://test/api?full=1'))).json();
    expect(full.items[0].data.detail).toEqual({ x: 1 });
    const one = await (await item.GET(get('http://test/api/s1'), idCtx('s1'))).json();
    expect(one.data.detail).toEqual({ x: 1 });
    expect((await item.GET(get('http://test/api/nope'), idCtx('nope'))).status).toBe(404);
  });

  it('以摘要整批取代或更新時保留伺服器上的細項', async () => {
    const col = createCollectionHandlers(deps());
    const item = createItemHandlers(deps());
    await col.POST(req({ data: { id: 's1', date: 'd', detail: { x: 1 } } }));
    await col.PUT(put([{ id: 's1', date: 'd' }]));
    let rows = await store.getAll(db, 'u1');
    expect((rows[0].data as { detail: unknown }).detail).toEqual({ x: 1 });
    await item.PATCH(new Request('http://test/api/s1', {
      method: 'PATCH', body: JSON.stringify({ data: { id: 's1', date: 'd' }, version: rows[0].version }),
    }), idCtx('s1'));
    rows = await store.getAll(db, 'u1');
    expect((rows[0].data as { detail: unknown }).detail).toEqual({ x: 1 });
  });
});
