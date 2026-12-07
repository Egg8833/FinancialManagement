import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from './schema';

/** 啟動全新 PGlite、套用所有 migration,回傳資料目錄的 tar 檔(未壓縮) */
export async function buildMigratedDump(): Promise<File | Blob> {
  const client = new PGlite();
  await migrate(drizzle(client, { schema }), { migrationsFolder: './drizzle' });
  const dump = await client.dumpDataDir('none');
  await client.close();
  return dump;
}
