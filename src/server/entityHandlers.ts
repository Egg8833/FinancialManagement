import { z, type ZodType } from 'zod';
import type { Db } from '../db/client';
import type { EntityStore } from './entityStore';
import { handleApi, readJsonBody } from './apiHelpers';

type HandlerDeps = {
  store: EntityStore;
  schema: ZodType;
  getDb: () => Db;
  getUserId: () => Promise<string>;
  /** 寫入前的檢查(例如頻率限制);丟出 ApiError 即中止 */
  beforeWrite?: (db: Db, userId: string) => Promise<void>;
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

export function createCollectionHandlers({ store, schema, getDb, getUserId, beforeWrite }: HandlerDeps) {
  const writer = writeGuard({ getDb, getUserId, beforeWrite });
  return {
    GET: (_req: Request) => handleApi(async () => {
      const userId = await getUserId();
      const items = await store.getAll(getDb(), userId);
      return Response.json({ items });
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
      const rows = data.map(d => ({ id: idSchema.parse(d).id, data: d }));
      await store.replaceAll(getDb(), userId, rows);
      return Response.json({ ok: true });
    }),
  };
}

export function createItemHandlers({ store, schema, getDb, getUserId, beforeWrite }: HandlerDeps) {
  const writer = writeGuard({ getDb, getUserId, beforeWrite });
  return {
    PATCH: (req: Request, ctx: { params: Promise<{ id: string }> }) => handleApi(async () => {
      const userId = await writer();
      const { id } = await ctx.params;
      const { data, version } = z.object({ data: schema, version: z.number().int() }).parse(await readJsonBody(req));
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
