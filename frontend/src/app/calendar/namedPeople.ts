/**
 * 0153 — WEN EIN TERMIN NENNT: eine Liste `{ ref, name }` — ref eine Adresse eines Menschen (`core/address.ts`:
 * `person:` `seat:` `link:` `contact:` `household:…#…`), name, wie der Schreibende ihn kennt. Versiegelt wie die Notiz
 * des Termins (Feld `people`), also lesen sie dieselben Menschen. Wer sie für sich allein will, legt den Termin in den
 * eigenen Kalender. `calendar_presence` bleibt für die, die da sein müssen und benachrichtigt werden.
 *
 * Rein — `app-people-check`.
 */

import { personOfAddress } from '../core/address';
import type { PersonRef } from '../people/refs';
import { personRef, refKey } from '../people/refs';

export interface NamedPerson {
  readonly ref: string;
  readonly name: string;
}

/** So viele Menschen nennt ein Termin höchstens; so lang ist ein Name. */
export const NAMED_MAX = 60;
export const NAMED_NAME_MAX = 200;

/** Ein Eintrag als Mensch — `null`, wenn die Adresse keinen nennt. */
export function refOfNamed(named: NamedPerson): PersonRef | null {
  const target = personOfAddress(named.ref);
  return target === null ? null : personRef(target.kind, target.id, target.place);
}

/** Das geöffnete Feld als Liste — duldsam: was nicht passt, fällt weg; jeder Mensch einmal. */
export function namedOf(text: string | null | undefined): NamedPerson[] {
  if (text === null || text === undefined || text.trim() === '') return [];
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return []; }
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: NamedPerson[] = [];
  for (const one of raw) {
    if (one === null || typeof one !== 'object') continue;
    const { ref, name } = one as { ref?: unknown; name?: unknown };
    if (typeof ref !== 'string' || typeof name !== 'string') continue;
    const person = refOfNamed({ ref, name });
    if (person === null) continue;
    const key = refKey(person);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ref: key, name: name.trim().slice(0, NAMED_NAME_MAX) });
    if (out.length >= NAMED_MAX) break;
  }
  return out;
}

/** Die Liste zum Versiegeln — `null`, wenn niemand genannt ist (dann gibt es kein Feld). */
export function namedText(list: readonly NamedPerson[]): string | null {
  const clean = namedOf(JSON.stringify(list));
  return clean.length === 0 ? null : JSON.stringify(clean);
}

/** Nennt dieser Termin einen dieser Einträge? */
export function namesAny(list: readonly NamedPerson[], refs: readonly PersonRef[]): boolean {
  const keys = new Set(refs.map(refKey));
  return list.some((n) => { const r = refOfNamed(n); return r !== null && keys.has(refKey(r)); });
}
