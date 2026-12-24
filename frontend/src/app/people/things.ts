/**
 * §9 Gruppenfenster, Abschnitt 3 — DIE DINGE EINER GRUPPE kommen aus den Modulen, wie die Abschnitte des
 * Personenfensters (`sections.ts`): jedes Modul meldet, was es in einem Bereich hat (`chat/groupThings.ts`,
 * `forms/groupThings.ts`, `calendar/groupThings.ts`, `cogita/groupThings.ts`); der Abschnitt „Dinge" kennt keines.
 */

import type { IconName } from '../ui/icons';

export interface ThingLine {
  key: string;
  icon: IconName;
  label: string;
  /** Wohin der Klick führt — `null`: nur eine Zeile. */
  href: string | null;
  /** Leise daneben: die Art, das nächste Datum. */
  note?: string | null;
}

export interface ThingSource {
  /** Fest und eindeutig: `chats`, `forms`, `calendar`, `cogita`. */
  id: string;
  order: number;
  load(areaId: string, signal: AbortSignal): Promise<ThingLine[]>;
}

/** Die Reihenfolge der Dinge — ein Modul nimmt seine Zahl von hier. */
export const THING_ORDER = { chats: 10, meetings: 20, forms: 30, calendar: 40, cogita: 50 } as const;

const sources = new Map<string, ThingSource>();

export function registerGroupThings(source: ThingSource): void {
  if (sources.has(source.id) && sources.get(source.id) !== source) throw new Error(`things ${source.id} registered twice`);
  sources.set(source.id, source);
}

export const thingSources = (): ThingSource[] => [...sources.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

/** Alle Quellen zugleich; eine, die scheitert, fehlt — die anderen stehen trotzdem da. */
export async function thingsOf(areaId: string, signal: AbortSignal): Promise<{ lines: ThingLine[]; failed: boolean }> {
  const all = await Promise.all(thingSources().map((s) => s.load(areaId, signal).then((lines) => ({ lines, failed: false }), () => ({ lines: [] as ThingLine[], failed: true }))));
  return { lines: all.flatMap((a) => a.lines), failed: all.some((a) => a.failed) };
}
