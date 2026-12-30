import type { Metadata, Viewport } from 'next';
import { Mukta, Rozha_One } from 'next/font/google';
import { ABOUT, NAME, SITE, TITLE } from './site';
import './globals.css';

const body = Mukta({ weight: ['400', '600', '800'], subsets: ['latin', 'devanagari'], variable: '--body', display: 'swap' });
const title = Rozha_One({ weight: '400', subsets: ['latin', 'devanagari'], variable: '--title', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE), applicationName: NAME, title: { default: TITLE, template: `%s | ${NAME}` }, description: ABOUT, category: 'games', manifest: '/manifest.json',
  keywords: ['kite game', 'kite fighting game', 'patang game', 'patang baazi', 'Uttarayan game', 'Makar Sankranti game', 'kai po che game', 'pench', 'manjha', 'online multiplayer browser game', 'पतंग गेम', 'પતંગ ગેમ'],
  icons: { icon: '/icon.webp', apple: '/icon.webp' }, appleWebApp: { capable: true, title: NAME, statusBarStyle: 'black-translucent' }, formatDetection: { telephone: false },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } },
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION, other: process.env.BING_SITE_VERIFICATION ? { 'msvalidate.01': process.env.BING_SITE_VERIFICATION } : undefined },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, viewportFit: 'cover', themeColor: '#101a2e' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${body.variable} ${title.variable}`}><body>{children}</body></html>;
}
