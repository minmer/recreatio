/**
 * 2026-12-13 (U) — WAS IM ARBEITSRAUM AUFGEKLAPPT IST (Eigentümer: „beim ersten Mal das Erste offen, später das zuletzt geöffnete") —
 * rein, ohne React. Jede Liste eines Reiters (Phasen, Material, Methoden, Heft, Ergebnis, Auftrag) ist eine Gruppe von Klappen; die
 * zuletzt aufgeklappte jeder Gruppe steht in einer EIGENEN kleinen Stelle des Lernenden, nie in `worksheet:<id>` (die bleibt der Stand
 * des Lösens — ein Aufklappen beginnt keinen Weg):
 * <code>
 *   wsopen:<arkusz>           step = der zuletzt offene Reiter, visited = [die zuletzt geöffnete Aufgabe]
 *   wsopen:<arkusz>:<gruppe>  step = die zuletzt aufgeklappte Klappe der Gruppe (`phase:<id>`, `res:<id>`, …)
 * </code>
 * Je Schlüssel eine Stelle: zwei Geräte führt `mergePosition` zusammen (die jüngere gilt), nie wird ein ganzer Satz geschrieben, und
 * die Stellen wachsen nicht. Ohne Konto stehen dieselben Stellen im `localStorage` des Geräts, im Vortrag und in der Vorschau nur im
 * Fenster.
 */

import { mergePosition, type FlowPosition } from '../../learn';

/** Die Stelle einer Gruppe (ohne `group`: Reiter und Aufgabe). `ws`: der bleibende Name des Arkusz (sonst seine Kennung) — so findet
 *  ein neu eingespielter Arkusz seine Klappen wieder. */
export const OPEN_POSITION = (ws: string, group?: string): string => (group === undefined ? `wsopen:${ws}` : `wsopen:${ws}:${group}`);

export interface OpenAt {
  /** Die zuletzt aufgeklappte Klappe (bzw. der zuletzt offene Reiter). */
  readonly key: string;
  /** Nur in der Stelle ohne Gruppe: die zuletzt geöffnete Aufgabe. */
  readonly task: string | null;
  readonly at: number;
}

export function openPosition(ws: string, group: string | undefined, key: string, at: number, task: string | null = null): FlowPosition {
  return { flow: OPEN_POSITION(ws, group), step: key, visited: task === null ? [] : [task], at: Math.round(at) };
}

export function readOpen(pos: FlowPosition | undefined): OpenAt | null {
  if (pos === undefined || pos.step === '') return null;
  return { key: pos.step, task: pos.visited[0] ?? null, at: pos.at };
}

/**
 * Was beim Öffnen einer Gruppe aufgeklappt ist: die zuletzt aufgeklappte, wenn es sie noch gibt — sonst (das erste Mal) `first`, sonst
 * die erste. Immer höchstens eine.
 */
export function initialOpen(keys: readonly string[], remembered: string | null, first: string | null): string | null {
  if (remembered !== null && keys.includes(remembered)) return remembered;
  if (first !== null && keys.includes(first)) return first;
  return keys[0] ?? null;
}

/** Der Speicher der Klappen eines Arbeitsraums (Lernender, Gerät oder Fenster). */
export interface OpenStore {
  get(group?: string): OpenAt | null;
  put(group: string | undefined, key: string, task?: string | null): void;
}

/** Ein Speicher aus Stellen (dem Fenster, dem Gerät): dieselbe Regel wie beim Lernenden (`mergePosition`). */
export function positionStore(ws: string, read: (flow: string) => FlowPosition | undefined, write: (pos: FlowPosition) => void, now: () => number = Date.now): OpenStore {
  return {
    get: (group) => readOpen(read(OPEN_POSITION(ws, group))),
    put: (group, key, task = null) => {
      const had = readOpen(read(OPEN_POSITION(ws, group)));
      if (had !== null && had.key === key && (group !== undefined || had.task === task)) return;
      write(openPosition(ws, group, key, Math.max(now(), (had?.at ?? 0) + 1), task));
    }
  };
}

/* -- Ohne Konto: das Gerät ---------------------------------------------------------------------------------------------- */

/** Je Baza ein Eintrag (die bleibenden Namen zweier Bazy dürfen gleich sein). */
const deviceKey = (library: string): string => `cogita.wsopen.${library}`;
const DEVICE_MAX = 200;

function deviceAll(library: string): FlowPosition[] {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(deviceKey(library));
    const list: unknown = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(list) ? (list as FlowPosition[]).filter((p) => p !== null && typeof p === 'object' && typeof p.flow === 'string') : [];
  } catch { return []; }
}

export const deviceRead = (library: string) => (flow: string): FlowPosition | undefined => deviceAll(library).find((p) => p.flow === flow);

export const deviceWrite = (library: string) => (pos: FlowPosition): void => {
  try {
    if (typeof localStorage === 'undefined') return;
    const all = deviceAll(library);
    const merged = mergePosition(all.find((p) => p.flow === pos.flow), pos);
    localStorage.setItem(deviceKey(library), JSON.stringify([...all.filter((p) => p.flow !== pos.flow), merged].slice(-DEVICE_MAX)));
  } catch { /* voll oder verboten: dann nur für dieses Fenster */ }
};
