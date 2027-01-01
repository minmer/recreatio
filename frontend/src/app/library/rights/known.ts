/**
 * WHAT IS KNOWN ABOUT A THING — its own record, what its older fields say, and what the source says it comes from.
 *
 * <code>
 *   part of a text   its own record (a free novel with a protected introduction); otherwise the text's
 *   text             the stricter of its own word and its work's
 *   work             its own word; a chapter or an article without one: that of the book or journal it stands in
 *                    a score or a recording: never more than the piece itself allows — my recording does not make a protected piece free
 *   quotation        its work's
 *   words of the     the stricter of their own word and their edition's
 *   Liturgia
 *   wording          the stricter of its own word and EVERYTHING it says it was taken from: the book (and the chapter), the quotation, the other
 *                    wording, what it translates, the places where it is printed. A source that is not here, or of which nobody said anything, makes it
 *                    unclear: words copied out of a protected book do not become free by standing in an entry of their own
 *   pictures of a    their names and formulas: as far as the whole text; each picture itself only by its own record
 *   text
 *   file             of a score or a recording: that of the entry; a voice only as far as its singer agreed
 *   picture          only its own record: it never goes out along with something
 * </code>
 *
 * Pure — `scripts/app-rights-check.mjs`.
 */

import { ids, itemsOf, str, type LibEntry } from '../libraryKinds';
import { together } from './decide';
import { oldNo, oldRights } from './old';
import { recordsOf, said, stricter, strictest, UNCLEAR, type Records, type Rights } from './rights';
import { readCarrier, type Carrier } from '../versions/types';

export interface Known {
  /** The thing itself: its record and its older fields, without its source. */
  own(id: string): Rights | null;
  /** The thing, with its source. `null`: nobody ever said anything. */
  of(id: string): Rights | null;
  /** One part of a text (the id of the part). */
  part(text: string, part: string): Rights | null;
  /** The whole with all its parts: the strictest of them. Asked where everything goes out at once. */
  whole(text: string, parts: readonly string[]): Rights | null;
  /** A file of a score or a recording. `voice`: a singer is heard in it. */
  file(entry: string, file: string, voice?: boolean): Rights | null;
  /** A picture that would go out along with something. */
  picture(entry: string, file: string): Rights | null;
  /** Words at a place of a book; `key`: the chapter, when it was named. Nothing said: unclear. */
  place(work: string, key?: string): Rights;
  /** The words an address names (`versions/types.ts`). */
  carried(from: Carrier): Rights;
  readonly records: Records;
}

export interface KnownFrom {
  /** Everything this tab may read (all open libraries): the records may stand in another library than the thing. */
  readonly entries: Iterable<LibEntry>;
  /** The files whose singers agreed that everybody may hear them (`undefined`: not known, so nobody did). */
  readonly agreed?: ReadonlySet<string>;
  readonly now?: Date;
  /** `false`: only the records, without the older fields of the entries. */
  readonly older?: boolean;
}

const DERIVED: ReadonlySet<string> = new Set(['score', 'recording']);

/** The chapters a text says it has. */
const partsOf = (text: LibEntry): { readonly id: string; readonly key: string }[] =>
  (Array.isArray(text.data.parts) ? text.data.parts as { id?: unknown; key?: unknown }[] : []).flatMap((p) => (typeof p?.id === 'string' ? [{ id: p.id, key: typeof p.key === 'string' ? p.key : '' }] : []));

