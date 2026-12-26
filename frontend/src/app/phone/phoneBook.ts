/**
 * NEUES AUS DEM ADRESSBUCH DES TELEFONS (2026-12-26) — wer im Telefon jemanden dazuschreibt, findet ihn danach auch in
 * recreatio (und im Browser): die App sieht beim Start, beim Zurückkommen und im Hintergrund nach (`phoneJobs.ts`).
 *
 * Eingelesen wird wie von Hand (`importContacts`): ergänzt, nie gelöscht. Damit nur NEUES kommt, merkt sich das Telefon
 * je Rohkontakt einen Abdruck dessen, was es schon abgab:
 *
 * <code>
 *   nie gesehen                              → herein
 *   gesehen und geändert, in recreatio da    → ergänzt (eine neue Nummer kommt dazu)
 *   gesehen, in recreatio gelöscht           → bleibt draussen: gelöscht ist gelöscht
 * </code>
 *
 * Im Merkzettel stehen keine Namen und keine Nummern, nur Kennungen des Telefons und Abdrücke; er gehört zu einem Konto.
 */

import type { Who } from '../core/session';
import { fromPhoneBook, importContacts, loadContacts, type Contact, type ContactData } from './contactStore';
import type { PhoneBookContact, PhoneSource } from './native';
import { openPhone } from './phoneContext';

/** `on`: neue Einträge kommen von selbst; `off`: ausgeschaltet; leer: nie eingelesen. */
export const BOOK_PREF = 'phone.contactsIn';

export type Seen = Readonly<Record<string, string>>;

export interface BookDone { readonly added: number; readonly updated: number; readonly unchanged: number; readonly failed: number }

const partsOf = (key: string): string[] => key.split(',').map((p) => p.trim()).filter((p) => p !== '');

/** Ein kurzer Abdruck — zum Vergleichen, nicht zum Zurücklesen. */
function printOf(data: ContactData): string {
  const text = JSON.stringify({ ...data, source: null });
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ text.charCodeAt(i), 0x5bd1e995);
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

/** Was hereinkommt, und was danach als gesehen gilt. Rein. */
export function planBook(book: readonly PhoneBookContact[], seen: Seen | null, existing: () => Promise<readonly Contact[]> | readonly Contact[]): {
  readonly fresh: readonly ContactData[];
  readonly changed: () => Promise<readonly ContactData[]>;
  readonly next: Seen;
  readonly some: boolean;
} {
  const next: Record<string, string> = {};
  const fresh: ContactData[] = [];
  const altered: ContactData[] = [];
  for (const one of book) {
    const data = fromPhoneBook(one);
    const parts = partsOf(one.lookupKey);
    const print = printOf(data);
    for (const p of parts) next[p] = print;
    const known = parts.filter((p) => seen?.[p] !== undefined);
    if (known.length === 0) fresh.push(data);
    else if (parts.some((p) => seen?.[p] !== print)) altered.push(data);
  }
  return {
    fresh, next, some: fresh.length + altered.length > 0,
    changed: async () => {
      if (altered.length === 0) return [];
      const there = new Set((await existing()).flatMap((c) => partsOf(c.source?.key ?? '')));
      return altered.filter((d) => partsOf(d.source?.key ?? '').some((p) => there.has(p)));
    }
  };
}

function readSeen(text: string, account: string): Seen | null {
  try {
    const o = JSON.parse(text) as { account?: unknown; seen?: unknown };
    return o.account === account && o.seen !== null && typeof o.seen === 'object' ? o.seen as Seen : null;
  } catch {
    return null;
  }
}

/** Nachsehen und einlesen. `all`: von Hand — alles, auch was schon einmal gesehen war. */
export async function syncBook(who: Who, source: PhoneSource, o: { readonly all?: boolean; readonly onProgress?: (done: number, total: number) => void } = {}): Promise<BookDone> {
  const { contacts: book } = await source.contacts();
  const seen = o.all === true ? null : readSeen((await source.bookState()).state, who.accountId);
  let held: Promise<readonly Contact[]> | null = null;
  const existing = () => (held ??= openPhone(who).then(loadContacts));
  const plan = planBook(book, seen, existing);
  const none: BookDone = { added: 0, updated: 0, unchanged: book.length, failed: 0 };
  const incoming = plan.some ? [...plan.fresh, ...(await plan.changed())] : [];
  const done = incoming.length === 0 ? none : await importContacts(await openPhone(who), incoming, await existing(), o.onProgress);
  /* Ging etwas schief, bleibt der alte Zettel: beim nächsten Mal noch einmal (doppelt legt das Einlesen nichts an). */
  if (done.failed === 0) await source.setBookState({ state: JSON.stringify({ v: 1, account: who.accountId, seen: plan.next }) });
  return done;
}
