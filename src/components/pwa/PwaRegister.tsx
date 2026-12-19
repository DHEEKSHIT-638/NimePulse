'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PwaRegister() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    // 1. Register Service Worker for mobile caching and background push notifications
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          console.log('[PWA] Service Worker registered with scope:', reg.scope);
        })
        .catch((err) => {
          console.warn('[PWA] Service Worker registration failed:', err);
        });
    }

    // Request persistent browser storage so OS doesn't evict local library under storage pressure
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }

    // 2. Listen for mobile PWA install prompt (Android Chrome, Samsung Internet, etc.)
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);

      // Check if user dismissed banner recently
      const dismissed = localStorage.getItem('nimepulse_pwa_dismissed');
      if (!dismissed) {
        setShowInstallBanner(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    // 3. Listen for appinstalled
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setShowInstallBanner(false);
      setDeferredPrompt(null);
      console.log('[PWA] NimePulse was installed on device!');
    };

    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setShowInstallBanner(false);
    }
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setShowInstallBanner(false);
    localStorage.setItem('nimepulse_pwa_dismissed', 'true');
  };

  useEffect(() => {
    const visible = showInstallBanner && !isInstalled;
    if (visible) {
      document.documentElement.setAttribute('data-pwa-banner', 'true');
    } else {
      document.documentElement.removeAttribute('data-pwa-banner');
    }
    return () => {
      document.documentElement.removeAttribute('data-pwa-banner');
    };
  }, [showInstallBanner, isInstalled]);

  if (!showInstallBanner || isInstalled) return null;

  return (
    <div className="md:hidden fixed bottom-[76px] left-3 right-3 z-50 p-3.5 rounded-2xl bg-[#090C16]/95 border border-cyan-500/30 backdrop-blur-2xl shadow-2xl shadow-cyan-950/60 animate-slide-up">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/icon-192x192.png"
            alt="NimePulse App"
            className="w-10 h-10 rounded-xl object-contain border border-white/10 shrink-0 shadow-md"
          />
          <div className="min-w-0 flex-1">
            <h4 className="text-xs font-syne font-bold text-white truncate flex items-center gap-1.5">
              <span>Install NimePulse App</span>
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-cyan-950 text-cyan-300 font-mono-numbers">
                APK/PWA
              </span>
            </h4>
            <p className="text-[11px] text-slate-400 font-space truncate">
              Get live episode notifications on your mobile device
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleInstallClick}
            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 text-white text-xs font-space font-semibold flex items-center gap-1 shadow-md shadow-indigo-600/30 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Install</span>
          </button>
          <button
            onClick={handleDismiss}
            className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
