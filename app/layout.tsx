import '@fontsource-variable/nunito/wght.css';
import '@fontsource-variable/fraunces/full.css';
import './globals.css';
import { ThemeBootScript } from '@/components/theme/boot-script';
import type { Metadata, Viewport } from 'next';
import { APP_NAME, APP_TAGLINE } from '@/lib/constants';
export const metadata: Metadata = { title: APP_NAME, description: APP_TAGLINE,
  metadataBase: new URL('https://campusquest-id.vercel.app'),
  openGraph: { title: APP_NAME, description: APP_TAGLINE, images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Mochi waving beside an open passport full of stamps' }] },
  twitter: { card: 'summary_large_image', images: ['/og.png'] },
  manifest: '/manifest.webmanifest', icons: { icon: [{ url: '/favicon.ico', sizes: 'any' }, { url: '/icons/icon-32.png', sizes: '32x32', type: 'image/png' }, { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }], shortcut: '/favicon.ico', apple: '/icons/apple-touch-icon.png' }, appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: 'default' } };
export const viewport: Viewport = { themeColor: '#1A64B0' };
export default function RootLayout({ children }: { children: React.ReactNode }) { return (<html lang="en" suppressHydrationWarning><head><ThemeBootScript /></head><body>{children}</body></html>); }
