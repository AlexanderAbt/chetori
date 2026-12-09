import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

/**
 * Tastenkürzel im Browser (am Laptop lernt es sich mit Enter und 1 bis 4 schneller).
 * Auf dem Handy ohne Wirkung. Solange ein Eingabefeld den Fokus hat, kommen Tasten hier nicht
 * an (das Feld behält sie): Enter im Feld läuft über dessen `onSubmitEditing`.
 */
export function useKeys(handlers: Record<string, (() => void) | undefined>, active = true): void {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    if (Platform.OS !== 'web' || !active) return undefined;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (typing && e.key !== 'Escape') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const handler = ref.current[e.key === ' ' ? 'Space' : e.key];
      if (!handler) return;
      e.preventDefault();
      handler();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}
