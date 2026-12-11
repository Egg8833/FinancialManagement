import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const LISTED = 'https://openapi.twse.com.tw/v1/opendata/t187ap03_L';
const DAILY = 'https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL';

/** 每個測試重新載入模組,清掉記憶體快取 */
async function load() {
  vi.resetModules();
  return import('./twse-names');
}

const payloads: Record<string, unknown> = {
  [LISTED]: [{ 公司代號: '2330', 公司簡稱: '台積電' }],
  [DAILY]: [
    { Code: '0050', Name: '元大台灣50' },
    { Code: '700001', Name: '某某權證' },
  ],
};
let down: boolean;
const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
  if (down) throw new Error('network');
  return new Response(JSON.stringify(payloads[url] ?? []));
});

beforeEach(() => {
  down = false;
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('getStockNameMap', () => {
  it('涵蓋上市、上櫃股票與上櫃 ETF,不收權證', async () => {
    const map = await (await load()).getStockNameMap();
    expect(map.get('2330')).toBe('台積電');
    expect(map.get('0050')).toBe('元大台灣50');
    expect(map.get('6488')).toBe('環球晶');
    expect(map.get('00679B')).toBe('元大美債20年');
    expect(map.has('700001')).toBe(false);
  });

  it('不即時連線櫃買中心(正式站的海外主機連不上,會讓報價卡到逾時);證交所停機時上櫃名稱照常', async () => {
    down = true;
    const map = await (await load()).getStockNameMap();
    expect(map.get('6488')).toBe('環球晶');
    expect(fetchMock.mock.calls.some(([url]) => url.includes('tpex'))).toBe(false);
  });

  it('上櫃轉上市後,以證交所的最新名稱為準', async () => {
    payloads[LISTED] = [{ 公司代號: '2330', 公司簡稱: '台積電' }, { 公司代號: '6488', 公司簡稱: '新名稱' }];
    const map = await (await load()).getStockNameMap();
    payloads[LISTED] = [{ 公司代號: '2330', 公司簡稱: '台積電' }];
    expect(map.get('6488')).toBe('新名稱');
  });

  it('每個請求都有逾時,不會拖住報價', async () => {
    await (await load()).getStockNameMap();
    expect(fetchMock.mock.calls.length).toBeGreaterThan(0);
    for (const [, init] of fetchMock.mock.calls) expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('過期後重抓失敗時沿用舊名單', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T00:00:00Z'));
    const { getStockNameMap } = await load();
    await getStockNameMap();
    vi.setSystemTime(new Date('2026-12-03T00:00:00Z'));
    down = true;
    expect((await getStockNameMap()).get('2330')).toBe('台積電');
  });

  it('第一次就失敗時不把空名單當成有效快取,幾分鐘後會再試', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T00:00:00Z'));
    const { getStockNameMap } = await load();
    down = true;
    expect((await getStockNameMap()).has('2330')).toBe(false);
    down = false;
    vi.setSystemTime(new Date('2026-12-01T00:06:00Z'));
    expect((await getStockNameMap()).get('2330')).toBe('台積電');
  });
});
