import { describe, it, expect, vi, afterEach } from 'vitest';
import { apiUrl, apiFetch, apiTry, ApiError } from './apiClient';

const mockFetch = (status: number, body: unknown) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body === undefined ? 'not json' : JSON.stringify(body), { status })));

afterEach(() => vi.unstubAllGlobals());

describe('apiUrl', () => {
  it('編碼參數並略過空值', () => {
    expect(apiUrl('/api/quote', { symbols: '2330.TW,^TWII', x: undefined, y: null })).toBe('/api/quote?symbols=2330.TW%2C%5ETWII');
    expect(apiUrl('/api/a')).toBe('/api/a');
    expect(apiUrl('/api/a', {})).toBe('/api/a');
  });
});

describe('apiFetch', () => {
  it('成功回傳 JSON', async () => {
    mockFetch(200, { ok: 1 });
    await expect(apiFetch('/api/a')).resolves.toEqual({ ok: 1 });
  });
  it('json 參數送出 JSON body 與 Content-Type', async () => {
    mockFetch(200, {});
    await apiFetch('/api/a', { method: 'POST', json: { a: 1 } });
    const [, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(init.body).toBe('{"a":1}');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
  });
  it('錯誤訊息支援兩種格式', async () => {
    mockFetch(400, { error: '寄送失敗' });
    await expect(apiFetch('/api/a')).rejects.toMatchObject({ message: '寄送失敗', status: 400 });
    mockFetch(500, { error: { message: '資料庫錯誤' } });
    await expect(apiFetch('/api/a')).rejects.toMatchObject({ message: '資料庫錯誤', status: 500 });
    mockFetch(502, undefined);
    await expect(apiFetch('/api/a')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('apiTry', () => {
  it('失敗回傳 null', async () => {
    mockFetch(500, {});
    await expect(apiTry('/api/a')).resolves.toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('network'); }));
    await expect(apiTry('/api/a')).resolves.toBeNull();
  });
});
