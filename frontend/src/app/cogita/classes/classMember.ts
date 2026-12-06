/**
 * 2026-12-06 — LERNT DIESES KONTO IN EINER KLASSE? Ein Merkzeichen je Konto und Gerät, damit die Wache über allen Seiten
 * (`ClassSessions.tsx` `ClassSessionWatch`, in `App.tsx`) nur dort geladen wird, wo sie etwas zu tun hat — nicht für jedes Konto
 * mit dem ganzen Cogita-Teil. Gesetzt von der Seite der Klasse, der Nauka einer Baza mit Klasse (`CogitaHome`) und der Wache selbst
 * (sie nimmt es weg, wenn das Konto in keiner Klasse mehr lernt); die kleine Werkstatt braucht es nicht (sie ist immer eine Klasse).
 */

const KEY = (accountId: string) => `recreatio:class-member:${accountId.toLowerCase()}`;
const EVENT = 'recreatio:class-member';

export function isClassMember(accountId: string): boolean {
  try { return localStorage.getItem(KEY(accountId)) === '1'; } catch { return false; }
}

export function markClassMember(accountId: string, member: boolean): void {
  if (isClassMember(accountId) === member) return;
  try { if (member) localStorage.setItem(KEY(accountId), '1'); else localStorage.removeItem(KEY(accountId)); } catch { /* nur jetzt */ }
  window.dispatchEvent(new Event(EVENT));
}

/** Hört auf das Merkzeichen (gesetzt in diesem Tab oder einem anderen). */
export function onClassMember(listener: () => void): () => void {
  const storage = (e: StorageEvent) => { if (e.key === null || e.key.startsWith('recreatio:class-member:')) listener(); };
  window.addEventListener(EVENT, listener);
  window.addEventListener('storage', storage);
  return () => { window.removeEventListener(EVENT, listener); window.removeEventListener('storage', storage); };
}
