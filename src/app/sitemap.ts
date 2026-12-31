import type { MetadataRoute } from 'next';
import { GUIDES, SITE } from './site';

export default function sitemap(): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(Object.entries(GUIDES).map(([l, path]) => [l, SITE + path]));
  return [{ url: SITE, images: [`${SITE}/og.webp`] }, ...Object.values(GUIDES).map((path) => ({ url: SITE + path, alternates: { languages } })), { url: `${SITE}/sounds` }, { url: `${SITE}/privacy` }];
}
