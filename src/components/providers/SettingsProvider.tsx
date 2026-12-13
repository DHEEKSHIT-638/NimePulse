'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { UserSettings } from '@/lib/types/library';
import { TitleLanguagePreference } from '@/lib/types/anime';
import { AuthModal, AuthUserSummary } from '@/components/auth/AuthModal';
import { replaceAllRecentSearches } from '@/lib/domain/searchHistory';
import { getClientCached, invalidateClientCache, setClientCached } from '@/lib/cache/clientDataCache';
import { useIsomorphicLayoutEffect } from '@/lib/hooks/useIsomorphicLayoutEffect';

export type StorageDurabilityMode = 'cloud-kv' | 'serverless-tmp' | 'local-disk';

interface SettingsContextValue {
  settings: UserSettings | null;
  titleLanguage: TitleLanguagePreference;
  timezone: string;
  isLoaded: boolean;
  authUser: AuthUserSummary | null;
  shareId: string;
  storageMode: StorageDurabilityMode;
  refreshSettings: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<UserSettings | null>;
  openAuthModal: (mode?: 'login' | 'register') => void;
  logout: () => Promise<void>;
}

const DEFAULT_FALLBACK_TIMEZONE = 'UTC';

const SettingsContext = createContext<SettingsContextValue>({
  settings: null,
  titleLanguage: 'english',
  timezone: DEFAULT_FALLBACK_TIMEZONE,
  isLoaded: false,
  authUser: null,
  shareId: '',
  storageMode: 'local-disk',
  refreshSettings: async () => {},
  refreshAuth: async () => {},
  updateSettings: async () => null,
  openAuthModal: () => {},
  logout: async () => {}
});

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUserSummary | null>(null);
  const [shareId, setShareId] = useState<string>('');
  const [storageMode, setStorageMode] = useState<StorageDurabilityMode>('local-disk');
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const authEpochRef = useRef(0);

  const refreshAuth = useCallback(async () => {
    const requestEpoch = authEpochRef.current;
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      // Never let a stale pre-login /api/auth/me response overwrite a newer login/logout state
      if (requestEpoch !== authEpochRef.current) return;
      setAuthUser(data.user || null);
      if (data.shareId) setShareId(data.shareId);
      if (data.storageMode) setStorageMode(data.storageMode);
      setClientCached('ctx:auth', {
        user: data.user || null,
        shareId: data.shareId || '',
        storageMode: data.storageMode || 'local-disk'
      });
      if (data.authenticated && Array.isArray(data.searchHistory) && data.searchHistory.length > 0) {
        replaceAllRecentSearches(data.searchHistory);
      }
    } catch {
      // Ignore background auth check error
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.settings) {
        setSettings(data.settings);
        setClientCached('ctx:settings', data.settings);
      }
    } catch {
      // Ignore background fetch error
    } finally {
      setIsLoaded(true);
    }
  }, []);

  // Hydrate cached settings & session summary before first paint so timezone/account UI doesn't flash
  useIsomorphicLayoutEffect(() => {
    const cachedSettings = getClientCached<UserSettings>('ctx:settings', 10 * 60 * 1000);
    if (cachedSettings) {
      setSettings(cachedSettings);
      setIsLoaded(true);
    }
    const cachedAuth = getClientCached<{
      user: AuthUserSummary | null;
      shareId: string;
      storageMode: StorageDurabilityMode;
    }>('ctx:auth', 5 * 60 * 1000);
    if (cachedAuth) {
      setAuthUser(cachedAuth.user);
      if (cachedAuth.shareId) setShareId(cachedAuth.shareId);
      if (cachedAuth.storageMode) setStorageMode(cachedAuth.storageMode);
    }
  }, []);

  useEffect(() => {
    void Promise.all([refreshSettings(), refreshAuth()]);
  }, [refreshSettings, refreshAuth]);

  const updateSettings = useCallback(async (patch: Partial<UserSettings>): Promise<UserSettings | null> => {
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.settings) {
        setSettings(data.settings);
        window.dispatchEvent(new CustomEvent('nimepulse:settings-changed', { detail: data.settings }));
        return data.settings as UserSettings;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const openAuthModal = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setIsAuthOpen(true);
  }, []);

  const logout = useCallback(async () => {
    authEpochRef.current += 1;
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setAuthUser(null);
      invalidateClientCache('ctx:');
      await Promise.all([refreshAuth(), refreshSettings()]);
      window.dispatchEvent(new CustomEvent('nimepulse:refresh'));
    } catch {
      // Ignore
    }
  }, [refreshAuth, refreshSettings]);

  const titleLanguage: TitleLanguagePreference = settings?.titleLanguage || 'english';
  const timezone = settings?.preferredTimezone || DEFAULT_FALLBACK_TIMEZONE;

  return (
    <SettingsContext.Provider
      value={{
        settings,
        titleLanguage,
        timezone,
        isLoaded,
        authUser,
        shareId,
        storageMode,
        refreshSettings,
        refreshAuth,
        updateSettings,
        openAuthModal,
        logout
      }}
    >
      {children}
      <AuthModal
        isOpen={isAuthOpen}
        initialMode={authMode}
        onClose={() => setIsAuthOpen(false)}
        onSuccess={({ user, storageMode: nextMode }) => {
          authEpochRef.current += 1;
          setAuthUser(user);
          setShareId(user.shareId);
          setStorageMode(nextMode);
          setClientCached('ctx:auth', {
            user,
            shareId: user.shareId,
            storageMode: nextMode
          });
          refreshSettings();
          void refreshAuth();
        }}
      />
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  return useContext(SettingsContext);
}
