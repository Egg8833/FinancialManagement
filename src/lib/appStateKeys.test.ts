import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { APP_STATE_KEYS, isAllowedAppStateKey } from './appStateKeys';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

describe('APP_STATE_KEYS', () => {
  it('原始碼裡所有雲端同步的鍵名都在白名單內(新增設定忘了加會被伺服器拒絕)', () => {
    const used = new Set<string>();
    for (const file of sourceFiles(join(__dirname, '..'))) {
      const src = readFileSync(file, 'utf8');
      // useSyncedState<...>('key', ...) 鍵名可能換行
      for (const m of src.matchAll(/useSynced(?:State|Collection)\s*(?:<[^(]*>)?\(\s*'([^']+)'/g)) used.add(m[1]);
      // 伺服器排程寫入
      for (const m of src.matchAll(/setAppStateValue\([^,]+,[^,]+,\s*'([^']+)'/g)) used.add(m[1]);
      // 訪客資料匯入雲端的鍵名清單
      for (const m of src.matchAll(/\{ key: '([^']+)', localStorageKey:/g)) used.add(m[1]);
    }
    // 訪客匯入清單裡的 monthlyRecords 會改寫成年度鍵 monthlyRecords:YYYY(見 ImportPromptModal),不直接寫入
    used.delete('monthlyRecords');
    expect(used.size).toBeGreaterThan(20);
    expect([...used].filter(k => !isAllowedAppStateKey(k))).toEqual([]);
  });

  it('白名單沒有重複', () => {
    expect(new Set(APP_STATE_KEYS).size).toBe(APP_STATE_KEYS.length);
  });
});
