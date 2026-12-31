import type { Metadata, Viewport } from 'next';
import { Geist, Mukta, Rozha_One } from 'next/font/google';
import { ABOUT, NAME, SITE, TITLE } from './site';
import './globals.css';

// Only what the first screen shows is fetched ahead. Hindi letters come when a page has them.
const body = Mukta({ weight: ['400', '500', '600'], variable: '--body', display: 'swap', preload: false });
const ui = Geist({ subsets: ['latin'], variable: '--ui', display: 'swap' });
const title = Rozha_One({ weight: '400', subsets: ['latin'], variable: '--title', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE), applicationName: NAME, title: { default: TITLE, template: `%s | ${NAME}` }, description: ABOUT, category: 'games', manifest: '/manifest.json',
  keywords: ['kite game', 'kite fighting game', 'patang game', 'patang baazi', 'Uttarayan game', 'Makar Sankranti game', 'kai po che game', 'pench', 'manjha', 'online multiplayer browser game', 'पतंग गेम', 'પતંગ ગેમ'],
  icons: { icon: '/icon.webp', apple: '/icon.webp' }, appleWebApp: { capable: true, title: NAME, statusBarStyle: 'black-translucent' }, formatDetection: { telephone: false },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 } },
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION, other: process.env.BING_SITE_VERIFICATION ? { 'msvalidate.01': process.env.BING_SITE_VERIFICATION } : undefined },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#09090b' };

// Runs before anything else, in words even an old browser understands. There the game itself could not say why it does not start.
const tooOld = `try{new Function('a','a??={};class B{static{}}');if(!window.WebGL2RenderingContext||!CSS.supports('translate','0'))throw 0}catch(e){document.getElementById('old').removeAttribute('hidden')}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${ui.variable} ${body.variable} ${title.variable}`}><body>{children}
    <div id="old" hidden>This browser is too old for Kite Sky. / यह ब्राउज़र पुराना है। / આ બ્રાઉઝર જૂનું છે. <a href="https://play.google.com/store/apps/details?id=com.android.chrome">Update Chrome</a></div>
    <script dangerouslySetInnerHTML={{ __html: tooOld }} />
  </body></html>;
}
