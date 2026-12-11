import { describe, it, expect } from 'vitest';
import { resolveSiteUrl } from './siteInfo';

describe('resolveSiteUrl', () => {
  it('優先用自訂網址(去掉結尾斜線),其次 Vercel 正式網域,最後本機', () => {
    expect(resolveSiteUrl({ NEXT_PUBLIC_SITE_URL: 'https://a.tw/', VERCEL_PROJECT_PRODUCTION_URL: 'b.vercel.app' })).toBe('https://a.tw');
    expect(resolveSiteUrl({ VERCEL_PROJECT_PRODUCTION_URL: 'b.vercel.app' })).toBe('https://b.vercel.app');
    expect(resolveSiteUrl({})).toBe('http://localhost:3000');
  });
});
