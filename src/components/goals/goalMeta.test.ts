import { describe, it, expect } from 'vitest';
import { daysUntil } from './goalMeta';

describe('daysUntil', () => {
  it('以日曆天計算,與現在幾點無關', () => {
    expect(daysUntil('2026-12-12', '2026-12-11')).toBe(1);
    expect(daysUntil('2026-12-11', '2026-12-11')).toBe(0);
    expect(daysUntil('2026-12-10', '2026-12-11')).toBe(-1);
  });
});
