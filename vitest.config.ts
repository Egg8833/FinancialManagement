import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    passWithNoTests: true,
    // 只建一次已套用 migration 的 PGlite 範本,各測試從範本還原
    globalSetup: ['./src/db/testDbGlobalSetup.ts'],
  },
});
