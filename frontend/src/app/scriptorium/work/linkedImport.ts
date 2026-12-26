/**
 * EIN WERK UND SEINE BAZA WIEDZY BLEIBEN VERBUNDEN (2026-12-08). Ein Werk im Skryptorium zeigt auf Einträge seiner Baza
 * (Marken der Knoten, Verweise der Abschnitte, Links `[[Wort|@eintrag]]` im Text, der Bereich einer Regel); Einträge der Baza
 * zeigen auf Knoten und Texte des Werks (eine Phase „gilt ab Kapitel 5"). Ein Import, der auf der einen Seite etwas LÖSCHT,
 * ändert die andere Seite im SELBEN Zapis mit (eine Transaktion, `saveTogether`) — so steht nach jedem Import beides im
 * selben Stand, und nichts zeigt ins Leere:
 *
 *   - ein gelöschter Eintrag der Baza: seine Marken und Verweise der Abschnitte fallen weg, ein Link im Text wird zum
 *     blossen Wort; eine Regel, die nur für ihn gilt, BLOCKIERT (sie fiele sonst stillschweigend auf das ganze Werk);
 *   - ein gelöschter Knoten (Text, Regel, Vorlage) des Werks: jeder Wert eines Eintrags der Baza, der ihn nennt, fällt weg.
 *
 * Rein: was sich ändert, rechnet dieses Modul; gespeichert wird in `workImport.ts` (vom Werk her) und in `cogita/CogitaJson.tsx`
 * (von der Baza her).
 */

import { t } from '../../core/i18n';
import { isObject } from '../../core/jsonKit';
import { mapMarkups, str, type LibEntry } from '../../library/libraryKinds';
import { readPlaceTarget, splitPlace } from '../../library/placeLink';

/** Ein Wert, der eine Kennung aus `gone` nennt — gleich (gross/klein egal), mit oder ohne „@". */
const named = (value: string, gone: ReadonlySet<string>): boolean => gone.has(value.trim().replace(/^@/u, '').toLowerCase());

/**
 * Links auf Gelöschtes werden zum Wort: `[[Wort|@kennung]]` und `[[Wort|@kennung|intro]]` → `Wort`. Alles andere bleibt Zeichen
 * für Zeichen (auch Escapes und Links in andere Bazy `[[…|@@…]]`).
 */
export function unlinkMarkup(source: string, gone: ReadonlySet<string>): string {
  if (gone.size === 0 || !source.includes('[[')) return source;
  let out = '';
  let i = 0;
  while (i < source.length) {
    const c = source[i]!;
    if (c === '\\') { out += source.slice(i, i + 2); i += 2; continue; }
    if (c === '[' && source[i + 1] === '[') {
      const end = source.indexOf(']]', i + 2);
      if (end > i + 2) {
        const inside = source.slice(i + 2, end);
        /* 2026-12-26 — a place that was this entry (`[[Kock|map:@entry]]`): the words stay. */
        const place = splitPlace(inside);
        const spot = place === null ? null : readPlaceTarget(place.raw);
        if (place !== null && spot !== null && typeof spot !== 'string' && 'key' in spot && named(spot.key, gone)) { out += place.words; i = end + 2; continue; }
        const bar = inside.lastIndexOf('|@');
        if (bar > 0 && inside[bar + 2] !== '@') {
          const token = inside.slice(bar + 2).split('|')[0]!;
          if (named(token, gone)) { out += inside.slice(0, bar); i = end + 2; continue; }
        }
        out += source.slice(i, end + 2);
        i = end + 2;
        continue;
      }
    }
    out += c;
    i += 1;
  }
  return out;
}

/* -- Gelöschte Einträge der Baza → das Werk ------------------------------------------------------------------------ */

/** Eine Änderung, die ein Import auf der anderen Seite mitschreibt. */
export interface FollowChange {
  readonly id: string;
  readonly kind: string;
  readonly key?: string;
  readonly data: Record<string, unknown>;
  readonly title: string;
  /** Die Felder, die sich ändern (für das Protokoll und die Vorschau). */
  readonly fields: readonly string[];
}

const titleOf = (data: Readonly<Record<string, unknown>>): string =>
  str(data, 'title') || str(data, 'name') || str(data, 'rule').slice(0, 60);

/**
 * WAS DAS LÖSCHEN VON EINTRÄGEN DER BAZA IM SKRYPTORIUM ÄNDERT. `entries`: die Einträge des Skryptorium, wie sie nach dem
 * Import stehen (Entwürfe des Imports schon an der Stelle der gespeicherten, Gelöschtes nicht mehr dabei). `blocked`: eine
 * Regel, deren Bereich ein gelöschter Eintrag ist — der Import geht nicht, bis sie geändert oder gelöscht ist.
 */
