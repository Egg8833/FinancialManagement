import type { MetadataRoute } from 'next';
import { resolveSiteUrl } from '../lib/siteInfo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${resolveSiteUrl(process.env)}/sitemap.xml`,
  };
}
