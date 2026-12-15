import { describe, it, expect } from 'vitest';
import { createTestDb, createTestUser } from './testDb';
import { assets, snapshots } from './schema';
import { eq } from 'drizzle-orm';

describe('db schema', () => {
  it('可寫入並讀回 assets 資料列', async () => {
    const db = await createTestDb();
    await createTestUser(db, 'u1');
    await db.insert(assets).values({ userId: 'u1', id: 'a1', data: { title: '流動資金' }, position: 0 });
    const rows = await db.select().from(assets).where(eq(assets.userId, 'u1'));
    expect(rows).toHaveLength(1);
    expect(rows[0].version).toBe(1);
    expect((rows[0].data as { title: string }).title).toBe('流動資金');
  }, 15000);

  it('data_bytes 由資料庫依 data 內容自動計算,更新 data 時跟著變', async () => {
    const db = await createTestDb();
    await createTestUser(db, 'u1');
    await db.insert(snapshots).values({ userId: 'u1', id: 's1', data: { note: '中文' } });
    const bytes = async () => (await db.select({ b: snapshots.dataBytes }).from(snapshots).where(eq(snapshots.id, 's1')))[0].b;
    const before = await bytes();
    expect(before).toBe(Buffer.byteLength('{"note": "中文"}', 'utf8'));
    await db.update(snapshots).set({ data: { note: '中文', more: 'x'.repeat(100) } }).where(eq(snapshots.id, 's1'));
    expect(await bytes()).toBeGreaterThan(before! + 100);
  }, 15000);
});
