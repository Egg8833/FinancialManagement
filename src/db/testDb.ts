import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { inject } from 'vitest';
import * as schema from './schema';
import type { Db } from './client';
import { buildMigratedDump } from './testDbTemplate';

// 啟動 PGlite + 跑 migration 每次要 1~2 秒,而測試幾乎都在 beforeEach 建新資料庫。
// globalSetup(testDbGlobalSetup.ts)先做好一份「已套用 migration」的範本,
// 這裡每次從範本還原(約 0.3 秒),每個測試仍拿到全新、互不影響的資料庫。
let template: Promise<Blob> | null = null;
// 同一測試檔內的測試依序執行:建新資料庫時關掉上一個,避免每個 PGlite(約 40MB)一直留在記憶體。
// 因此同一時間只能使用最後一次 createTestDb() 回傳的資料庫。
let previous: PGlite | null = null;

function loadTemplate(): Promise<Blob> {
  const file = inject('testDbTemplate');
  // 沒經過 globalSetup(例如單獨用其他設定執行)時退回自己建範本
  if (!file) return buildMigratedDump();
  return readFile(file).then(buf => new Blob([buf]));
}

export async function createTestDb(): Promise<Db> {
  template ??= loadTemplate();
  const dump = await template;
  if (previous && !previous.closed) await previous.close();
  const client = new PGlite({ loadDataDir: dump });
  previous = client;
  return drizzle(client, { schema }) as unknown as Db;
}

export async function createTestUser(db: Db, id: string): Promise<void> {
  await db.insert(schema.users).values({ id, email: `${id}@test.local` });
}
