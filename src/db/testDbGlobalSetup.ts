import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestProject } from 'vitest/node';
import { buildMigratedDump } from './testDbTemplate';

/**
 * Vitest globalSetup:整個測試執行只啟動一次 PGlite 並套用 migration,
 * 把資料目錄存成檔案交給各測試檔(createTestDb 從這份檔案還原,不必各自重跑 migration)。
 */
export default async function setup(project: TestProject) {
  const dir = await mkdtemp(join(tmpdir(), 'compass-testdb-'));
  const file = join(dir, 'template.tar');
  const dump = await buildMigratedDump();
  await writeFile(file, new Uint8Array(await dump.arrayBuffer()));
  project.provide('testDbTemplate', file);
  return async () => { await rm(dir, { recursive: true, force: true }); };
}

declare module 'vitest' {
  export interface ProvidedContext {
    testDbTemplate: string;
  }
}
