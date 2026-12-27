import 'expo-sqlite/localStorage/install';

import { useSyncExternalStore } from 'react';

/**
 * Whether the Steppa Wrapped card was dismissed from Today, for a year. Once it is, Today leaves it
 * out and Profile shows a small one instead, until Wrapped closes (January 2). Kept per year, so
 * next December's card comes back.
 */
const KEY = 'steppa:wrapped-dismissed';
const listeners = new Set<() => void>();

function read(): number | null {
  try {
    const saved = Number(localStorage.getItem(KEY));
    return Number.isFinite(saved) && saved > 0 ? saved : null;
  } catch {
    return null;
  }
}

let dismissed = read();

export function dismissWrapped(year: number) {
  dismissed = year;
  try {
    localStorage.setItem(KEY, String(year));
  } catch {}
  listeners.forEach((l) => l());
}

/** True once this year's Wrapped card has been dismissed from Today; it updates both screens at once. */
export function useWrappedDismissed(year: number | null): boolean {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => dismissed
  );
  return year !== null && value === year;
}
