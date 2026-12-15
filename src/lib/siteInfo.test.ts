import { describe, it, expect } from 'vitest';
import { resolveSiteUrl, zhDateToISO, SITE_INFO } from './siteInfo';

describe('resolveSiteUrl', () => {
  it('優先用自訂網址(去掉結尾斜線),其次 Vercel 正式網域,最後本機', () => {
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: 'https://a.tw/', VERCEL_PROJECT_PRODUCTION_URL: 'b.vercel.app' })).toBe('https://a.tw');
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'b.vercel.app' })).toBe('https://b.vercel.app');
    expect(resolveSiteUrl({})).toBe('http://localhost:3000');
  });
});

describe('zhDateToISO', () => {
  it('中文日期轉成 YYYY-MM-DD,月日補零;格式不符回傳 undefined', () => {
    expect(zhDateToISO('2026 年 12 月 8 日')).toBe('2026-12-08');
    expect(zhDateToISO('2027年1月15日')).toBe('2027-01-15');
    expect(zhDateToISO('2026/12/08')).toBeUndefined();
  });

  it('SITE_INFO 的日期都能轉換(改日期時格式寫錯,sitemap 會少掉 lastModified)', () => {
    expect(zhDateToISO(SITE_INFO.effectiveDate)).toBeDefined();
    expect(zhDateToISO(SITE_INFO.privacyUpdatedDate)).toBeDefined();
  });
});
