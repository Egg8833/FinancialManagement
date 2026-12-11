import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../server/marketGuard', () => ({ guardMarketRequest: vi.fn(async () => null) }));
vi.mock('../../../server/dividendHistory', () => ({ fetchDividendHistory: vi.fn() }));

import { GET } from './route';
import { fetchDividendHistory } from '../../../server/dividendHistory';

let n = 0;
const req = () => new Request(`http://localhost/api/dividends?symbol=D${++n}.TW&from=2025-01-01`);

beforeEach(() => { vi.mocked(fetchDividendHistory).mockReset(); });

describe('GET /api/dividends', () => {
  it('成功時允許瀏覽器快取一小時(private)', async () => {
    vi.mocked(fetchDividendHistory).mockResolvedValue([{ date: '2025-07-01', dividendPerShare: 1 }]);
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=3600');
  });

  it('查詢失敗不快取', async () => {
    vi.mocked(fetchDividendHistory).mockRejectedValue(new Error('down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await GET(req());
    expect(res.status).toBe(500);
    expect(res.headers.get('Cache-Control')).toBeNull();
  });
});

describe('上游失敗時的備援', () => {
  it('有過期的舊資料就回傳舊資料,不回 500,也不讓瀏覽器快取', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T00:00:00Z'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = req();
    vi.mocked(fetchDividendHistory).mockResolvedValueOnce([{ date: '2025-07-01', dividendPerShare: 1 }]);
    const first = await (await GET(r)).json();
    vi.setSystemTime(new Date('2026-12-03T00:00:00Z'));
    vi.mocked(fetchDividendHistory).mockRejectedValueOnce(new Error('down'));
    const res = await GET(new Request(r.url));
    vi.useRealTimers();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(first);
    expect(res.headers.get('Cache-Control')).toBeNull();
  });
});
