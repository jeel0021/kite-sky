import type { Metadata, Viewport } from 'next';
import { Mukta, Rozha_One } from 'next/font/google';
import './globals.css';

const body = Mukta({ weight: ['400', '600', '800'], subsets: ['latin', 'devanagari'], variable: '--body', display: 'swap' });
const title = Rozha_One({ weight: '400', subsets: ['latin', 'devanagari'], variable: '--title', display: 'swap' });

export const metadata: Metadata = { title: 'Manjha Sky', description: 'A 3D rooftop kite-fighting game. Cross lines, cut kites.', manifest: '/manifest.json', icons: { icon: '/icon.webp' }, appleWebApp: { capable: true, title: 'Manjha Sky', statusBarStyle: 'black-translucent' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, viewportFit: 'cover', themeColor: '#101a2e' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${body.variable} ${title.variable}`}><body>{children}</body></html>;
}
