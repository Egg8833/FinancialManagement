import { describe, it, expect } from 'vitest';
import type { ErrorEvent } from '@sentry/nextjs';
import { baseSentryOptions, keepBreadcrumb, scrubEvent } from './sentryOptions';

describe('sentryOptions', () => {
  it('scrubEvent 移除使用者、cookie、請求內容與標頭,並丟掉 console 紀錄', () => {
    const event = {
      type: undefined,
      user: { id: 'u1', email: 'a@b.c' },
      request: { url: '/api/user/state', cookies: { s: 'x' }, data: '{"amount":1}', headers: { cookie: 'x' }, env: { A: '1' } },
      breadcrumbs: [{ category: 'console', message: '淨資產 123' }, { category: 'navigation' }],
    } as unknown as ErrorEvent;
    const out = scrubEvent(event);
    expect(out.user).toBeUndefined();
    expect(out.request).toEqual({ url: '/api/user/state' });
    expect(out.breadcrumbs?.map(b => b.category)).toEqual(['navigation']);
  });

  it('資料庫錯誤訊息移除 SQL 參數(可能含財務資料)', () => {
    const event = {
      type: undefined,
      exception: { values: [{ type: 'Error', value: 'Failed query: update "app_state" set "data" = $1\nparams: {"amount":1234567},u1' }] },
    } as unknown as ErrorEvent;
    expect(scrubEvent(event).exception!.values![0].value).toBe('Failed query: update "app_state" set "data" = $1\nparams: [已移除]');
  });

  it('console 紀錄不送', () => {
    expect(keepBreadcrumb({ category: 'console' })).toBe(false);
    expect(keepBreadcrumb({ category: 'fetch' })).toBe(true);
  });

  it('預設關閉所有可能含財務資料的收集;沒有 DSN 時停用;不收效能追蹤', () => {
    const o = baseSentryOptions();
    expect(o.enabled).toBe(false); // 測試環境沒有 DSN、也不是 production
    expect(o.tracesSampleRate).toBe(0);
    expect(o.dataCollection).toMatchObject({
      userInfo: false, cookies: false, httpHeaders: false, httpBodies: [],
      stackFrameVariables: false, databaseQueryData: false,
    });
  });

  it('不送工作階段(使用狀態)紀錄,只保留錯誤回報需要的整合', () => {
    const o = baseSentryOptions();
    expect(typeof o.integrations).toBe('function');
    const defaults = [{ name: 'BrowserSession' }, { name: 'Breadcrumbs' }, { name: 'GlobalHandlers' }];
    const kept = (o.integrations as (i: typeof defaults) => typeof defaults)(defaults);
    expect(kept.map(i => i.name)).toEqual(['Breadcrumbs', 'GlobalHandlers']);
  });
});
