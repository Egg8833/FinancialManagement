import { describe, it, expect } from 'vitest';
import { shouldShowLanding, VISITED_COOKIE } from './landing';

describe('shouldShowLanding', () => {
  it('沒有任何 cookie(第一次來、搜尋引擎):顯示介紹頁', () => {
    expect(shouldShowLanding([])).toBe(true);
    expect(shouldShowLanding(['theme', '_ga'])).toBe(true);
  });

  it('用過網站(有造訪紀錄):直接進 app', () => {
    expect(shouldShowLanding([VISITED_COOKIE])).toBe(false);
  });

  it('已登入:直接進 app(含 https 前綴、分段的登入 cookie)', () => {
    expect(shouldShowLanding(['authjs.session-token'])).toBe(false);
    expect(shouldShowLanding(['__Secure-authjs.session-token'])).toBe(false);
    expect(shouldShowLanding(['__Secure-authjs.session-token.0', '__Secure-authjs.session-token.1'])).toBe(false);
  });

  it('只有 CSRF / callback cookie 不算登入', () => {
    expect(shouldShowLanding(['authjs.csrf-token', '__Secure-authjs.callback-url'])).toBe(true);
  });
});
