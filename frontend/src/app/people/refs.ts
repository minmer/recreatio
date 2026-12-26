/**
 * PEOPLE-AND-GROUPS.md §10.1 BB1 — WER GEMEINT IST, wenn jemand auf einen Namen klickt.
 *
 * Jede Liste, die Menschen zeigt, hält schon eine dieser Kennungen in der Hand:
 * - `person` — eine Rolle der Art person (ein Konto spricht durch sie: Chat `authorPersonId`, Mitglieder, Cogita `r:`);
 * - `seat` — ein Platz (`app.access`): ein Formulareintrag mit persönlichem Link, ein Gast über den Klassencode
 *   (Chat `authorSeatId`, Kanzlei `seatId`, Cogita `s:`);
 * - `link` — die Rolle eines Zugangslinks (wer über ihn kam, ohne sich zu nennen);
 * - `contact` — ein Kontakt des eigenen Adressbuchs (`phone/contactStore.ts`); nur dieser Browser kennt ihn;
 * - `household` — ein Mensch der Kartei: der Haushalt und darin der Mensch (`place`), `household:<id>#<mensch>`.
 *
 * Die ersten drei kennt der Dienst (`where.ts`, Namen); `contact` und `household` liest nur der Browser — sie gehen nie
 * zum Dienst (`onService`).
 *
 * Mehrere Kennungen können derselbe Mensch sein — das weiss nur, wer es sich selbst notiert hat (Teil 4, privat).
 * Das Fenster nimmt deshalb eine LISTE; die Einträge bleiben getrennt.
 */

export type PersonRefKind = 'person' | 'seat' | 'link' | 'contact' | 'household';

export interface PersonRef {
  kind: PersonRefKind;
  id: string;
  /** Nur `household`: der Mensch im Haushalt (seine Kennung im versiegelten Dokument). */
  place?: string;
}

/** Was der Dienst kennt — nur diese Einträge gehen in `where.ts` und an die Namen. */
export const onService = (ref: PersonRef): boolean => ref.kind === 'person' || ref.kind === 'seat' || ref.kind === 'link';

/** Wo ein Fenster vor anderen offen sein kann: dort bleiben die eigenen Plätze (`who`, `mine`) zu, bis man tippt. */
export type PersonFrom = 'class' | 'live' | 'presentation';

/** Was der Klick noch mitbringt: der Name, den die Liste zeigt, wo geklickt wurde — und ob vor anderen. */
export interface PersonHint {
  name?: string | null;
  areaId?: string | null;
  from?: PersonFrom | null;
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Eine Kennung ist klein geschrieben und vollständig — sonst gibt es keinen Eintrag (kein Ratespiel). */
export function personRef(kind: PersonRefKind, id: string | null | undefined, place?: string | null): PersonRef | null {
  const clean = (id ?? '').trim().toLowerCase();
  if (!ID.test(clean)) return null;
  if (kind !== 'household') return { kind, id: clean };
  const inside = (place ?? '').trim().toLowerCase();
  return ID.test(inside) ? { kind, id: clean, place: inside } : null;
}

/** Wie die Adresse (`core/address.ts`): `kind:id`, beim Haushalt `household:id#mensch`. */
export const refKey = (ref: PersonRef): string => (ref.kind === 'household' && ref.place ? `${ref.kind}:${ref.id}#${ref.place}` : `${ref.kind}:${ref.id}`);

/** Aus der Adresse zurück: `kind:id`, mehrere mit Komma (`refKey`). Was keine Kennung ist, fällt weg. */
export const refsOfText = (text: string): PersonRef[] => uniqueRefs(text.split(',').map((one) => {
  const m = /^(person|seat|link|contact|household):([^#]+)(?:#(.+))?$/.exec(one.trim());
  return m === null ? null : personRef(m[1] as PersonRefKind, m[2], m[3]);
}));

export function sameRef(a: PersonRef, b: PersonRef): boolean {
  return refKey(a) === refKey(b);
}

/** Cogita nennt Lernende `r:<rolle>` oder `s:<platz>` (`learnerNames.ts`). */
export function refOfHolder(holder: string | null | undefined): PersonRef | null {
  const text = (holder ?? '').trim();
  if (text.startsWith('r:')) return personRef('person', text.slice(2));
  if (text.startsWith('s:')) return personRef('seat', text.slice(2));
  return null;
}

/** Ohne Doppel, in der gegebenen Reihenfolge. */
export function uniqueRefs(refs: ReadonlyArray<PersonRef | null | undefined>): PersonRef[] {
  const seen = new Set<string>();
  const out: PersonRef[] = [];
  for (const ref of refs) {
    if (ref === null || ref === undefined) continue;
    const key = refKey(ref);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(ref);
  }
  return out;
}
