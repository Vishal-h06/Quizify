import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { applyThemeToDocument } from '../lib/themes';
import { useAuth } from './AuthContext';
import type { AppearanceMode, ColorThemeId, UserSettings } from '../types/game';

const STORAGE_KEY = 'qm_user_settings_v1';

const DEFAULT_SETTINGS: UserSettings = {
  soundEnabled: true,
  vibrationEnabled: true,
  appearance: 'dark',
  colorTheme: 'forest',
};

function readLocalSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface ThemeContextValue {
  settings: UserSettings;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  setAppearance: (appearance: AppearanceMode) => Promise<void>;
  setColorTheme: (colorTheme: ColorThemeId) => Promise<void>;
  toggleSound: () => Promise<void>;
  toggleVibration: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { profile, saveUserSettings } = useAuth();
  const [settings, setSettings] = useState<UserSettings>(readLocalSettings);

  // Sync from Firestore profile when signed in
  useEffect(() => {
    if (profile?.settings) {
      setSettings(profile.settings);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(profile.settings));
      } catch {
        // ignore
      }
    }
  }, [profile?.settings]);

  // Apply to <html> + listen for OS scheme changes in 'system' mode
  useEffect(() => {
    applyThemeToDocument(settings.appearance, settings.colorTheme);
    if (settings.appearance !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyThemeToDocument('system', settings.colorTheme);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [settings.appearance, settings.colorTheme]);

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      const next: UserSettings = { ...settings, ...patch };
      setSettings(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      await saveUserSettings(next).catch((err) => {
        console.error('Could not persist settings to Firestore:', err);
      });
    },
    [settings, saveUserSettings],
  );

  const setAppearance = useCallback((appearance: AppearanceMode) => updateSettings({ appearance }), [updateSettings]);
  const setColorTheme = useCallback((colorTheme: ColorThemeId) => updateSettings({ colorTheme }), [updateSettings]);
  const toggleSound = useCallback(() => updateSettings({ soundEnabled: !settings.soundEnabled }), [settings.soundEnabled, updateSettings]);
  const toggleVibration = useCallback(
    () => updateSettings({ vibrationEnabled: !settings.vibrationEnabled }),
    [settings.vibrationEnabled, updateSettings],
  );

  return (
    <ThemeContext.Provider
      value={{
        settings,
        updateSettings,
        setAppearance,
        setColorTheme,
        toggleSound,
        toggleVibration,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
