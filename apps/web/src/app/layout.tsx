import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const arabic = localFont({
  src: [
    { path: './fonts/plex-arabic-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/plex-arabic-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/plex-arabic-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/plex-arabic-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-plex-arabic',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});

const latin = localFont({
  src: [
    { path: './fonts/plex-latin-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/plex-latin-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/plex-latin-600.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-plex-latin',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});

const mono = localFont({
  src: [
    { path: './fonts/plex-mono-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/plex-mono-500.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-plex-mono',
  display: 'swap',
  fallback: ['ui-monospace', 'monospace'],
});

export const metadata: Metadata = {
  title: 'مطعم الدار',
  description: 'منيو المطعم على طاولتك',
};

export const viewport: Viewport = {
  themeColor: '#f5f4f3',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${arabic.variable} ${latin.variable} ${mono.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
