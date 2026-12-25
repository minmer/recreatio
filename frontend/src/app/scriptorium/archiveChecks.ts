/**
 * 2026-12-25 — TWO WARNINGS OF THE SCRIPTORIUM IMPORT for the archive (common goal, package 3). Pure; they never stop an import.
 *
 *   - a field of a text type that repeats what every text already has (its audience, its series, its day, its occasion …) —
 *     by its key or its label, in the three languages of the app (`repeatsCore`);
 *   - a second index (`projectType: "index"`) for the same entrance (`theme` | `occasion`): one entrance, one index
 *     (`indexWarnings`).
 */

import { t } from '../core/i18n';
import { kindOf, str, type EntryData, type LibEntry } from '../library/libraryKinds';

const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'l').toLowerCase().replace(/[^a-z0-9]/g, '');

/* Words (folded) that name a field every text has already — key → the core field it repeats. Data, any language. */
const LOOKALIKES: Readonly<Record<string, string>> = {
  /* words of data in en/de/pl, compared folded, never shown */
  dlakogo: 'audience', grupawiekowa: 'audience', odbiorcy: 'audience', adresaci: 'audience', forwhom: 'audience', agegroup: 'audience',
  zielgruppe: 'audience', altersgruppe: 'audience', furwen: 'audience', audience: 'audience',
  cykl: 'project', cyklartykulow: 'project', seria: 'project', series: 'project', cycle: 'project', reihe: 'project', zyklus: 'project',
  dzien: 'project', dzienwcyklu: 'project', day: 'project', tag: 'project',
  okazja: 'occasion', anlass: 'occasion', occasion: 'occasion',
  czytania: 'readings', lesungen: 'readings', readings: 'readings',
  temat: 'topics', tematy: 'topics', thema: 'topics', themen: 'topics', topic: 'topics', topics: 'topics',
  dzienliturgiczny: 'litDay', liturgicalday: 'litDay', liturgischertag: 'litDay'
};

/** The core field of a text this field of a text type repeats — or null. */
export function repeatsCore(key: string, label: string): string | null {
  for (const word of [fold(key), fold(label)]) {
    const core = LOOKALIKES[word];
    if (core !== undefined) return core;
  }
  return null;
}

/** The warning line for such a field. */
export function repeatsCoreLine(where: string, key: string, core: string): string {
  const field = kindOf('text')?.fields.find((f) => f.key === core);
  return t('scriptorium.json.warn.repeatsCore', { where, key, core, label: field?.label ?? core });
}

/** A second index for the same entrance — one line per entrance, naming both. */
export function indexWarnings(planned: readonly { readonly id: string; readonly kind: string; readonly data: EntryData }[], stored: readonly LibEntry[]): string[] {
  const byId = new Map<string, { id: string; data: EntryData }>();
  for (const e of stored) if (e.kind === 'project') byId.set(e.id, e);
  for (const d of planned) if (d.kind === 'project') byId.set(d.id, d);
  const plannedIds = new Set(planned.map((d) => d.id));
  const byEntrance = new Map<string, { id: string; data: EntryData }[]>();
  for (const p of byId.values()) {
    if (str(p.data, 'projectType') !== 'index' || str(p.data, 'revises') !== '') continue;
    const entrance = str(p.data, 'entrance') || 'theme';
    byEntrance.set(entrance, [...(byEntrance.get(entrance) ?? []), p]);
  }
  const out: string[] = [];
  for (const [entrance, list] of byEntrance) {
    if (list.length < 2 || !list.some((p) => plannedIds.has(p.id))) continue;
    out.push(t('scriptorium.json.warn.secondIndex', { entrance, titles: list.map((p) => `„${str(p.data, 'title') || p.id}”`).join(', ') })); // i18n-ignore — quotes around titles
  }
  return out;
}
