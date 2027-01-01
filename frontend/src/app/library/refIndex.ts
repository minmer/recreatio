/**
 * 2026-10-22 — WER AUF WEN ZEIGT, über alle offenen Speicher (Schritt 4 des
 * Umbaus). Bisher kannte die Bibliothek nur Verweise zwischen Bibliotheken
 * (`LibraryStore.backlinks`) und Cogita nur ihre Verweisfelder (`refIndex`
 * in `cogita/schema.ts`). Hier entsteht EIN Verzeichnis über Bibliotheken
 * und Bazy wiedzy, die dieser Tab offen hat:
 *
 * <code>
 *   Felder         ein Verweis (`work`, ein Feld eines Rodzaj tekstu, ein Verweisfeld der Cogita)
 *   Zapis          [@x, Stelle], ![@x], [[Wort|@x]] — in jedem Text, auch im Plan
 *   Bausteine      Gegenstände eines Komentarza {ref, locator}, Stücke einer Zelle
 *   Quellen        die Quelle eines unsicheren Wertes {work, locator} (Cogita)
 *   Dokumente      Powtórki, Przebiegi, Widoki, Zbiory, Szablony — jede Kennung darin
 *   Adressen       2026-12-25 — person:… seat:… link:… contact:… area:… event:… household:… in a field (`addressRead.ts`,
 *                  joint 1): the target is "kind:id", its place what follows "#"
 * </code>
 *
 * Gerechnet wird im Browser aus dem, was dieser Leser ohnehin lesen kann —
 * nichts wird gespeichert, nichts geht an den Dienst. Ein Ziel, das man nicht
 * lesen kann, steht als Kennung im Verzeichnis und wird nie gezeigt.
 *
 * Stellen der Schrift: ein Verweis auf ein Werk mit `workType: bible` trägt
 * seine Stelle mit (`locator`), `passageHits` sucht danach (`bible.ts`).
 */

