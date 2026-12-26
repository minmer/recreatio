/**
 * 2026-12-26 — BEZÜGE IN EINE ANDERE WELT (documentation/COGITA-WORLDS.md, 4c): ihre Schreibweise „@@<welt>:<@name oder Kennung>" und
 * WO sie BINDEN. Überall sonst bleibt „@@…" ein Angebot zum Weiterlesen (`worlds.ts`).
 * <code>
 *   bindet     ein Verweisfeld mit "prerequisite": "up" (ein Turm braucht einen Turm dort) · "covers" einer Frage (eine richtige
 *              Antwort beweist dort etwas) · "needs" einer Frage, einer Geschichte, eines Labors
 *   nie        "prerequisite": "down" nach aussen: diese Welt sagte damit etwas über eine andere — ein Fehler beim Import
 *   Vorrang    "prerequisite" geht vor "external": true am selben Feld (`schema.ts` readField)
 * </code>
 * Rein: kein React, kein Speicher, nichts aus der App ausser den Feldern des Schemas — der Karten-Graph (`wmGraph.ts`), der Import, die
 * Höhenkarte und die Prüfungen lesen mit denselben Funktionen.
 */

import { fieldsOf, valuesOf, type Entity, type FieldDef, type KindDef } from '../schema';
import type { OuterRef } from './types';

const CROSS = /^@@([a-z0-9][a-z0-9_-]{0,39}):(\S.*)$/i;

/** Ein Wert als Verweis in eine andere Welt — sonst `null`. */
export function crossOf(value: unknown): OuterRef | null {
  if (typeof value !== 'string') return null;
  const m = CROSS.exec(value.trim());
  return m === null ? null : { handle: m[1]!.toLowerCase(), ref: m[2]!.trim() };
}
export const crossText = (c: OuterRef): string => `@@${c.handle}:${c.ref}`;
export const isCross = (value: unknown): boolean => crossOf(value) !== null;

/** Die Verweise nach aussen in einer Liste, wie sie dastehen; jeder einmal, in ihrer Reihenfolge. */
export function outerIn(values: readonly unknown[]): OuterRef[] {
  const out = new Map<string, OuterRef>();
  for (const v of values) { const c = crossOf(v); if (c !== null && !out.has(crossText(c))) out.set(crossText(c), c); }
  return [...out.values()];
}

/** Ein Verweis eines Karten-Eintrags (`WmRef`), soweit er hier zählt. */
interface RefLike { readonly field: string; readonly to: string; readonly prerequisite?: 'up' | 'down' }

/** Was ein Eintrag der Karte ausserhalb voraussetzt (Felder mit "prerequisite": "up"). */
export const outerNeedsIn = (refs: readonly RefLike[]): OuterRef[] => outerIn(refs.filter((r) => r.prerequisite === 'up').map((r) => r.to));

/** Das Feld einer Frage, das nennt, was eine richtige Antwort mit beweist (`kinds.ts`). */
const COVERS = 'covers';
/** Was eine Frage ausserhalb beweist. */
export const outerCoversIn = (refs: readonly RefLike[]): OuterRef[] => outerIn(refs.filter((r) => r.field === COVERS).map((r) => r.to));

/** Bindet ein Wert dieses Feldes, wenn er nach aussen zeigt? */
export const bindsOutside = (field: Pick<FieldDef, 'key' | 'type' | 'prerequisite'>, isQuestion: boolean): boolean =>
  field.type === 'ref' && (field.prerequisite === 'up' || (isQuestion && field.key === COVERS));

export interface OuterOfEntry {
  /** Was er voraussetzt. */
  readonly needs: readonly OuterRef[];
  /** Was eine richtige Antwort auf ihn dort beweist. */
  readonly covers: readonly OuterRef[];
  /** Ein "down" nach aussen: nicht erlaubt (der Import hält daran an). */
  readonly down: readonly { readonly field: string; readonly ref: OuterRef }[];
}

/** WAS EIN EINTRAG IN ANDERE WELTEN BINDET — aus seinen Feldern und dem Schema. */
export function outerOf(entity: Entity, look: { kind(id: string): KindDef | undefined }): OuterOfEntry {
  const question = entity.kinds.includes('question');
  const needs: string[] = [], covers: string[] = [];
  const down: { field: string; ref: OuterRef }[] = [];
  for (const f of fieldsOf(entity, look)) {
    if (f.type !== 'ref') continue;
    for (const v of valuesOf(entity, f)) {
      const ref = crossOf(v.value);
      if (ref === null) continue;
      if (f.prerequisite === 'up') needs.push(crossText(ref));
      else if (f.prerequisite === 'down') down.push({ field: f.key, ref });
      else if (question && f.key === COVERS) covers.push(crossText(ref));
    }
  }
  return { needs: outerIn(needs), covers: outerIn(covers), down };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

/**
 * WAS EINE GESCHICHTE ODER EIN LABOR AUSSERHALB BRAUCHT, aus dem gespeicherten Dokument: "needs" einer Geschichte; bei einem Labor die
 * Türme seiner Phasen "review" (daraus liest die Karte, was es braucht, `rgLayers.ts`). `hint`: was die Karte dazu sagt
 * (`mapHints.stories[].required`, `mapHints.labs[].needs`) — ein Labor nimmt es statt der Phasen, eine Geschichte nur ohne eigenes "needs".
 */
export function outerNeedsOfDoc(kind: 'episode' | 'worksheet', data: Readonly<Record<string, unknown>>, hint?: readonly string[]): OuterRef[] {
  if (kind === 'episode') return outerIn(Array.isArray(data.needs) ? data.needs : hint ?? []);
  if (hint !== undefined) return outerIn(hint);
  return outerIn(list(data.phases).filter(isObject).filter((p) => p.purpose === 'review').flatMap((p) => list(p.tasks).filter(isObject)).flatMap((k) => [...list(k.towers), ...list(isObject(k.links) ? k.links.towers : undefined)]));
}

/** Was die Hinweise der Karte zu einem Ding sagen (roh, `settings.mapHints`): Kennung oder Name → was es braucht. */
export function hintNeeds(mapHints: unknown): { readonly stories: ReadonlyMap<string, readonly string[]>; readonly labs: ReadonlyMap<string, readonly string[]> } {
  const read = (rows: unknown, key: string): Map<string, readonly string[]> => {
    const out = new Map<string, readonly string[]>();
    for (const row of list(rows).filter(isObject)) {
      const of = typeof row.of === 'string' ? row.of.trim() : '';
      if (of !== '' && row[key] !== undefined && !out.has(of)) out.set(of, list(row[key]).filter((x): x is string => typeof x === 'string'));
    }
    return out;
  };
  const h = isObject(mapHints) ? mapHints : {};
  return { stories: read(h.stories, 'required'), labs: read(h.labs, 'needs') };
}

/**
 * WELCHE WELT EIN NAME MEINT: immer aus den Ustawienia der Welt, die ihn schrieb (ihr eigener Name meint sie selbst; sonst ihre Liste
 * `worlds`) — ein Name ist nicht eindeutig, zwei Welten dürfen „mathe" heissen. `null`: sie kennt ihn nicht.
 */
export function targetWorld(from: { readonly libraryId: string; readonly handle?: string; readonly worlds: readonly { readonly id: string; readonly handle: string }[] }, handle: string): string | null {
  const h = handle.toLowerCase();
  if (from.handle === h) return from.libraryId;
  return from.worlds.find((w) => w.handle === h)?.id ?? null;
}
