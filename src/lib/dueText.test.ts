import { describe, it, expect } from 'vitest';
import { dueText } from './dueText';

describe('dueText', () => {
  it('未到期、當天、逾期各有說法', () => {
    expect(dueText(3)).toBe('將於 3 天後到期');
    expect(dueText(0)).toBe('今天到期');
    expect(dueText(-3)).toBe('已逾期 3 天');
  });
});
