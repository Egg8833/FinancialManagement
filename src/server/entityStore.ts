import { and, asc, eq, ne, notInArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { assets, liabilities, snapshots, appState, type EntityTable } from '../db/schema';
import { ApiError } from './apiHelpers';

export type EntityRow = { id: string; data: unknown; version: number };

/** 列表摘要:去掉 data 裡的大型欄位 omit;該欄位有內容(物件或陣列)時加上 flag: true */
export type SummaryOptions = { omit: string; flag: string };

const parseJson = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v);

/** 每位使用者在各表最多可存的筆數,避免單一帳號無限制塞資料 */
export const MAX_ROWS_PER_USER = new Map<EntityTable, number>([
  [assets, 200],
  [liabilities, 500],
  [snapshots, 5000],
  [appState, 100],
]);

/**
 * 每位使用者在各表的資料總量上限(位元組,以 JSON 文字長度計)。
 * 搭配筆數上限,避免單一帳號塞入大量資料把資料庫空間用完。
 * 2026-12 實測:每人設定最多約 15KB、快照單筆約 1~3KB。
 */
export const MAX_BYTES_PER_USER = new Map<EntityTable, number>([
  [assets, 1024 * 1024],
  [liabilities, 1024 * 1024],
  [snapshots, 20 * 1024 * 1024],
  [appState, 5 * 1024 * 1024],
]);

const tooMany = (max: number) => new ApiError(422, 'too_many_rows', `資料筆數超過上限(${max} 筆)`);
const tooLarge = () => new ApiError(422, 'quota_exceeded', '資料總量超過上限');
const jsonBytes = (data: unknown) => Buffer.byteLength(JSON.stringify(data) ?? '', 'utf8');

