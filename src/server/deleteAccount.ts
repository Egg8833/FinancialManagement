import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db } from '../db/client';
import { users } from '../db/schema';
import { ApiError, handleApi, readJsonBody } from './apiHelpers';

/** 前端必須送出這個確認字串,避免誤觸或被其他程式碼意外呼叫 */
export const DELETE_ACCOUNT_CONFIRM = 'DELETE_MY_ACCOUNT';

/**
 * 永久刪除登入者的帳號。users 被刪除後,accounts、資產、負債、快照、app_state
 * 都會透過外鍵 ON DELETE CASCADE 一併刪除。
 */
export function createDeleteAccountHandler(deps: { getDb: () => Db; getUserId: () => Promise<string> }) {
  return (req: Request) => handleApi(async () => {
    const userId = await deps.getUserId();
    z.object({ confirm: z.literal(DELETE_ACCOUNT_CONFIRM) }).parse(await readJsonBody(req, 1024));
    const deleted = await deps.getDb().delete(users).where(eq(users.id, userId)).returning({ id: users.id });
    if (deleted.length === 0) throw new ApiError(404, 'not_found', '帳號不存在');
    return Response.json({ ok: true });
  });
}