import { forgetOnLeaving } from '../core/leaving';
import { anyOverlap, bibleKey, parseBible, type BibleSpan } from './bible';
import { markupRefs } from './libraryMarkup';
import { addressTarget } from './addressRead';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ein Eintrag, wie das Verzeichnis ihn braucht. */
interface IndexedEntry {
  readonly id: string;
  readonly kind: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** Ein Speicher, wie das Verzeichnis ihn braucht (`LibraryStore` ist einer). */
interface IndexedStore {
  readonly libraryId: string;
  readonly revision: number;
  all(): readonly IndexedEntry[];
  ownByKey(key: string): IndexedEntry | undefined;
}

interface Ref {
  /** Die Kennung des Ziels. */
  readonly target: string;
  /** Die Stelle im Ziel („Dz 1,14", „s. 23") — oder leer. */
  readonly locator: string;
  /** Wo im Zeigenden: das Feld (`body`, `plan`, `subjects`, `blocks`, `work`, …). */
  readonly field: string;
  /** Der Punkt, in dem der Verweis steht (ein Punkt des Plans, „co doszło"). */
  readonly at?: string;
}

/** Was nie als Verweis zählt: Buchhaltung der Cogita (Zusammenführungen, Einstellungen mit den Kennungen der Quellen). */
/* 2026-12-20 — und eine Veröffentlichung: sie ist die Fassung eines Kazanie, das selbst schon zählt. */
/* 2026-10-24 — und das Verzeichnis eines Quellentexts (`sourceText.ts`): es gehört zum Werk, es verweist nicht darauf. */
export const SKIP_KINDS: ReadonlySet<string> = new Set(['merge', 'settings', 'sourcetext', 'sourcepart', 'publication', 'figures']);

const MARKUP = /\[@|\|@|\|map:/;
/** 2026-12-25 — a whole value pointing into another knowledge base: "@@handle:@name" or "@@handle:id" (`cogita/worlds.ts`). */
const CROSS = /^@@[a-z0-9][a-z0-9_-]{0,39}:\S/i;

/**
 * 2026-12-25 — ONE REFERENCE AS READ, before its key is looked up: `id` when it already is the target (an id, an address),
 * `token` when it is a key, a lasting name or a cross-base name. Read once per data object (`rawRefs`): a store puts a new data
 * object for every change, so a text is parsed again only when it changed.
 */
interface RawRef {
  readonly id?: string;
  readonly token?: string;
  readonly locator: string;
  readonly field: string;
  readonly at: string | undefined;
}

const rawMemo = new WeakMap<object, readonly RawRef[]>();

function rawRefs(data: Readonly<Record<string, unknown>>): readonly RawRef[] {
  const had = rawMemo.get(data);
  if (had !== undefined) return had;
  const out: RawRef[] = [];
  const asId = (token: string, locator: string, field: string, at: string | undefined) => {
    const bare = token.trim().replace(/^@/, '');
    if (UUID.test(bare)) out.push({ id: bare.toLowerCase(), locator, field, at });
    else out.push({ token: token.trim(), locator, field, at });
  };
  const walk = (value: unknown, field: string, at: string | undefined): void => {
    if (typeof value === 'string') {
      if (UUID.test(value)) { out.push({ id: value.toLowerCase(), locator: '', field, at }); return; }
      if (value.length < 400 && CROSS.test(value.trim())) { out.push({ token: value.trim(), locator: '', field, at }); return; }
      const address = value.length < 220 && value.includes(':') ? addressTarget(value) : null;
      if (address !== null) { out.push({ id: address.target, locator: address.place, field, at }); return; }
      if (MARKUP.test(value)) for (const one of markupRefs(value)) asId(one.key, one.locator, field, at);
      return;
    }
    if (Array.isArray(value)) { for (const one of value) walk(one, field, at); return; }
    if (typeof value !== 'object' || value === null) return;
    const o = value as Record<string, unknown>;
    /* Ein Punkt eines Plans (oder eine Zeile von „co doszło") trägt seine eigene, kurze Kennung. */
    const here = typeof o.id === 'string' && !UUID.test(o.id) ? o.id : at;
    const locator = typeof o.locator === 'string' ? o.locator.trim() : '';
    if (typeof o.ref === 'string') asId(o.ref, locator, field === '' ? 'ref' : field, here);
    /* 2026-10-22 (Schritt 11) — ein Wert eines Cogita-Feldes mit Stelle: { value, locator } (ein Psalm: Biblia, „Ps 110"). */
    const valuePlace = typeof o.value === 'string' && locator !== '' && UUID.test(o.value);
    if (valuePlace) out.push({ id: (o.value as string).toLowerCase(), locator, field: field === '' ? 'value' : field, at: here });
    const withWork = o.work !== undefined && typeof o.locator === 'string';
    if (withWork) {
      for (const w of Array.isArray(o.work) ? o.work : [o.work]) if (typeof w === 'string') asId(w, locator, field === '' ? 'work' : field, here);
    }
    for (const [key, one] of Object.entries(o)) {
      if (key === 'ref' || key === 'id' || key.startsWith('_') || (key === 'work' && withWork) || (key === 'value' && valuePlace)) continue;
      walk(one, field === '' ? key : field, here);
    }
  };
  walk(data, '', undefined);
  rawMemo.set(data, out);
  return out;
}

/**
 * DIE VERWEISE EINES EINTRAGS — jeder Art, ohne die Art zu kennen: Kennungen
 * in Feldern, Verweise im Zapis (Schlüssel werden über `resolve` zu
 * Kennungen), `{ref, locator}`, `{work, locator}`. Felder mit `_` (Buchhaltung)
 * zählen nicht.
 * 2026-12-25 — `cross`: a name in another knowledge base ("@@handle:@name", whole or in `[[Wort|@@…]]`) → its id there;
 * without it such names do not count (a base's own order never counts them).
 */
export function refsOf(entry: Pick<IndexedEntry, 'data'>, resolve: (token: string) => string | undefined, cross?: (token: string) => string | undefined): Ref[] {
  const out: Ref[] = [];
  const seen = new Set<string>();
  for (const raw of rawRefs(entry.data)) {
    const target = raw.id ?? (raw.token!.startsWith('@@') ? cross?.(raw.token!) : resolve(raw.token!.replace(/^@/, '')));
    if (target === undefined) continue;
    const key = `${target}\u0000${raw.locator}\u0000${raw.field}\u0000${raw.at ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ target, locator: raw.locator, field: raw.field, ...(raw.at === undefined ? {} : { at: raw.at }) });
  }
  return out;
}

/* -- Das Verzeichnis ---------------------------------------------------------------------------- */

type EntryOf<S extends IndexedStore> = ReturnType<S['all']>[number];

export interface Hit<S extends IndexedStore> {
  /** Wer zeigt. */
  readonly from: EntryOf<S>;
  /** Wo der Zeigende liegt. */
  readonly store: S;
  readonly ref: Ref;
}

const HANDLE = /^[a-z0-9][a-z0-9_-]{0,39}$/;

/**
 * 2026-12-25 — "@@handle:@name" → the id in the open knowledge base with that lasting name (`settings.handle`): by its lasting
 * name (`_ref`, then the names it carries from merges, `_refs`) or by its id. A base that is not open answers nothing.
 */
function crossResolver(stores: readonly IndexedStore[]): (token: string) => string | undefined {
  let handles: Map<string, IndexedStore> | null = null;
  const names = new Map<IndexedStore, Map<string, string>>();
  const namesOf = (store: IndexedStore): Map<string, string> => {
    let map = names.get(store);
    if (map !== undefined) return map;
    map = new Map();
    const all = store.all();
    for (const e of all) map.set(e.id.toLowerCase(), e.id.toLowerCase());
    for (const e of all) if (typeof e.data._ref === 'string' && e.data._ref !== '' && !map.has(e.data._ref.toLowerCase())) map.set(e.data._ref.toLowerCase(), e.id.toLowerCase());
    for (const e of all) if (Array.isArray(e.data._refs)) for (const n of e.data._refs) if (typeof n === 'string' && n !== '' && !map.has(n.toLowerCase())) map.set(n.toLowerCase(), e.id.toLowerCase());
    names.set(store, map);
    return map;
  };
  return (token) => {
    const m = /^@@([a-z0-9][a-z0-9_-]{0,39}):(\S.*)$/i.exec(token.trim());
    if (m === null) return undefined;
    if (handles === null) {
      handles = new Map();
      for (const store of stores) {
        const settings = store.all().find((e) => e.kind === 'settings');
        const h = typeof settings?.data.handle === 'string' ? settings.data.handle.trim().toLowerCase() : '';
        if (HANDLE.test(h) && !handles.has(h)) handles.set(h, store);
      }
    }
    const store = handles.get(m[1]!.toLowerCase());
    return store === undefined ? undefined : namesOf(store).get(m[2]!.trim().replace(/^@/, '').toLowerCase());
  };
}

class ReferenceIndex<S extends IndexedStore> {
  private readonly byTarget = new Map<string, Hit<S>[]>();

  /** `books`: welche Speicher Bibliotheken sind — ein Schlüssel gilt zuerst im eigenen Speicher, dann in den Bibliotheken. */
  constructor(readonly stores: readonly S[], books: (store: S) => boolean) {
    const order = [...stores.filter(books), ...stores.filter((s) => !books(s))];
    const cross = crossResolver(stores);
    for (const store of stores) {
      const resolve = (token: string): string | undefined => {
        const here = store.ownByKey(token);
        if (here !== undefined) return here.id;
        for (const other of order) {
          if (other === store) continue;
          const there = other.ownByKey(token);
          if (there !== undefined) return there.id;
        }
        return undefined;
      };
      for (const entry of store.all() as EntryOf<S>[]) {
        if (SKIP_KINDS.has(entry.kind)) continue;
        for (const ref of refsOf(entry, resolve, cross)) {
          if (ref.target === entry.id) continue;
          const list = this.byTarget.get(ref.target);
          if (list === undefined) this.byTarget.set(ref.target, [{ from: entry, store, ref }]);
          else list.push({ from: entry, store, ref });
        }
      }
    }
  }

  /** Wer auf einen Eintrag zeigt — jeder Verweis einzeln (ein Text, der ihn zweimal nennt, steht zweimal da). */
  to(id: string): readonly Hit<S>[] {
    return this.byTarget.get(id.toLowerCase()) ?? [];
  }

  /** Wer auf einen von mehreren zeigt. */
  toAny(ids: Iterable<string>): Hit<S>[] {
    return [...new Set(ids)].flatMap((id) => [...this.to(id)]);
  }
}

let memo: { readonly stamp: string; readonly index: ReferenceIndex<IndexedStore> } | null = null;

/** Das Verzeichnis über diese Speicher — neu gerechnet nur, wenn sich einer geändert hat. */
export function referenceIndex<S extends IndexedStore>(stores: readonly S[], books: (store: S) => boolean = () => true): ReferenceIndex<S> {
  const stamp = stores.map((s) => `${s.libraryId}:${s.revision}`).join('|');
  if (memo !== null && memo.stamp === stamp) return memo.index as unknown as ReferenceIndex<S>;
  const index = new ReferenceIndex(stores, books);
  memo = { stamp, index: index as unknown as ReferenceIndex<IndexedStore> };
  return index;
}

/**
 * 2026-12-25 — READ AHEAD: parse every entry of these stores in short slices (about 8 ms each, the page stays responsive), then
 * build the index — the first `referenceIndex` afterwards only looks the keys up. Call it when an overview that will ask is in
 * sight (a tower panel, „Powiązania"); calling it twice costs nothing.
 */
export async function warmReferenceIndex<S extends IndexedStore>(stores: readonly S[], books: (store: S) => boolean = () => true): Promise<void> {
  /* A message, not setTimeout(0): nested timers wait at least 4 ms each, which made a read-ahead just before the list slower. */
  const channel = typeof MessageChannel === 'function' ? new MessageChannel() : null;
  const pause = () => new Promise<void>((done) => { if (channel === null) { setTimeout(done, 0); return; } channel.port1.onmessage = () => done(); channel.port2.postMessage(0); });
  let since = performance.now();
  for (const store of stores) {
    for (const entry of store.all()) {
      if (SKIP_KINDS.has(entry.kind)) continue;
      rawRefs(entry.data);
      if (performance.now() - since > 8) { await pause(); since = performance.now(); }
    }
  }
  channel?.port1.close();
  referenceIndex(stores, books);
}

/* -- Stellen der Schrift ------------------------------------------------------------------------ */

const isBible = (entry: IndexedEntry): boolean => entry.kind === 'work' && entry.data.workType === 'bible';

interface PassageHit<S extends IndexedStore> {
  readonly hit: Hit<S>;
  /** Die Ausgabe der Schrift, auf die verwiesen wird (Biblia Tysiąclecia, Vulgata …). */
  readonly work: EntryOf<S>;
  readonly spans: readonly BibleSpan[];
}

/**
 * WAS AUF EINE STELLE DER SCHRIFT ZEIGT — in jeder Ausgabe, die dieser Leser
 * offen hat: Zitate, Komentarze (ihre Gegenstände und Zellen), Punkte eines
 * Plans, Texte, Einträge der Bazy wiedzy. Geordnet nach dem Kanon.
 */
export function passageHits<S extends IndexedStore>(index: ReferenceIndex<S>, query: readonly BibleSpan[]): PassageHit<S>[] {
  if (query.length === 0) return [];
  const out: PassageHit<S>[] = [];
  for (const store of index.stores) {
    for (const work of store.all() as EntryOf<S>[]) {
      if (!isBible(work)) continue;
      for (const hit of index.to(work.id)) {
        if (hit.ref.locator === '') continue;
        const spans = parseBible(hit.ref.locator);
        if (anyOverlap(spans, query)) out.push({ hit, work, spans });
      }
    }
  }
  return out.sort((a, b) => bibleKey(a.hit.ref.locator).localeCompare(bibleKey(b.hit.ref.locator)));
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  memo = null;
});
