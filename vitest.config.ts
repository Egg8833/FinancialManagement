import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    passWithNoTests: true,
    // 只建一次已套用 migration 的 PGlite 範本,各測試從範本還原
    globalSetup: ['./src/db/testDbGlobalSetup.ts'],
    // PGlite(WASM)在每個測試檔第一次查詢時才冷啟動,全量平行跑、機器忙時會超過預設 5 秒
    testTimeout: 20_000,
    hookTimeout: 20_000,
  },
});
