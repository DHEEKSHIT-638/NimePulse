import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { CelestialCanvas } from '@/components/ui/CelestialCanvas';
import { SplashScreen } from '@/components/ui/SplashScreen';

export const metadata: Metadata = {
  title: 'NimePulse - Anime Release Intelligence & Live Schedule',
  description:
    'Next-generation personal anime release intelligence platform with live broadcast countdowns, honest certainty telemetry, and automated synchronization.',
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

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-background text-foreground antialiased min-h-screen flex flex-col selection:bg-indigo-600 selection:text-white relative overflow-x-hidden">
        {/* Splash loading screen for initial session entry */}
        <SplashScreen />

        {/* Dynamic Celestial Particle Canvas in background */}
        <CelestialCanvas />

        {/* Ambient Top Aurora Gradient Glow */}
        <div className="fixed top-0 left-1/2 -translate-x-1/2 w-[800px] h-[250px] bg-gradient-to-b from-indigo-600/10 via-cyan-500/5 to-transparent blur-3xl pointer-events-none z-0" />

        {/* Navigation Bar */}
        <Navbar />

        {/* Main Application Container */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 relative z-10">
          {children}
        </main>

        {/* Footer */}
        <Footer />
      </body>
    </html>
  );
}
