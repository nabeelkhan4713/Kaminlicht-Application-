/**
 * App theme. Two palettes — a dark "ember" look and a warm off-white light look —
 * selected by a persisted mode: 'system' (follow the device, default), 'light' or
 * 'dark'. useTheme() returns the active palette and re-renders on change.
 *
 * Screens build their StyleSheet from the palette via a makeStyles(c) factory, so
 * every colour comes from here and both modes stay consistent.
 */
import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Scheme = 'light' | 'dark';
export type ThemeMode = 'system' | 'light' | 'dark';

export interface Palette {
  scheme: Scheme;
  bg: string;
  card: string;
  cardAlt: string;      // raised rows, inputs, pills
  hero: string;         // firebox panel behind the flame
  accent: string;
  accentText: string;   // text/icon on top of accent
  accentSoft: string;   // tinted accent background (selected states, avatar)
  text: string;
  textSoft: string;
  textMuted: string;
  textFaint: string;
  border: string;
  divider: string;
  switchTrack: string;
  knob: string;
  danger: string;
  dangerBorder: string;
  offline: string;
  chev: string;
  backdrop: string;
}

const dark: Palette = {
  scheme: 'dark',
  bg: '#0b0806',
  card: '#161210',
  cardAlt: '#241d19',
  hero: '#120d0a',
  accent: '#f97316',
  accentText: '#ffffff',
  accentSoft: '#3a2213',
  text: '#ffffff',
  textSoft: '#e7d9cf',
  textMuted: '#8a7f78',
  textFaint: '#6b6058',
  border: 'rgba(255,255,255,0.06)',
  divider: 'rgba(255,255,255,0.06)',
  switchTrack: '#3a322d',
  knob: '#ffffff',
  danger: '#f87171',
  dangerBorder: '#dc2626',
  offline: '#fca5a5',
  chev: 'rgba(255,255,255,0.25)',
  backdrop: 'rgba(0,0,0,0.6)',
};

const light: Palette = {
  scheme: 'light',
  bg: '#f2f3f5',          // neutral light grey page
  card: '#ffffff',        // clean white cards
  cardAlt: '#eceef1',     // light grey rows / inputs / pills
  hero: '#e6e8eb',        // light neutral firebox
  accent: '#ea580c',
  accentText: '#ffffff',
  accentSoft: '#fff1e6',  // soft orange tint (selected / avatar)
  text: '#17181b',        // near-black, neutral
  textSoft: '#3a3c42',
  textMuted: '#6b7280',   // neutral grey
  textFaint: '#9aa0a8',
  border: 'rgba(0,0,0,0.09)',
  divider: 'rgba(0,0,0,0.07)',
  switchTrack: '#d3d6db',
  knob: '#ffffff',
  danger: '#dc2626',
  dangerBorder: '#dc2626',
  offline: '#dc2626',
  chev: 'rgba(0,0,0,0.26)',
  backdrop: 'rgba(0,0,0,0.4)',
};

const STORAGE_KEY = 'glowfire.theme';

let mode: ThemeMode = 'system';
let systemScheme: Scheme = (Appearance.getColorScheme() as Scheme) ?? 'dark';
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function effectiveScheme(): Scheme {
  return mode === 'system' ? systemScheme : mode;
}

// React to OS light/dark changes while in 'system' mode.
Appearance.addChangeListener(({ colorScheme }) => {
  systemScheme = (colorScheme as Scheme) ?? 'dark';
  if (mode === 'system') emit();
});

/** Load the saved theme mode once at startup. */
export async function initTheme() {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') mode = saved;
  } catch {
    // ignore — keep default 'system'
  }
  emit();
}

export function getThemeMode(): ThemeMode {
  return mode;
}

export async function setThemeMode(next: ThemeMode) {
  if (next === mode) return;
  mode = next;
  emit();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, next);
  } catch {
    // ignore persistence failure
  }
}

function getPalette(): Palette {
  return effectiveScheme() === 'light' ? light : dark;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Hook: the active palette. Re-renders when the mode or OS scheme changes. */
export function useTheme(): Palette {
  return useSyncExternalStore(subscribe, getPalette, getPalette);
}

/** Hook: the current mode ('system' | 'light' | 'dark') for the settings picker. */
export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribe, getThemeMode, getThemeMode);
}
