import 'expo-sqlite/localStorage/install';

import { showdown } from '@/components/wrapped/themes/showdown';
import type { WrappedTheme, WrappedThemeKey } from '@/components/wrapped/themes/types';

export type { WrappedTheme, WrappedThemeKey } from '@/components/wrapped/themes/types';

/** The looks Wrapped comes in, in the picker's order. Just Showdown for now; the picker handles more. */
export const WRAPPED_THEMES: WrappedTheme[] = [showdown];

export const themeOf = (key: WrappedThemeKey) => WRAPPED_THEMES.find((t) => t.key === key)!;

/** Every theme's fonts at once: the picker shows them side by side. */
export const WRAPPED_FONTS: Record<string, number> = Object.assign({}, ...WRAPPED_THEMES.map((t) => t.fonts));

const KEY = 'steppa:wrapped-theme';

/** The look picked last time, or null before the first pick. */
export function readWrappedTheme(): WrappedThemeKey | null {
  try {
    const saved = localStorage.getItem(KEY);
    return WRAPPED_THEMES.some((t) => t.key === saved) ? (saved as WrappedThemeKey) : null;
  } catch {
    return null;
  }
}

export function saveWrappedTheme(key: WrappedThemeKey) {
  try {
    localStorage.setItem(KEY, key);
  } catch {}
}
