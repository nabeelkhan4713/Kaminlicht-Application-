/**
 * Tiny i18n store. `t(key)` returns the string for the active language, falling
 * back to English. `useT()` re-renders a component when the language changes.
 * The choice is persisted per-device and defaults to the phone's locale.
 */
import { useSyncExternalStore } from 'react';
import { I18nManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { LANGUAGES, Lang, translations, fallback, RTL_LANGS } from './translations';

export function isRTL(lang: Lang): boolean {
  return RTL_LANGS.includes(lang);
}

const STORAGE_KEY = 'glowfire.language';
const SUPPORTED = LANGUAGES.map((l) => l.code) as Lang[];

let current: Lang = 'en';
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function deviceDefault(): Lang {
  try {
    for (const loc of getLocales()) {
      const code = loc.languageCode?.toLowerCase();
      if (code && SUPPORTED.includes(code as Lang)) return code as Lang;
    }
  } catch {
    // ignore — fall back to English
  }
  return 'en';
}

/** Load the saved language (or device default) once at startup. */
export async function initLanguage() {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved && SUPPORTED.includes(saved as Lang)) {
      current = saved as Lang;
    } else {
      current = deviceDefault();
    }
  } catch {
    current = deviceDefault();
  }
  // Apply text direction for the saved language at startup (before first render).
  try {
    I18nManager.allowRTL(true);
    I18nManager.forceRTL(isRTL(current));
  } catch {
    // ignore — RTL just won't flip
  }
  emit();
}

export function getLanguage(): Lang {
  return current;
}

/**
 * Switch language. Returns true when the text direction changed (to/from RTL) — the
 * caller should ask the user to restart the app so every screen re-lays-out mirrored.
 */
export async function setLanguage(lang: Lang): Promise<boolean> {
  if (!SUPPORTED.includes(lang) || lang === current) return false;
  const directionChanged = isRTL(lang) !== I18nManager.isRTL;
  current = lang;
  emit();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore persistence failure — in-memory choice still applies
  }
  if (directionChanged) {
    try {
      I18nManager.allowRTL(true);
      I18nManager.forceRTL(isRTL(lang));
    } catch {
      // ignore
    }
  }
  return directionChanged;
}

export function t(key: string): string {
  return translations[current]?.[key] ?? fallback[key] ?? key;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Hook: returns a bound `t` and the active language; re-renders on change. */
export function useT() {
  const lang = useSyncExternalStore(subscribe, getLanguage, getLanguage);
  return { t, lang };
}

export { LANGUAGES };
export type { Lang };
