import { describe, it, expect, vi, afterEach } from 'vitest';
import { lookupSymbolName } from './useNameLookup';

const respond = (routes: Record<string, unknown>) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  const hit = Object.entries(routes).find(([path]) => url.startsWith(path));
  return hit ? Response.json(hit[1]) : new Response('{}', { status: 500 });
}));

afterEach(() => vi.unstubAllGlobals());

describe('lookupSymbolName', () => {
  it('台股有中文名稱就用中文名稱', async () => {
    respond({ '/api/twse-name': { name: '台積電' }, '/api/quote': { '2330.TW': { shortName: 'TSMC' } } });
    expect(await lookupSymbolName('2330.TW')).toBe('台積電');
  });

  it('中文名單查無此檔時,改用報價的名稱', async () => {
    respond({ '/api/twse-name': { name: null }, '/api/quote': { '9999.TWO': { shortName: 'SOME CO' } } });
    expect(await lookupSymbolName('9999.TWO')).toBe('SOME CO');
  });

  it('兩邊都沒有名稱時回傳空字串;查詢失敗回傳 null(之後可再試)', async () => {
    respond({ '/api/quote': {} });
    expect(await lookupSymbolName('XXXX')).toBe('');
    respond({});
    expect(await lookupSymbolName('XXXX')).toBeNull();
  });
});