export function knownFrom({ entries, agreed, now, older = true }: KnownFrom): Known {
  const all = new Map<string, LibEntry>();
  const editions = new Map<string, LibEntry>(), texts = new Map<string, LibEntry[]>();
  for (const e of entries) {
    all.set(e.id.toLowerCase(), e);
    if (e.kind === 'lit_edition') editions.set(str(e.data, 'id'), e);
    if (e.kind === 'sourcetext') { const work = ids(e.data, 'work')[0]?.toLowerCase() ?? ''; texts.set(work, [...texts.get(work) ?? [], e]); }
  }
  const records = recordsOf(all.values(), now);
  const get = (id: string | undefined): LibEntry | undefined => (id === undefined ? undefined : all.get(id.toLowerCase()));

  const own = (id: string): Rights | null => {
    const entry = get(id), record = records.about(id);
    return together(record, entry === undefined || !older ? null : oldRights(entry));
  };
  const limited = (entry: LibEntry | undefined, rights: Rights | null): Rights | null => {
    const no = entry === undefined || rights === null || !older ? null : oldNo(entry);
    return no === null || no.size === 0 ? rights : { ...rights!, uses: new Set([...rights!.uses].filter((u) => !no.has(u))) };
  };

  /** `seen`: a chain that runs in a circle ends here. */
  const of = (id: string, seen: ReadonlySet<string> = new Set()): Rights | null => {
    const key = id.toLowerCase();
    if (seen.has(key)) return null;
    const next = new Set([...seen, key]), entry = get(id), mine = own(id);
    const from = (field: string): Rights | null => { const ref = entry === undefined ? undefined : ids(entry.data, field)[0]; return ref === undefined ? null : of(ref, next); };
    if (entry === undefined) return mine;
    switch (entry.kind) {
      case 'work': {
        if (DERIVED.has(str(entry.data, 'workType'))) return limited(entry, together(together(mine, from('piece')), from('score')));
        return limited(entry, mine ?? from('container'));
      }
      case 'sourcetext': case 'quote': return limited(entry, together(mine, from('work')));
      case 'wording': return limited(entry, wording(entry, mine, next));
      case 'figures': { const text = get(ids(entry.data, 'text')[0]); return limited(entry, together(mine, text === undefined ? UNCLEAR : whole(text.id, partsOf(text).map((p) => p.id)))); }
      case 'sourcepart': { const text = ids(entry.data, 'text')[0]; 
        /* Its table of contents may come in later (a large text is saved in pieces): the work is named in the part too. */
        return records.about(text ?? '', id) ?? (get(text) === undefined ? together(text === undefined ? mine : own(text), from('work')) : of(text!, next));
      }
      case 'lit_text': { const edition = editions.get(str(entry.data, 'edition_id')); return limited(entry, together(mine, edition === undefined ? null : of(edition.id, next))); }
      case 'lit_edition': { const book = str(entry.data, 'library_entry_id'); return limited(entry, together(mine, book === '' ? null : of(book, next))); }
      default: return limited(entry, mine);
    }
  };

  const part = (text: string, one: string): Rights | null => records.about(text, one) ?? of(text);
  /* One part of which nobody knows makes the whole a thing of which nobody knows. */
  function whole(text: string, parts: readonly string[]): Rights | null {
    const all = parts.map((p) => part(text, p));
    return all.length === 0 ? of(text) : all.some((r) => r === null) ? null : strictest(all as Rights[]);
  }
  /** A place in a book. `key`: the chapter, where it was named; without it the strictest chapter counts, for nobody can say here in which one it stands. */
  function place(work: string, key: string, seen: ReadonlySet<string>): Rights {
    const book = get(work) === undefined ? null : of(work, seen), here = texts.get(work.toLowerCase()) ?? [];
    const chapters = here.flatMap((t) => { const all = partsOf(t), one = all.filter((p) => p.key === key); return (one.length > 0 ? one : all).map((p) => records.about(t.id, p.id) ?? of(t.id, seen)); });
    if (chapters.length === 0) return book ?? UNCLEAR;
    return chapters.some((r) => r === null) ? UNCLEAR : strictest(chapters as Rights[])!;
  }
  /** My own words in the Scriptorium or as I spoke them; words I only keep there are somebody else's. */
  const mineOrNot = (id: string, seen: ReadonlySet<string>): Rights => {
    const entry = get(id);
    if (entry === undefined) return UNCLEAR;
    const known = of(id, seen);
    return known ?? (entry.kind === 'text' || entry.kind === 'delivery' ? said('own', 'ownText') : UNCLEAR);
  };
  const carried = (from: Carrier, seen: ReadonlySet<string>): Rights => (from.in === 'source' ? place(from.work, from.part ?? '', seen) : mineOrNot(from.entry, seen));
  function wording(entry: LibEntry, mine: Rights | null, seen: ReadonlySet<string>): Rights | null {
    const from = readCarrier(entry.data.from), sources: Rights[] = [];
    /* Something stands there and cannot be read: then nobody knows where the words come from. */
    if (from === null) { if (typeof entry.data.from === 'object' && entry.data.from !== null) sources.push(UNCLEAR); }
    else sources.push(carried(from, seen));
    for (const id of ids(entry.data, 'translates')) sources.push(mineOrNot(id, seen));
    const places = itemsOf(entry.data, 'places').flatMap((p) => { const work = ids(p, 'work')[0]; return work === undefined ? [] : [{ work, part: str(p, 'part'), quoted: str(p, 'role') === 'quoted' }]; });
    for (const p of places) if (!p.quoted) sources.push(place(p.work, p.part, seen));
    /* That somebody quotes the words says nothing about them, as long as anything else is known. */
    if (mine === null && sources.length === 0) for (const p of places) sources.push(place(p.work, p.part, seen));
    const source = strictest(sources);
    return source === null ? mine : mine === null ? source : stricter(mine, source);
  }
  return {
    records, own, of: (id) => of(id), part, whole, place: (work, key = '') => place(work, key, new Set()), carried: (from) => carried(from, new Set()),
    file: (entry, file, voice = false) => {
      /* A free book may show a photograph that is not. */
      if (get(entry)?.kind === 'figures') return records.about(entry, file);
      const said = records.about(entry, file) ?? of(entry);
      if (!voice || said === null || agreed?.has(file.toLowerCase()) === true) return said;
      /* Nobody asked the singer: heard by those who sing here, not by everybody. */
      return { ...said, uses: new Set([...said.uses].filter((u) => u !== 'public')) };
    },
    picture: (entry, file) => records.about(entry, file)
  };
}
