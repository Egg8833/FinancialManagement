import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../../../db/client', () => ({ getDb: vi.fn() }));
vi.mock('../../../../server/reportEngine', () => ({ computeUserSnapshot: vi.fn(), prefetchAllQuotes: vi.fn() }));
vi.mock('../../../../server/dailySnapshot', () => ({ runDailySnapshot: vi.fn() }));

import { GET } from './route';
import { runDailySnapshot } from '../../../../server/dailySnapshot';

const originalSecret = process.env.CRON_SECRET;

beforeEach(() => {
  vi.mocked(runDailySnapshot).mockReset();
  vi.mocked(runDailySnapshot).mockResolvedValue({
    date: '2026-12-02', processed: 0, created: 0, skippedExisting: 0, skippedEmpty: 0, notProcessed: 0, failures: [],
  });
});

afterEach(() => {
  if (originalSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = originalSecret;
});

const req = (auth?: string) => {
  const headers = new Headers();
  if (auth !== undefined) headers.set('authorization', auth);
  return new Request('http://localhost/api/cron/daily-snapshot', { headers });
};

describe('GET /api/cron/daily-snapshot', () => {
  it('CRON_SECRET 未設定時回 500 且不執行', async () => {
    delete process.env.CRON_SECRET;
    const res = await GET(req('Bearer undefined'));
    expect(res.status).toBe(500);
    expect(runDailySnapshot).not.toHaveBeenCalled();
  });

  it('secret 錯誤回 401 且不執行', async () => {
    process.env.CRON_SECRET = 's3cret';
    const res = await GET(req('Bearer wrong'));
    expect(res.status).toBe(401);
    expect(runDailySnapshot).not.toHaveBeenCalled();
  });

  it('secret 正確時執行並回傳摘要', async () => {
    process.env.CRON_SECRET = 's3cret';
    const res = await GET(req('Bearer s3cret'));
    expect(res.status).toBe(200);
    expect(runDailySnapshot).toHaveBeenCalledTimes(1);
    expect((await res.json()).date).toBe('2026-12-02');
  });
});
