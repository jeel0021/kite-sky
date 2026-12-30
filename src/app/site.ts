// What search engines and link previews are told. Set NEXT_PUBLIC_SITE_URL when the game gets its own domain.
import type { Metadata } from 'next';
import { KITES, MANJHAS, TERRACES } from '@/game/data';

export const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kite-sky-rho.vercel.app').replace(/\/$/, '');
export const NAME = 'Manjha Sky';
export const TITLE = 'Manjha Sky: free 3D kite fighting game online (Patang Baazi)';
export const ABOUT = `Play Manjha Sky free in your browser: a 3D Indian kite fighting game for Uttarayan. Cut kites online with up to 10 players on ${TERRACES.length} rooftops. No download.`;
/** The guide in each language, and its address. */
export const GUIDES = { en: '/how-to-play', hi: '/hi', gu: '/gu' } as const;
const languages = { ...GUIDES, 'x-default': GUIDES.en };

export const picture = { url: '/og.webp', width: 1200, height: 630, alt: 'Manjha Sky, a 3D kite fighting game on Indian rooftops', type: 'image/webp' };
export function meta(path: string, title: string, description: string, locale = 'en_IN'): Metadata {
  return {
    title: { absolute: title }, description,
    alternates: { canonical: path, languages: Object.values(GUIDES).some((g) => g === path) ? languages : undefined },
    openGraph: { type: 'website', siteName: NAME, url: path, title, description, locale, images: [picture] },
    twitter: { card: 'summary_large_image', title, description, images: [picture.url] },
  };
}

export const gameData = {
  '@context': 'https://schema.org', '@type': ['VideoGame', 'WebApplication'], '@id': `${SITE}/#game`, name: NAME, alternateName: ['Manjha Sky Patang Game', 'मांझा स्काई', 'માંજા સ્કાય'],
  url: SITE, description: ABOUT, image: `${SITE}/og.webp`, genre: ['Kite fighting', 'Arcade', 'Multiplayer'], applicationCategory: 'GameApplication',
  gamePlatform: ['Web browser', 'Android', 'iPhone', 'Windows', 'macOS', 'Linux'], operatingSystem: 'Any', browserRequirements: 'Requires JavaScript and WebGL 2', inLanguage: ['en', 'hi', 'gu'],
  playMode: ['SinglePlayer', 'MultiPlayer'], numberOfPlayers: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 10 }, isAccessibleForFree: true, offers: { '@type': 'Offer', price: 0, priceCurrency: 'INR' },
};
export const siteData = { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${SITE}/#site`, name: NAME, url: SITE, inLanguage: ['en', 'hi', 'gu'] };
export const counts = { terraces: TERRACES.length, kites: KITES.length, manjhas: MANJHAS.length, cities: [...new Set(TERRACES.map((t) => t.city))] };
/** Safe inside a script tag. */
export const ld = (data: unknown) => ({ __html: JSON.stringify(data).replace(/</g, '\\u003c') });