export function createEntityStore(table: EntityTable) {
  const byUser = (userId: string) => eq(table.userId, userId);
  const byKey = (userId: string, id: string) => and(byUser(userId), eq(table.id, id));
  const maxRows = MAX_ROWS_PER_USER.get(table) ?? Infinity;
  const maxBytes = MAX_BYTES_PER_USER.get(table) ?? Infinity;

  /** 寫入 id 這筆(大小 newBytes)後,該使用者在此表的總量是否仍在上限內 */
  async function assertQuota(db: Db, userId: string, id: string, newBytes: number): Promise<void> {
    if (!Number.isFinite(maxBytes)) return;
    if (newBytes > maxBytes) throw tooLarge();
    const [row] = await db.select({ total: sql<string>`coalesce(sum(${table.dataBytes}), 0)` })
      .from(table).where(and(byUser(userId), ne(table.id, id)));
    if (Number(row?.total ?? 0) + newBytes > maxBytes) throw tooLarge();
  }

  return {
    async getAll(db: Db, userId: string): Promise<EntityRow[]> {
      const rows = await db.select().from(table).where(byUser(userId)).orderBy(asc(table.position));
      return rows.map(r => ({ id: r.id, data: r.data, version: r.version }));
    },

    /**
     * 同 getAll,但在資料庫端就去掉大型欄位(見 SummaryOptions),
     * 不必把每筆的完整 jsonb 從資料庫傳到伺服器再丟掉。
     */
    async getAllSummaries(db: Db, userId: string, { omit, flag }: SummaryOptions): Promise<EntityRow[]> {
      const d = table.data;
      const summary = sql<unknown>`CASE
        WHEN jsonb_typeof(${d}) <> 'object' THEN ${d}
        WHEN jsonb_typeof(${d} -> ${omit}::text) IN ('object', 'array') THEN (${d} - ${omit}::text) || jsonb_build_object(${flag}::text, true)
        ELSE ${d} - ${omit}::text
      END`.mapWith(parseJson);
      return db.select({ id: table.id, data: summary, version: table.version })
        .from(table).where(byUser(userId)).orderBy(asc(table.position));
    },

    /**
     * 新增一筆:一次 INSERT … SELECT 完成「筆數上限檢查 + 取下一個排序位置 + 寫入 + 重複 id 略過」,
     * 只需一次資料庫往返(原本要 4 次)。沒有寫入時才再查一次以判斷是重複還是超過上限。
     */
    async create(db: Db, userId: string, id: string, data: unknown): Promise<void> {
      await assertQuota(db, userId, id, jsonBytes(data));
      const limit = Number.isFinite(maxRows) ? maxRows : Number.MAX_SAFE_INTEGER;
      // 以 SQL 傳入子查詢:drizzle 會檢查選取欄位與資料表欄位完全相同,但 data_bytes 是資料庫自動計算的欄位、
      // 不能寫入;插入的欄位清單本身已排除它,子查詢依同樣順序列出其餘欄位即可
      const inserted = await db.insert(table).select(
        db.select({
          userId: sql<string>`${userId}`.as('user_id'),
          id: sql<string>`${id}`.as('id'),
          data: sql`${JSON.stringify(data)}::jsonb`.as('data'),
          // insert … select 須依資料表欄位順序列出所有可寫入的欄位
          version: sql<number>`1`.as('version'),
          position: sql<number>`coalesce(max(${table.position}), -1) + 1`.as('position'),
          updatedAt: sql<Date>`now()`.as('updated_at'),
        }).from(table).where(byUser(userId)).having(sql`count(*) < ${limit}`).getSQL(),
      ).onConflictDoNothing().returning({ id: table.id });
      if (inserted.length > 0) return;
      const existing = await db.select({ id: table.id }).from(table).where(byKey(userId, id));
      if (existing.length > 0) throw new ApiError(409, 'duplicate_id', '此 id 已存在');
      throw tooMany(maxRows);
    },

    async get(db: Db, userId: string, id: string): Promise<EntityRow | null> {
      const [row] = await db.select().from(table).where(byKey(userId, id));
      return row ? { id: row.id, data: row.data, version: row.version } : null;
    },

    async update(db: Db, userId: string, id: string, data: unknown, version: number): Promise<number> {
      await assertQuota(db, userId, id, jsonBytes(data));
      const updated = await db.update(table)
        .set({ data, version: version + 1, updatedAt: new Date() })
        .where(and(byKey(userId, id), eq(table.version, version)))
        .returning({ version: table.version });
      if (updated.length > 0) return updated[0].version;
      const exists = await db.select({ id: table.id }).from(table).where(byKey(userId, id));
      if (exists.length === 0) throw new ApiError(404, 'not_found', '資料不存在');
      throw new ApiError(409, 'version_conflict', '資料已在其他裝置修改');
    },

    async remove(db: Db, userId: string, id: string): Promise<void> {
      const deleted = await db.delete(table).where(byKey(userId, id)).returning({ id: table.id });
      if (deleted.length === 0) throw new ApiError(404, 'not_found', '資料不存在');
    },

    async replaceAll(db: Db, userId: string, rows: { id: string; data: unknown }[]): Promise<void> {
      if (rows.length > maxRows) throw tooMany(maxRows);
      if (rows.reduce((s, r) => s + jsonBytes(r.data), 0) > maxBytes) throw tooLarge();
      if (rows.length === 0) {
        await db.delete(table).where(byUser(userId));
        return;
      }
      await db.insert(table).values(rows.map((r, i) => ({
        userId, id: r.id, data: r.data, position: i, version: 1, updatedAt: new Date(),
      }))).onConflictDoUpdate({
        target: [table.userId, table.id],
        set: { data: sql`excluded.data`, position: sql`excluded.position`, version: 1, updatedAt: new Date() },
      });
      await db.delete(table).where(and(byUser(userId), notInArray(table.id, rows.map(r => r.id))));
    },

    async hasAny(db: Db, userId: string): Promise<boolean> {
      const rows = await db.select({ id: table.id }).from(table).where(byUser(userId)).limit(1);
      return rows.length > 0;
    },
  };
}

export type EntityStore = ReturnType<typeof createEntityStore>;
