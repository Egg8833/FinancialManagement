import type { MetadataRoute } from 'next';
import { resolveSiteUrl } from '../lib/siteInfo';

/** 只列出不登入也有內容的頁面 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = resolveSiteUrl(process.env);
  return ['/', '/privacy', '/terms'].map(path => ({ url: `${base}${path}` }));
}
