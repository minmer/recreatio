/**
 * 2026-12-26 — WO MAN IN EINER WELT STAND (documentation/COGITA-WORLDS.md, 4b „Coming back leads to the same place"): der Ausschnitt der
 * Karte je Welt, in diesem Tab (`sessionStorage`, `recreatio:cogita:camera:<baza>`) — nur Zahlen, kein Name. Er gilt, wenn die Karte über
 * ihre eigene Adresse aufgeht (`#/workspace/learn/<baza>/swiat[/<widok>]`) und die Adresse nichts Bestimmtes nennt: ein Turm, eine Aufgabe
 * (`?go=`) führen selbst. Geschrieben wird erst, wenn die Karte geht oder der Tab verschwindet, nie beim Bewegen
 * (`worldmap/map3d/MapStage.tsx`). Rein bis auf den Speicher; geprüft in `scripts/app-worlds-map-check.mjs`.
 */

import { readWorldTrail } from '../../ui/stage/stageModel';
import { readCam, type SharedCam } from '../follow/followModel';
import { goOf, waitingGo } from '../learnNext/worldGo';

export interface CameraSlot {
  readonly key: string;
  /** Der Widok der Adresse ('' — der gewöhnliche): der Ausschnitt eines anderen gilt hier nicht. */
  readonly view: string;
  /** Die Karte darf dort aufgehen, wo man zuletzt stand. */
  readonly starts: boolean;
}

/** Welcher Platz zu einer Adresse gehört — `null`: keine Welt im Arbeitsbereich (eine Seite, eine Klasse, eine Vorschau). */
export function cameraSlot(hash: string): CameraSlot | null {
  const [path = ''] = hash.split('?');
  const m = /^#\/workspace\/learn\/([^/]+)\/swiat(?:\/(.*))?$/.exec(path);
  if (m === null) return null;
  const { view, focus } = readWorldTrail((m[2] ?? '').split('/').filter((x) => x !== ''));
  return { key: `recreatio:cogita:camera:${m[1]!.toLowerCase()}`, view: view ?? '', starts: focus === null && goOf(hash) === null && waitingGo() === null };
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
/** Ein gesperrter Speicher ist kein Fehler: dann beginnt die Karte wie immer. */
const tab = (): Store | null => { try { return typeof window === 'undefined' ? null : window.sessionStorage; } catch { return null; } };

export function keptCamera(slot: CameraSlot | null, store: Store | null = tab()): SharedCam | null {
  if (slot === null || !slot.starts || store === null) return null;
  try {
    const had = JSON.parse(store.getItem(slot.key) ?? 'null') as { view?: unknown; cam?: unknown } | null;
    return had !== null && had.view === slot.view ? readCam(had.cam) : null;
  } catch { return null; }
}

export function keepCamera(slot: CameraSlot | null, cam: SharedCam | null, store: Store | null = tab()): void {
  if (slot === null || cam === null || store === null) return;
  try { store.setItem(slot.key, JSON.stringify({ view: slot.view, cam })); } catch { /* voll oder gesperrt: dann eben nicht */ }
}
