import type { MetadataRoute } from 'next';
import { resolveSiteUrl, SITE_INFO, zhDateToISO } from '../lib/siteInfo';

/**
 * 只列出不登入也有內容的頁面。
 * lastModified 只給確定知道修改日的法律頁(Google 只採信準確的日期,介紹頁不填)。
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = resolveSiteUrl(process.env);
  return [
    { url: `${base}/` },
    { url: `${base}/privacy`, lastModified: zhDateToISO(SITE_INFO.privacyUpdatedDate) },
    { url: `${base}/terms`, lastModified: zhDateToISO(SITE_INFO.effectiveDate) },
  ];
}
