import { describe, it, expect } from 'vitest';
import { toHistoryPoints } from './historyUtils';

describe('toHistoryPoints', () => {
  it('優先使用還原收盤價,並略過收盤價為 null 的交易日', () => {
    expect(toHistoryPoints([
      { date: new Date('2026-11-02T01:00:00Z'), close: 104.1, adjclose: 103.9 },
      { date: new Date('2026-11-03T01:00:00Z'), close: 100.6, adjclose: null },
      { date: new Date('2026-12-01T01:00:00Z'), close: null, adjclose: null },
    ])).toEqual([
      { date: '2026-11-02', close: 103.9 },
      { date: '2026-11-03', close: 100.6 },
    ]);
  });

  it('空陣列回空陣列', () => {
    expect(toHistoryPoints([])).toEqual([]);
  });
});
