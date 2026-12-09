import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../server/marketGuard', () => ({ guardMarketRequest: vi.fn(async () => null) }));
vi.mock('../../../server/yahoo', () => ({ yf: { chart: vi.fn() } }));

import { GET } from './route';
import { yf } from '../../../server/yahoo';

const chart = vi.mocked(yf.chart as (...args: unknown[]) => Promise<unknown>);
let n = 0;
// 每個測試用不同代號,避免伺服器端記憶體快取互相影響
const req = () => new Request(`http://localhost/api/history?symbol=T${++n}.TW&period1=2026-11-01&period2=2026-12-01`);

beforeEach(() => { chart.mockReset(); });

describe('GET /api/history', () => {
  it('成功時允許瀏覽器短暫快取(private),切換頁面不必重查', async () => {
    chart.mockResolvedValue({ quotes: [{ date: new Date('2026-11-03'), close: 100 }] });
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=300');
  });

  it('伺服器快取命中時同樣帶快取標頭', async () => {
    chart.mockResolvedValue({ quotes: [{ date: new Date('2026-11-03'), close: 100 }] });
    const url = `http://localhost/api/history?symbol=HIT.TW&period1=2026-11-01&period2=2026-12-01`;
    await GET(new Request(url));
    const res = await GET(new Request(url));
    expect(chart).toHaveBeenCalledTimes(1);
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=300');
  });

  it('查詢失敗不快取', async () => {
    chart.mockRejectedValue(new Error('down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await GET(req());
    expect(res.status).toBe(500);
    expect(res.headers.get('Cache-Control')).toBeNull();
  });
});
