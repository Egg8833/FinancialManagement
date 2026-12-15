import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockQuote = vi.fn();

vi.mock('yahoo-finance2', () => ({
  default: class YahooFinance {
    get quote() {
      return mockQuote;
    }
  },
}));

vi.mock('./twse-names', () => ({
  getStockNameMap: vi.fn().mockResolvedValue(new Map([['2330', '台積電']])),
}));

// 新鮮期限固定 60 秒,測試結果不受執行當下是否開盤影響
vi.mock('./quoteFreshness', () => ({ OPEN_TTL_MS: 60_000, quoteTtlMs: () => 60_000 }));

import { getQuotes } from './quoteService';

beforeEach(() => {
  mockQuote.mockReset();
  vi.useRealTimers();
});

describe('getQuotes', () => {
  it('回傳 yahoo-finance2 的報價,台股代號用中文簡稱覆蓋 shortName', async () => {
    mockQuote.mockResolvedValue({
      '2330.TW': { regularMarketPrice: 600, regularMarketChangePercent: 1.2, currency: 'TWD', shortName: 'TSMC' },
    });
    const { data, stale } = await getQuotes(['2330.TW']);
    expect(stale).toBe(false);
    expect(data['2330.TW']).toEqual({ price: 600, changePercent: 1.2, currency: 'TWD', shortName: '台積電' });
  });

  it('標示是不是 ETF 或基金(Yahoo 沒給類型時省略)', async () => {
    mockQuote.mockResolvedValue({
      VOO: { regularMarketPrice: 600, currency: 'USD', quoteType: 'ETF' },
      NVDA: { regularMarketPrice: 180, currency: 'USD', quoteType: 'EQUITY' },
      XYZ: { regularMarketPrice: 1, currency: 'USD' },
    });
    const { data } = await getQuotes(['VOO', 'NVDA', 'XYZ']);
    expect(data.VOO.isFund).toBe(true);
    expect(data.NVDA.isFund).toBe(false);
    expect(data.XYZ).not.toHaveProperty('isFund');
  });

  it('60 秒內重複查同一組 symbols 會用快取,不再呼叫 yahoo-finance2', async () => {
    mockQuote.mockResolvedValue({
      AAPL: { regularMarketPrice: 200, regularMarketChangePercent: 0.5, currency: 'USD', shortName: 'Apple' },
    });
    await getQuotes(['AAPL']);
    await getQuotes(['AAPL']);
    expect(mockQuote).toHaveBeenCalledTimes(1);
  });

  it('查詢失敗但有舊快取時,回傳舊資料並標記 stale', async () => {
    vi.useFakeTimers();
    mockQuote.mockResolvedValueOnce({
      MSFT: { regularMarketPrice: 300, regularMarketChangePercent: 0, currency: 'USD' },
    });
    await getQuotes(['MSFT']);
    vi.advanceTimersByTime(61_000);
    mockQuote.mockRejectedValueOnce(new Error('network down'));
    const { data, stale } = await getQuotes(['MSFT']);
    expect(stale).toBe(true);
    expect(data.MSFT.price).toBe(300);
    vi.useRealTimers();
  });

  it('沒有有效價格的代號不回傳(前端改以成本計),且短時間內不重查', async () => {
    mockQuote.mockResolvedValue({
      DEAD: { regularMarketChangePercent: 0, currency: 'USD' },
      ZERO: { regularMarketPrice: 0, regularMarketChangePercent: 0, currency: 'USD' },
      GOOD: { regularMarketPrice: 10, regularMarketChangePercent: 0, currency: 'USD' },
    });
    const { data } = await getQuotes(['DEAD', 'ZERO', 'GOOD']);
    expect(Object.keys(data)).toEqual(['GOOD']);
    await getQuotes(['DEAD', 'ZERO']);
    expect(mockQuote).toHaveBeenCalledTimes(1);
  });

  it('Yahoo 這次漏回某一檔時,沿用一天內的上次報價(市值才不會跳回成本),並標記 stale', async () => {
    vi.useFakeTimers();
    mockQuote.mockResolvedValueOnce({ FLAKY: { regularMarketPrice: 50, regularMarketChangePercent: 0, currency: 'USD' } });
    await getQuotes(['FLAKY']);
    vi.advanceTimersByTime(61_000);
    mockQuote.mockResolvedValue({});
    for (let i = 0; i < 2; i++) {
      const { data, stale } = await getQuotes(['FLAKY']);
      expect(data.FLAKY?.price).toBe(50);
      expect(stale).toBe(true);
    }
    vi.useRealTimers();
  });

  it('每個代號各自快取:不同組合只查尚未快取的代號', async () => {
    mockQuote.mockImplementation(async (syms: string[]) =>
      Object.fromEntries(syms.map(s => [s, { regularMarketPrice: 1, regularMarketChangePercent: 0, currency: 'USD' }])));
    await getQuotes(['AAA', 'BBB']);
    const { data } = await getQuotes(['BBB', 'CCC']);
    expect(Object.keys(data).sort()).toEqual(['BBB', 'CCC']);
    expect(mockQuote).toHaveBeenCalledTimes(2);
    expect(mockQuote.mock.calls[1][0]).toEqual(['CCC']);
  });

  it('同一代號同時查詢只打一次', async () => {
    mockQuote.mockImplementation(async (syms: string[]) =>
      Object.fromEntries(syms.map(s => [s, { regularMarketPrice: 2, regularMarketChangePercent: 0, currency: 'USD' }])));
    const [a, b] = await Promise.all([getQuotes(['DDD']), getQuotes(['DDD'])]);
    expect(a.data.DDD.price).toBe(2);
    expect(b.data.DDD.price).toBe(2);
    expect(mockQuote).toHaveBeenCalledTimes(1);
  });

  it('查詢失敗且無快取時,把錯誤往外丟', async () => {
    mockQuote.mockRejectedValue(new Error('boom'));
    await expect(getQuotes(['NFLX'])).rejects.toThrow('boom');
  });
});
