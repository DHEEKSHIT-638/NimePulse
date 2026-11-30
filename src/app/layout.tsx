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
import { AppUpdatePrompt } from '@/components/pwa/AppUpdatePrompt';
import { SettingsProvider } from '@/components/providers/SettingsProvider';
import { ScrollToTopButton } from '@/components/ui/ScrollToTopButton';
import { getSiteUrl, safeJsonLd } from '@/lib/seo/siteUrl';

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

const siteUrl = getSiteUrl();
const googleVerification = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: 'NimePulse',
  category: 'entertainment',
  keywords: [
    'NimePulse',
    'Nime Pulse',
    'anime tracker',
    'live anime tracker',
    'anime release schedule',
    'anime episode countdown',
    'weekly anime airing calendar',
    'when does next episode air',
    'anime broadcast time converter',
    'seasonal anime release tracker',
    'anime watchlist manager',
    'anime prequel sequel OVA guide'
  ],
  title: {
    default: 'NimePulse — Live Anime Tracker, Release Schedule & Episode Countdowns',
    template: '%s | NimePulse'
  },
  description:
    'NimePulse is a live anime tracker and release intelligence dashboard. Track weekly anime broadcast schedules in your local timezone, episode countdowns, confirmed totals, and franchise seasons.',
  manifest: '/manifest.json',
  ...(googleVerification ? { verification: { google: googleVerification } } : {}),
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
      'max-video-preview': -1
    }
  },
  openGraph: {
    type: 'website',
    siteName: 'NimePulse',
    title: 'NimePulse — Live Anime Tracker & Release Schedule',
    description:
      'Live anime broadcast radar, accurate episode countdowns in your local timezone, and personal watchlist tracking.',
    images: [{ url: '/logo-icon.png', width: 512, height: 512, alt: 'NimePulse Logo' }]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'NimePulse — Live Anime Tracker & Release Schedule',
    description:
      'Live anime broadcast radar, honest certainty states, and persistent watchlist tracking.',
    images: ['/logo-icon.png']
  },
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: safeJsonLd({
              '@context': 'https://schema.org',
              '@graph': [
                {
                  '@type': 'WebSite',
                  name: 'NimePulse',
                  alternateName: ['Nime Pulse', 'NimePulse Anime Tracker', 'NimePulse Schedule'],
                  url: siteUrl,
                  description:
                    'Live anime tracker, broadcast release schedule, and accurate episode countdowns in your local timezone.',
                  potentialAction: {
                    '@type': 'SearchAction',
                    target: {
                      '@type': 'EntryPoint',
                      urlTemplate: `${siteUrl}/explore?q={search_term_string}`
                    },
                    'query-input': 'required name=search_term_string'
                  }
                },
                {
                  '@type': 'SoftwareApplication',
                  name: 'NimePulse',
                  applicationCategory: 'EntertainmentApplication',
                  operatingSystem: 'Web, Android',
                  url: siteUrl,
                  offers: {
                    '@type': 'Offer',
                    price: '0',
                    priceCurrency: 'USD'
                  },
                  description:
                    'Real-time anime tracker with JST-to-local schedule conversion, episode countdown timers, delay alerts, and full franchise relations.'
                }
              ]
            })
          }}
        />
        <SettingsProvider>
          {/* PWA & Service Worker Mobile Native Handler */}
          <PwaRegister />

          {/* Cross-Platform Release & APK Update Prompt */}
          <AppUpdatePrompt />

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
