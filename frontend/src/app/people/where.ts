/**
 * PEOPLE-AND-GROUPS.md §10.1 BB3 — WO EIN EINTRAG VORKOMMT (`backend/Api/Areas/Where.cs`), für die Abschnitte des
 * Personenfensters. EIN Aufruf je Kennung (R7): eine Liste verriete dem Dienst, welche Einträge jemand in seinen
 * versiegelten Notizen zusammenführt. Ein GET ohne eigene Optionen — so bleibt eine Abschrift für unterwegs.
 */

import { forgetOnLeaving } from '../core/leaving';
import { call } from '../core/session';
import { onService, type PersonRef } from './refs';

export type WhereThing = 'seat' | 'member' | 'entry' | 'chat' | 'learn' | 'booking';

/**
 * Eine Stelle. `locked`: „hier ist etwas — nicht für Dich geöffnet" — ohne Kennung, ohne Ort, eine je Art (R5).
 * `ref`: über welchen Eintrag sie gefunden wurde.
 */
export interface WhereItem {
  thing: WhereThing;
  id: string | null;
  areaId: string | null;
  moduleId: string | null;
  kind: string | null;
  capability: string | null;
  origin: string | null;
  at: string | null;
  revoked: boolean;
  locked: boolean;
  /** Only a booking: what was booked, and until when. */
  name: string | null;
  until: string | null;
  ref: PersonRef;
}

interface WireItem {
  thing: string;
  id?: string | null;
  areaId?: string | null;
  moduleId?: string | null;
  kind?: string | null;
  capability?: string | null;
  origin?: string | null;
  at?: string | null;
  revoked?: boolean;
  locked?: boolean;
  name?: string | null;
  until?: string | null;
}

const THINGS: ReadonlySet<string> = new Set(['seat', 'member', 'entry', 'chat', 'learn', 'booking']);

/** Aus der Antwort des Dienstes — was diese Fassung nicht kennt, fällt weg. */
export function whereItemsOf(ref: PersonRef, wire: unknown): WhereItem[] {
  const items = (wire as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  const out: WhereItem[] = [];
  for (const raw of items as WireItem[]) {
    if (raw === null || typeof raw !== 'object' || !THINGS.has(raw.thing)) continue;
    out.push({
      thing: raw.thing as WhereThing,
      id: raw.id ?? null,
      areaId: raw.areaId ?? null,
      moduleId: raw.moduleId ?? null,
      kind: raw.kind ?? null,
      capability: raw.capability ?? null,
      origin: raw.origin ?? null,
      at: raw.at ?? null,
      revoked: raw.revoked === true,
      locked: raw.locked === true,
      name: raw.name ?? null,
      until: raw.until ?? null,
      ref
    });
  }
  return out;
}

export function wherePath(ref: PersonRef): string {
  return ref.kind === 'seat' ? `/workspace/where/seat/${ref.id}` : `/workspace/where/role/${ref.id}`;
}

/* 2026-12-25 — dieselbe Frage zweimal kurz hintereinander (das Fenster, dann "letzter Kontakt"): einmal gefragt. */
const WHERE_KEEP_MS = 30_000;
const asked = new Map<string, { at: number; items: Promise<WhereItem[]> }>();

/** Ein Eintrag. Geht es nicht (Netz, ein älterer Dienst ohne diese Frage): nichts — die Abschnitte zeigen dann nur, was sie selbst wissen. */
export function whereOf(ref: PersonRef): Promise<WhereItem[]> {
  const key = wherePath(ref);
  const was = asked.get(key);
  if (was !== undefined && Date.now() - was.at < WHERE_KEEP_MS) return was.items;
  const items = call<unknown>(key).then((raw) => whereItemsOf(ref, raw), () => { asked.delete(key); return [] as WhereItem[]; });
  asked.set(key, { at: Date.now(), items });
  return items;
}

/** Alle Einträge, je einer ein Aufruf (R7). */
export async function whereOfAll(refs: readonly PersonRef[], signal?: AbortSignal): Promise<WhereItem[]> {
  const lists = await Promise.all(refs.filter(onService).map((ref) => (signal?.aborted ? Promise.resolve([]) : whereOf(ref))));
  return lists.flat();
}

/** Die Stellen einer Art, die offen sind; und ob daneben etwas verschlossen ist. */
export function whereOfThing(items: readonly WhereItem[], thing: WhereThing): { open: WhereItem[]; locked: boolean } {
  const of = items.filter((i) => i.thing === thing);
  return { open: of.filter((i) => !i.locked), locked: of.some((i) => i.locked) };
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  asked.clear();
});
