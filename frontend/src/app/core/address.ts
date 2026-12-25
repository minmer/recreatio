/**
 * THE ADDRESS OF A THING (joint 1 of the common goal) — one written form for everything one thing can point at:
 *
 * <code>
 *   address = target [ "#" place ]
 *   target  = <uuid>                                   an entry of Library, Scriptorium, Cogita or Liturgia
 *           | @name | @@handle:@name                   names: in imports, in a text, between bases
 *           | person:<id> | seat:<id> | link:<id>      people (people/refs.ts)
 *           | contact:<id> | area:<id> | event:<id> | household:<id>
 *   place   = where inside: what library/locations.ts reads (s. 12 · J 6,35 · 12:40 · t. 12–16);
 *             for an event its occurrence, for a household the person in it
 * </code>
 *
 * Only reading and writing. Nothing stored is rewritten into this form; a field that holds a uuid today keeps it. People
 * are addressed by id, never by a name. The place stays text here: the module that owns the target reads it
 * (`library/locations.ts` for a source, the calendar for an occurrence, the register for a household).
 *
 * Pure — `app-people-check`.
 */

/** The kinds of target that carry an id after their word. */
export const ID_KINDS = ['person', 'seat', 'link', 'contact', 'area', 'event', 'household'] as const;
export type IdKind = (typeof ID_KINDS)[number];

export type Address =
  /** An entry, by its id. */
  | { readonly kind: 'entry'; readonly id: string; readonly place: string | null }
  /** A lasting name (`@historia/rewolucja`), as imports and texts write it. */
  | { readonly kind: 'name'; readonly name: string; readonly place: string | null }
  /** Into another base: its handle, and there a lasting name or an id. */
  | { readonly kind: 'cross'; readonly handle: string; readonly target: string; readonly place: string | null }
  | { readonly kind: IdKind; readonly id: string; readonly place: string | null };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NAME = /^@[A-Za-z0-9_.:/-]{1,120}$/;
const CROSS = /^@@([a-z0-9][a-z0-9_-]{0,39}):(.+)$/i;
const KINDED = /^([a-z]+):(.+)$/;

/** The longest place; a place has no "#" and no line breaks. */
export const PLACE_MAX = 200;

/** A place as it may stand after "#" — `null`: not a place (empty, too long, a "#" or a control character). */
export function placeOf(text: string | null | undefined): string | null {
  const clean = (text ?? '').trim().replace(/\s+/g, ' ');
  if (clean === '' || clean.length > PLACE_MAX || clean.includes('#')) return null;
  // eslint-disable-next-line no-control-regex
  return /[\u0000-\u001f\u007f]/.test(clean) ? null : clean;
}

const isKind = (word: string): word is IdKind => (ID_KINDS as readonly string[]).includes(word);

/** Read an address — `null` when it is none (a name instead of an id for a person is none). */
export function readAddress(text: unknown): Address | null {
  if (typeof text !== 'string') return null;
  const whole = text.trim();
  const cut = whole.indexOf('#');
  const target = (cut < 0 ? whole : whole.slice(0, cut)).trim();
  let place: string | null = null;
  if (cut >= 0) {
    place = placeOf(whole.slice(cut + 1));
    if (place === null) return null;
  }
  if (target === '') return null;

  if (ID.test(target)) return { kind: 'entry', id: target.toLowerCase(), place };

  const cross = CROSS.exec(target);
  if (cross !== null) {
    const there = cross[2].trim();
    if (!NAME.test(there) && !ID.test(there)) return null;
    return { kind: 'cross', handle: cross[1].toLowerCase(), target: ID.test(there) ? there.toLowerCase() : there, place };
  }

  if (target.startsWith('@')) return NAME.test(target) ? { kind: 'name', name: target, place } : null;

  const kinded = KINDED.exec(target);
  if (kinded === null || !isKind(kinded[1]) || !ID.test(kinded[2])) return null;
  return { kind: kinded[1], id: kinded[2].toLowerCase(), place };
}

/** Write an address — the same form `readAddress` reads. */
export function writeAddress(address: Address): string {
  const target = address.kind === 'entry' ? address.id
    : address.kind === 'name' ? address.name
      : address.kind === 'cross' ? `@@${address.handle}:${address.target}`
        : `${address.kind}:${address.id}`;
  const place = placeOf(address.place);
  return place === null ? target : `${target}#${place}`;
}

/** The same address with another place (`null`: without one). */
export const withPlace = (address: Address, place: string | null): Address => ({ ...address, place: placeOf(place) });

/** Do two addresses name the same thing (the place left aside)? */
export function sameTarget(a: Address, b: Address): boolean {
  return writeAddress(withPlace(a, null)) === writeAddress(withPlace(b, null));
}

/** The kinds of address that name a person (`people/refs.ts`). A person of the register is `household:<id>#<person id>`. */
export const PERSON_KINDS = ['person', 'seat', 'link', 'contact', 'household'] as const;
type PersonKind = (typeof PERSON_KINDS)[number];
interface PersonTarget { readonly kind: PersonKind; readonly id: string; readonly place?: string }

/** A person ref as an address, and back (`place`: where in it — for a household the person, then nothing more). */
export const addressOfPerson = (ref: PersonTarget, place: string | null = null): string =>
  writeAddress({ kind: ref.kind, id: ref.id, place: ref.kind === 'household' ? (ref.place ?? null) : place });

export function personOfAddress(text: unknown): { kind: PersonKind; id: string; place?: string } | null {
  const address = readAddress(text);
  if (address === null || !(PERSON_KINDS as readonly string[]).includes(address.kind) || !('id' in address)) return null;
  if (address.kind !== 'household') return { kind: address.kind as PersonKind, id: address.id };
  const person = (address.place ?? '').toLowerCase();
  return ID.test(person) ? { kind: 'household', id: address.id, place: person } : null;
}
