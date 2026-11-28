import type { Metadata, Viewport } from 'next';
import {
  Plus_Jakarta_Sans,
  JetBrains_Mono,
  Space_Grotesk,
  Syne
} from 'next/font/google';
import './globals.css';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { CelestialCanvas } from '@/components/ui/CelestialCanvas';
import { SplashScreen } from '@/components/ui/SplashScreen';
import { PwaRegister } from '@/components/pwa/PwaRegister';
import { SettingsProvider } from '@/components/providers/SettingsProvider';
import { ScrollToTopButton } from '@/components/ui/ScrollToTopButton';

const fontJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap'
});

const fontMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap'
});

const fontSpace = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-space',
  display: 'swap'
});

const fontSyne = Syne({
  subsets: ['latin'],
  weight: ['700', '800'],
  variable: '--font-syne',
  display: 'swap'
});

export const metadata: Metadata = {
  title: 'NimePulse - Anime Release Intelligence & Live Schedule',
  description:
    'Next-generation personal anime release intelligence platform with live broadcast countdowns, honest certainty telemetry, and automated synchronization.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NimePulse'
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/logo-icon.png', sizes: '512x512', type: 'image/png' }
    ],
    shortcut: '/favicon-32x32.png',
    apple: '/apple-touch-icon.png'
  }
};

export const viewport: Viewport = {
  themeColor: '#050608',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover'
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`dark ${fontJakarta.variable} ${fontMono.variable} ${fontSpace.variable} ${fontSyne.variable}`}
    >
      <body className="bg-background text-foreground antialiased min-h-screen flex flex-col selection:bg-indigo-600 selection:text-white relative overflow-x-hidden">
        <SettingsProvider>
          {/* PWA & Service Worker Mobile Native Handler */}
          <PwaRegister />

          {/* Splash loading screen for initial session entry */}
          <SplashScreen />

          {/* Dynamic Celestial Particle Canvas in background */}
          <CelestialCanvas />

          {/* Ambient Multi-Hue Aurora Layers (static CSS gradients, zero repaint cost) */}
          <div
            className="fixed inset-0 pointer-events-none z-0"
            aria-hidden="true"
            style={{
              background:
                'radial-gradient(ellipse 65% 32% at 50% 0%, rgba(99, 102, 241, 0.14), rgba(6, 182, 212, 0.06) 55%, transparent 100%), radial-gradient(circle at 88% 85%, rgba(244, 63, 94, 0.08), transparent 45%), radial-gradient(circle at 12% 75%, rgba(139, 92, 246, 0.07), transparent 45%)'
            }}
          />

          {/* Navigation Bar */}
          <Navbar />

          {/* Main Application Container (with mobile bottom bar clearance) */}
          <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 pb-24 md:pb-8 relative z-10">
            {children}
          </main>

          {/* Floating Back-to-Top Control */}
          <ScrollToTopButton />

          {/* Footer */}
          <Footer />
        </SettingsProvider>
      </body>
    </html>
  );
}
