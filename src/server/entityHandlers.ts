import { z, type ZodType } from 'zod';
import type { Db } from '../db/client';
import type { EntityStore } from './entityStore';
import { ApiError, handleApi, readJsonBody } from './apiHelpers';

type HandlerDeps = {
  store: EntityStore;
  schema: ZodType;
  getDb: () => Db;
  getUserId: () => Promise<string>;
  /** 寫入前的檢查(例如頻率限制);丟出 ApiError 即中止 */
  beforeWrite?: (db: Db, userId: string) => Promise<void>;
  /** 列表 GET 回傳精簡版本(例如去掉大型細項);帶 ?full=1 時回傳完整資料 */
  summarize?: (data: unknown) => unknown;
  /**
   * 寫入時與既有資料合併(例如前端只有精簡版本時保留伺服器上的細項)。
   * needsExisting 為 false 時不讀既有資料,避免每次寫入多一次查詢。
   */
  preserve?: { needsExisting: (incoming: unknown) => boolean; merge: (incoming: unknown, existing: unknown) => unknown };
};

const idSchema = z.object({ id: z.string() });

/** 取得登入者 id,並先執行寫入前檢查 */
function writeGuard({ getDb, getUserId, beforeWrite }: Pick<HandlerDeps, 'getDb' | 'getUserId' | 'beforeWrite'>) {
  return async () => {
    const userId = await getUserId();
    await beforeWrite?.(getDb(), userId);
    return userId;
  };
}

export function createCollectionHandlers({ store, schema, getDb, getUserId, beforeWrite, summarize, preserve }: HandlerDeps) {
  const writer = writeGuard({ getDb, getUserId, beforeWrite });
  return {
    GET: (req: Request) => handleApi(async () => {
      const userId = await getUserId();
      const items = await store.getAll(getDb(), userId);
      const full = new URL(req.url).searchParams.get('full') === '1';
      if (!summarize || full) return Response.json({ items });
      return Response.json({ items: items.map(r => ({ ...r, data: summarize(r.data) })) });
    }),

    POST: (req: Request) => handleApi(async () => {
      const userId = await writer();
      const { data } = z.object({ data: schema }).parse(await readJsonBody(req));
      const { id } = idSchema.parse(data);
      await store.create(getDb(), userId, id, data);
      return Response.json({ version: 1 }, { status: 201 });
    }),

    PUT: (req: Request) => handleApi(async () => {
      const userId = await writer();
      const { data } = z.object({ data: z.array(schema) }).parse(await readJsonBody(req));
      let rows = data.map(d => ({ id: idSchema.parse(d).id, data: d as unknown }));
      if (preserve && rows.some(r => preserve.needsExisting(r.data))) {
        const existing = new Map((await store.getAll(getDb(), userId)).map(r => [r.id, r.data]));
        rows = rows.map(r => (existing.has(r.id) ? { ...r, data: preserve.merge(r.data, existing.get(r.id)) } : r));
      }
      await store.replaceAll(getDb(), userId, rows);
      return Response.json({ ok: true });
    }),
  };
}

export function createItemHandlers({ store, schema, getDb, getUserId, beforeWrite, preserve }: HandlerDeps) {
  const writer = writeGuard({ getDb, getUserId, beforeWrite });
  return {
    GET: (_req: Request, ctx: { params: Promise<{ id: string }> }) => handleApi(async () => {
      const userId = await getUserId();
      const { id } = await ctx.params;
      const row = await store.get(getDb(), userId, id);
      if (!row) throw new ApiError(404, 'not_found', '資料不存在');
      return Response.json(row);
    }),

    PATCH: (req: Request, ctx: { params: Promise<{ id: string }> }) => handleApi(async () => {
      const userId = await writer();
      const { id } = await ctx.params;
      const parsed = z.object({ data: schema, version: z.number().int() }).parse(await readJsonBody(req));
      // 網址的 id 必須與資料內的 id 一致(白名單等驗證只看資料內的 id)
      if (idSchema.parse(parsed.data).id !== id) throw new ApiError(422, 'id_mismatch', 'id 不一致');
      let data: unknown = parsed.data;
      const { version } = parsed;
      if (preserve?.needsExisting(data)) {
        const existing = await store.get(getDb(), userId, id);
        if (existing) data = preserve.merge(data, existing.data);
      }
      const newVersion = await store.update(getDb(), userId, id, data, version);
      return Response.json({ version: newVersion });
    }),

    DELETE: (_req: Request, ctx: { params: Promise<{ id: string }> }) => handleApi(async () => {
      const userId = await writer();
      const { id } = await ctx.params;
      await store.remove(getDb(), userId, id);
      return Response.json({ ok: true });
    }),
  };
}