export function scriptoriumFollows(entries: readonly LibEntry[], gone: ReadonlySet<string>): { readonly changes: FollowChange[]; readonly blocked: string[] } {
  const changes: FollowChange[] = [];
  const blocked: string[] = [];
  if (gone.size === 0) return { changes, blocked };
  for (const entry of entries) {
    if (entry.kind === 'rule' && named(str(entry.data, 'entity'), gone)) {
      blocked.push(t('workLinked.ruleScoped', { rule: titleOf(entry.data), entry: str(entry.data, 'entity') }));
      continue;
    }
    const fields: string[] = [];
    let data: Record<string, unknown> = { ...entry.data };
    if (entry.kind === 'node') {
      const marks = Array.isArray(data.marks) ? data.marks : [];
      const keptMarks = marks.filter((m) => !(isObject(m) && typeof m.entry === 'string' && named(m.entry, gone)));
      if (keptMarks.length !== marks.length) { data.marks = keptMarks; fields.push('marks'); }
      const passages = Array.isArray(data.passages) ? data.passages : [];
      let passagesChanged = false;
      const keptPassages = passages.map((p) => {
        if (!isObject(p) || !Array.isArray(p.refs)) return p;
        const refs = p.refs.filter((r) => !(isObject(r) && r.to === 'entry' && typeof r.target === 'string' && named(r.target, gone)));
        if (refs.length === p.refs.length) return p;
        passagesChanged = true;
        return { ...p, refs };
      });
      if (passagesChanged) { data.passages = keptPassages; fields.push('passages'); }
    }
    const unlinked = mapMarkups(entry.kind, data, (text) => unlinkMarkup(text, gone));
    if (unlinked !== data) {
      for (const [k, v] of Object.entries(unlinked)) if (v !== data[k] && !fields.includes(k)) fields.push(k);
      data = { ...unlinked };
    }
    if (fields.length > 0) changes.push({ id: entry.id, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data, title: titleOf(entry.data), fields });
  }
  return { changes, blocked };
}

/* -- Gelöschte Knoten des Werks → die Baza ------------------------------------------------------------------------- */

/**
 * Ein Wert ohne die Kennungen aus `gone`: eine Kennung (oder `{value: kennung, …}`) fällt weg, eine Liste verliert sie, ein
 * Text verliert seine Links darauf. `undefined`: nichts mehr übrig. `changed`: ob sich etwas geändert hat.
 */
function strip(value: unknown, gone: ReadonlySet<string>): { readonly value: unknown; readonly changed: boolean } {
  if (typeof value === 'string') {
    if (named(value, gone)) return { value: undefined, changed: true };
    const text = unlinkMarkup(value, gone);
    return { value: text, changed: text !== value };
  }
  if (Array.isArray(value)) {
    let changed = false;
    const out: unknown[] = [];
    for (const one of value) {
      const next = strip(one, gone);
      changed ||= next.changed;
      if (next.value !== undefined) out.push(next.value);
    }
    return { value: changed ? out : value, changed };
  }
  if (isObject(value)) {
    if (typeof value.value === 'string' && named(value.value, gone)) return { value: undefined, changed: true };
    let changed = false;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const next = strip(v, gone);
      changed ||= next.changed;
      if (next.value !== undefined) out[k] = next.value;
    }
    return { value: changed ? out : value, changed };
  }
  return { value, changed: false };
}

/** Ein Eintrag einer Baza, wie er hier gebraucht wird. */
export interface BaseEntity {
  readonly id: string;
  readonly kinds: readonly string[];
  readonly data: Readonly<Record<string, unknown>>;
}

/**
 * WAS DAS LÖSCHEN VON KNOTEN (TEXTEN, REGELN, VORLAGEN) DES WERKS IN EINER BAZA ÄNDERT: jedes Feld eines eigenen Eintrags,
 * das einen von ihnen nennt, verliert ihn (Felder mit „_" — bleibende Namen, Herkunft — bleiben unberührt).
 */
export function baseFollows(entities: readonly BaseEntity[], gone: ReadonlySet<string>): { readonly id: string; readonly kinds: readonly string[]; readonly data: Record<string, unknown>; readonly fields: string[] }[] {
  if (gone.size === 0) return [];
  const out: { id: string; kinds: readonly string[]; data: Record<string, unknown>; fields: string[] }[] = [];
  for (const e of entities) {
    const data: Record<string, unknown> = {};
    const fields: string[] = [];
    for (const [k, v] of Object.entries(e.data)) {
      if (k.startsWith('_')) { data[k] = v; continue; }
      const next = strip(v, gone);
      if (next.changed) fields.push(k);
      if (next.value !== undefined) data[k] = next.value;
    }
    if (fields.length > 0) out.push({ id: e.id, kinds: e.kinds, data, fields });
  }
  return out;
}

/** Die Kennungen (klein) einer Liste — für `gone`. */
export const idSet = (list: Iterable<string>): Set<string> => new Set([...list].map((id) => id.trim().replace(/^@/u, '').toLowerCase()).filter((id) => id !== ''));
