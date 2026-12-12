import { describe, it, expect } from 'vitest';
import { analyticsUrl } from './analytics';

describe('analyticsUrl', () => {
  it('只留路徑:去掉查詢參數與 #', () => {
    expect(analyticsUrl('https://x.app/stocks?tab=dividend&symbol=2330.TW#a')).toBe('https://x.app/stocks');
  });

  it('介紹頁(網址同為「/」)記成 /welcome,和 app 首頁分開統計', () => {
    expect(analyticsUrl('https://x.app/', { landing: true })).toBe('https://x.app/welcome');
    expect(analyticsUrl('https://x.app/?utm_source=line', { landing: true })).toBe('https://x.app/welcome');
    expect(analyticsUrl('https://x.app/')).toBe('https://x.app/');
  });

  it('網址無法解析:不送出', () => {
    expect(analyticsUrl('not a url')).toBeNull();
  });
});

describe('analyticsEnabled', () => {
  it('只有 Vercel 正式部署才啟用', async () => {
    const { analyticsEnabled } = await import('./analytics');
    expect(analyticsEnabled({ VERCEL_ENV: 'production' })).toBe(true);
    expect(analyticsEnabled({ VERCEL_ENV: 'preview' })).toBe(false);
    expect(analyticsEnabled({})).toBe(false);
  });
});
