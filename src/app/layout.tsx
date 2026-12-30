import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Manjha Sky', description: 'A 3D rooftop kite-fighting game. Cross lines, cut kites.', manifest: '/manifest.json', icons: { icon: '/icon.webp' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, viewportFit: 'cover', themeColor: '#2a1650' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
