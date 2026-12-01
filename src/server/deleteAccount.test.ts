import { vi } from 'vitest';
vi.mock('../auth', () => ({ auth: vi.fn() }));

import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb, createTestUser } from '../db/testDb';
import type { Db } from '../db/client';
import { users, accounts, assets, appState } from '../db/schema';
import { createEntityStore } from './entityStore';
import { createDeleteAccountHandler, DELETE_ACCOUNT_CONFIRM } from './deleteAccount';
import { ApiError } from './apiHelpers';

let db: Db;

const del = (body: unknown) => new Request('http://test/api/user/account', {
  method: 'DELETE', body: JSON.stringify(body),
});
const handler = (userId: string | null) => createDeleteAccountHandler({
  getDb: () => db,
  getUserId: async () => {
    if (!userId) throw new ApiError(401, 'unauthorized');
    return userId;
  },
});

beforeEach(async () => {
  db = await createTestDb();
  await createTestUser(db, 'u1');
  await createTestUser(db, 'u2');
  await db.insert(accounts).values({ userId: 'u1', type: 'oidc', provider: 'google', providerAccountId: 'g1' });
  await createEntityStore(assets).create(db, 'u1', 'a1', { id: 'a1' });
  await createEntityStore(appState).create(db, 'u1', 'k1', { id: 'k1', value: 1 });
  await createEntityStore(assets).create(db, 'u2', 'a1', { id: 'a1' });
});

describe('deleteAccount', () => {
  it('未登入 → 401', async () => {
    expect((await handler(null)(del({ confirm: DELETE_ACCOUNT_CONFIRM }))).status).toBe(401);
  });

  it('缺少確認字串 → 422,不刪除', async () => {
    expect((await handler('u1')(del({}))).status).toBe(422);
    expect(await db.select().from(users)).toHaveLength(2);
  });

  it('刪除本人帳號及所有關聯資料,不影響其他使用者', async () => {
    const res = await handler('u1')(del({ confirm: DELETE_ACCOUNT_CONFIRM }));
    expect(res.status).toBe(200);
    expect((await db.select().from(users)).map(u => u.id)).toEqual(['u2']);
    expect(await db.select().from(accounts)).toHaveLength(0);
    expect(await db.select().from(appState)).toHaveLength(0);
    expect((await db.select().from(assets)).map(a => a.userId)).toEqual(['u2']);
  });
});
