import { describe, it, expect } from 'vitest';
import { forEachWithConcurrency, mapWithConcurrency } from './concurrency';

describe('forEachWithConcurrency', () => {
  it('同時執行數不超過上限,且每個項目都處理到', async () => {
    let running = 0, peak = 0;
    const done: number[] = [];
    await forEachWithConcurrency([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      running++; peak = Math.max(peak, running);
      await new Promise(r => setTimeout(r, 5));
      done.push(n);
      running--;
    });
    expect(peak).toBeLessThanOrEqual(3);
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('單一項目拋錯不影響其他項目(錯誤由呼叫端自行處理)', async () => {
    const done: number[] = [];
    await expect(forEachWithConcurrency([1, 2, 3], 2, async (n) => {
      if (n === 2) throw new Error('x');
      done.push(n);
    })).rejects.toThrow('x');
    expect(done.sort()).toEqual([1, 3]);
  });
});

describe('forEachWithConcurrency shouldStop', () => {
  it('時間預算用完時不再開始新項目,並回報未處理數', async () => {
    const done: number[] = [];
    let stop = false;
    const r = await forEachWithConcurrency([1, 2, 3, 4, 5, 6], 2, async (n) => {
      done.push(n);
      if (n === 2) stop = true;
    }, { shouldStop: () => stop });
    // 1、2 開始後觸發停止;已在處理的會做完,之後不再開始新的
    expect(done.length).toBeLessThan(6);
    expect(r.notStarted).toBe(6 - done.length);
  });

  it('未設定 shouldStop 時全部處理,notStarted 為 0', async () => {
    const r = await forEachWithConcurrency([1, 2, 3], 2, async () => {});
    expect(r.notStarted).toBe(0);
  });
});

describe('mapWithConcurrency', () => {
  it('保持順序且不超過並行上限', async () => {
    let running = 0, peak = 0;
    const out = await mapWithConcurrency([5, 1, 3, 2], 2, async n => {
      running++; peak = Math.max(peak, running);
      await new Promise(r => setTimeout(r, n));
      running--;
      return n * 10;
    });
    expect(out).toEqual([50, 10, 30, 20]);
    expect(peak).toBe(2);
  });
});
