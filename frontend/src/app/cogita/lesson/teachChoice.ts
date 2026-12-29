/**
 * 2026-11-26 — „PROWADZĘ / UCZĘ SIĘ" ALS EIN STAND je Baza: das Menü der Karte, die Leiste über ihr, die Pfade der Karte
 * (`useShownWorld`, Modus "lesson" oder "self") und die Listen der Geschichten (`story/storyMode.ts`) lesen und setzen denselben.
 * 2026-12-26 — ein eigenes, kleines Modul: wer nur liest, ob geleitet wird, lädt die Werkzeuge der Klasse nicht mit.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { useSyncExternalStore } from 'react';

const MODE = (libraryId: string) => `recreatio:cogita:teach:${libraryId}`;
const teachNow = new Map<string, 'lead' | 'learn'>();
const teachListeners = new Set<() => void>();
const kept = (slot: string): string | null => { try { return localStorage.getItem(slot); } catch { return null; } };
const teachOf = (libraryId: string): 'lead' | 'learn' => teachNow.get(libraryId) ?? (kept(MODE(libraryId)) === 'lead' ? 'lead' : 'learn');

export function setTeachChoice(libraryId: string, m: 'lead' | 'learn'): void {
  teachNow.set(libraryId, m);
  try { localStorage.setItem(MODE(libraryId), m); } catch { /* nur jetzt */ }
  for (const l of teachListeners) l();
}

export function useTeachChoice(libraryId: string): 'lead' | 'learn' {
  return useSyncExternalStore((l) => { teachListeners.add(l); return () => { teachListeners.delete(l); }; }, () => teachOf(libraryId), () => teachOf(libraryId));
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  teachNow.clear();
});
