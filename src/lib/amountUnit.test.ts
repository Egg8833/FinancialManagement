import { describe, it, expect } from 'vitest';
import {
  yuanToUnitText, unitTextToYuan, sanitizeAmountText, amountHint, largeAmountConfirmText, plainAmount, suspectYuanInWan,
} from './amountUnit';

describe('amountUnit', () => {
  it('元 ↔ 萬 換算', () => {
    expect(yuanToUnitText('9800000', '萬')).toBe('980');
    expect(yuanToUnitText('32000', '萬')).toBe('3.2');
    expect(yuanToUnitText('8000', '萬')).toBe('0.8');
    expect(yuanToUnitText('', '萬')).toBe('');
    expect(unitTextToYuan('3.2', '萬')).toBe('32000');
    expect(unitTextToYuan('1,250', '萬')).toBe('12500000');
    expect(unitTextToYuan('35000', '元')).toBe('35000');
    expect(unitTextToYuan('', '萬')).toBe('');
    expect(unitTextToYuan('.', '萬')).toBe('');
  });

  it('過濾非數字字元、只留一個小數點', () => {
    expect(sanitizeAmountText('1a2.3.4')).toBe('12.34');
    expect(sanitizeAmountText('-5-')).toBe('-5');
  });

  it('換算提示', () => {
    expect(amountHint('9800000', '萬')).toBe('= NT$9,800,000');
    expect(amountHint('35000', '元')).toBe('= 3.5 萬');
    expect(amountHint('500', '元')).toBe('');
    expect(amountHint('', '萬')).toBe('');
  });

  it('白話金額與大額確認', () => {
    expect(plainAmount(500_000_000)).toBe('5 億');
    expect(plainAmount(12_500_000)).toBe('1,250 萬');
    expect(plainAmount(3500)).toBe('3,500 元');
    expect(largeAmountConfirmText(99_999_999)).toBeNull();
    expect(largeAmountConfirmText(500_000_000)).toContain('NT$500,000,000（5 億元）');
  });

  it('在「萬」輸入像是元的數字時提示', () => {
    expect(suspectYuanInWan('50000', '萬')).toBe(50000);
    expect(suspectYuanInWan('50,000', '萬')).toBe(50000);
    expect(suspectYuanInWan('3.5', '萬')).toBeNull();
    expect(suspectYuanInWan('50000', '元')).toBeNull();
  });
});
