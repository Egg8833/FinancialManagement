import type { MetadataRoute } from 'next';
import { PUBLIC_TOOLS } from '../lib/publicTools';
import { resolveSiteUrl } from '../lib/siteInfo';

/** 只列出不登入也有內容的頁面 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = resolveSiteUrl(process.env);
  return ['/', ...PUBLIC_TOOLS.map(t => t.href), '/privacy', '/terms'].map(path => ({ url: `${base}${path}` }));
}
