'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { UserSettings } from '@/lib/types/library';
import { TitleLanguagePreference } from '@/lib/types/anime';

interface SettingsContextValue {
  settings: UserSettings | null;
  titleLanguage: TitleLanguagePreference;
  timezone: string;
  isLoaded: boolean;
  refreshSettings: () => Promise<void>;
  updateSettings: (patch: Partial<UserSettings>) => Promise<UserSettings | null>;
}

const DEFAULT_FALLBACK_TIMEZONE = 'UTC';

const SettingsContext = createContext<SettingsContextValue>({
  settings: null,
  titleLanguage: 'english',
  timezone: DEFAULT_FALLBACK_TIMEZONE,
  isLoaded: false,
  refreshSettings: async () => {},
  updateSettings: async () => null
});

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  const refreshSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.settings) {
        setSettings(data.settings);
      }
    } catch {
      // Ignore background fetch error
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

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

  const titleLanguage: TitleLanguagePreference = settings?.titleLanguage || 'english';
  const timezone = settings?.preferredTimezone || DEFAULT_FALLBACK_TIMEZONE;

  return (
    <SettingsContext.Provider
      value={{
        settings,
        titleLanguage,
        timezone,
        isLoaded,
        refreshSettings,
        updateSettings
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  return useContext(SettingsContext);
}
