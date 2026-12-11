import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchDetail } from './useSnapshotDetails';

const status = (code: number, body: unknown = {}) =>
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status: code })));

afterEach(() => vi.unstubAllGlobals());

describe('fetchDetail', () => {
  it('伺服器暫時出錯(500、429)不會被記成「沒有細項」,下次再開會重新查', async () => {
    const detail = { stocks: [] };
    status(500);
    expect(await fetchDetail('s1')).toBeNull();
    status(200, { data: { id: 's1', detail } });
    expect(await fetchDetail('s1')).toEqual(detail);
  });

  it('已刪除(404)會記住,不重複查詢', async () => {
    status(404);
    expect(await fetchDetail('s2')).toBeNull();
    status(200, { data: { id: 's2', detail: { stocks: [] } } });
    expect(await fetchDetail('s2')).toBeNull();
  });
});
