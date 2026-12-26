/**
 * 2026-12-25 — A THING OF A WIDER CIRCLE, OPENED IN A NARROWER ONE (order „Circles", package 3): readable, marked, not editable;
 * one tap opens it in its own circle (if I write there); and below it what THIS circle adds — one `addition` per thing and
 * collection: its fields (beside the wider one's), list items, the fillings of the named open places, a remark.
 * <code>
 *   ThingElsewhere   used by the Library and Scriptorium editors when the entry lies in another collection
 *   AdditionEditor   the form; what it offers comes from the one table `ADDABLE` (`additions.ts`)
 * </code>
 * Saving writes only into the circle that is open (rule 2); the wider circle's entry never changes.
 */

import { useMemo, useState } from 'react';

import { useT } from '../core/i18n';
import { ADDABLE, ADDITION_KIND, additionData, mayAddTo, ownAddition, placesOf } from './additions';
import { AdditionsBox, CircleMark, CircleFills, sayError, useCircles, writesIn } from './CircleUi';
import { containerPath, type OpenLibrary } from './library';
import { itemsOf, kindOf, str, type EntryData, type LibEntry } from './libraryKinds';
import type { LibraryStore } from './libraryStore';
import { MusicFiles } from './MusicFiles';
import { LeftHistory } from './CircleMove';
import { toast } from '../ui/dialogs';

const FILE_LISTS: ReadonlySet<string> = new Set(['files', 'tracks']);

const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {});
/** How an item reads as one line of the form: its words, else its name. Items without either are kept, unseen. */
const wordKey = (item: Record<string, unknown>): 'text' | 'label' | 'title' | 'term' | null =>
  (['text', 'label', 'title', 'term'] as const).find((k) => str(item, k).trim() !== '') ?? null;
const lineOf = (item: Record<string, unknown>): string => { const k = wordKey(item); return k === null ? '' : str(item, k).replace(/\s*\n\s*/g, ' ').trim(); };
const linesOf = (items: readonly Record<string, unknown>[]): string => items.map(lineOf).filter((x) => x !== '').join('\n');

/**
 * 2026-12-26 — THE LINES BACK INTO ITEMS, LOSING NOTHING: a line that reads as before is the item it was (with its moment, its answer, its
 * file); a line that stands where one stood is that item with new words; a new line is a new item; items that do not show as a line stay.
 */
export function itemsFromLines(key: string, before: readonly Record<string, unknown>[], text: string): Record<string, unknown>[] {
  const shown = before.filter((i) => lineOf(i) !== '');
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l !== '');
  const left = new Set(shown);
  const same = lines.map((l) => { const hit = [...left].find((i) => lineOf(i) === l); if (hit !== undefined) left.delete(hit); return hit; });
  const ids = new Set(before.map((i) => str(i, 'id')));
  const fresh = (): string => { for (let n = 1; ; n += 1) if (!ids.has(`q${n}`)) { ids.add(`q${n}`); return `q${n}`; } };
  const out = lines.map((l, i) => {
    const hit = same[i];
    if (hit !== undefined) return hit;
    /* the same number of lines: the one at this place was reworded */
    const was = lines.length === shown.length && left.has(shown[i]!) ? shown[i]! : undefined;
    if (was !== undefined) { left.delete(was); return { ...was, [wordKey(was)!]: l }; }
    return key === 'questions' ? { id: fresh(), text: l } : key === 'terms' ? { term: l } : key === 'materials' ? { label: l } : { text: l };
  });
  return [...out, ...before.filter((i) => lineOf(i) === '')];
}

/** The page of a thing that lies elsewhere. Not in a set (or the other one is not wider): only the way there, as before. */
export function ThingElsewhere({ store, library, entryId, homeId, elsewhere, openThere }: {
  store: LibraryStore;
  library: OpenLibrary;
  entryId: string;
  homeId: string;
  /** The words that said „it lies elsewhere" before circles (kept for things outside a set). */
  elsewhere: string;
  openThere: string;
}) {
  const t = useT();
  const sets = useCircles(store);
  const thing = store.get(entryId);
  const here = library.libraryId.toLowerCase();
  const wider = sets.wider(homeId, here);
  if (!wider || thing === undefined) return <p className="wk-note">{elsewhere} <a href={containerPath(homeId, entryId)}>{openThere}</a></p>;
  return (
    <article className="lib-elsewhere" data-thing-elsewhere={entryId}>
      <p className="wk-note">
        <CircleMark libraryId={homeId} /> {t('circles.thing.readOnly')}{' '}
        {writesIn(homeId) && <a href={containerPath(homeId, entryId)} data-thing-open-home="">{t('circles.thing.openHome')}</a>}
      </p>
      <h2 className="wk-h2">{store.title(thing)}</h2>
      <CircleFills entry={thing} here={here} store={store}>
        <AdditionsBox entry={thing} here={here} store={store} />
      </CircleFills>
      {library.writes && mayAddTo(thing.kind) && <AdditionEditor store={store} library={library} thing={thing} />}
      {library.writes && <LeftHistory store={store} entryId={entryId} />}
    </article>
  );
}

/** What this circle adds to one thing. */
export function AdditionEditor({ store, library, thing }: { store: LibraryStore; library: OpenLibrary; thing: LibEntry }) {
  const t = useT();
  const table = ADDABLE[thing.kind]!;
  const def = kindOf(thing.kind);
  const label = (key: string) => def?.fields.find((f) => f.key === key)?.label ?? key;
  const had = ownAddition(store, thing.id);
  const start = useMemo(() => ({
    fields: { ...record(had?.data.fields) },
    items: Object.fromEntries(table.items.map((k) => [k, itemsOf(record(had?.data.items), k)])),
    fill: { ...record(had?.data.fill) },
    note: str(had?.data ?? {}, 'note')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [had?.id, (had as { version?: number } | undefined)?.version]);
  const [fields, setFields] = useState<Record<string, unknown>>(start.fields);
  const [items, setItems] = useState<Record<string, Record<string, unknown>[]>>(start.items);
  const [fill, setFill] = useState<Record<string, unknown>>(start.fill);
  const [note, setNote] = useState(start.note);
  /** The lines as they are being typed, per list (an empty line in the middle of typing stays). */
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const places = placesOf(thing);
  const data = (): EntryData => additionData(thing.id, { fields, items, fill, note });

  const save = async (over?: Partial<{ items: Record<string, Record<string, unknown>[]> }>) => {
    setBusy(true);
    try {
      const body = over?.items === undefined ? data() : additionData(thing.id, { fields, items: over.items, fill, note });
      const empty = Object.keys(body).length === 1;
      if (empty && had !== undefined) await store.remove(had.id);
      else if (!empty) await store.save({ ...(had === undefined ? {} : { id: had.id }), kind: ADDITION_KIND, data: body });
      toast(t('circles.addition.saved'));
      return true;
    } catch (e) { sayError(e); return null; } finally { setBusy(false); }
  };

  return (
    <section className="wk-card lib-addition-form" data-addition-form={thing.id}>
      <h3 className="wk-h3">{t('circles.addition.title', { name: library.name })}</h3>
      <p className="wk-note">{t('circles.addition.lede')}</p>
      {places.length > 0 && (
        <fieldset className="lib-addition-places">
          <legend>{t('circles.addition.places')}</legend>
          {places.map((p) => (
            <label key={p.name} className="wk-field">
              <span className="wk-label">{p.name}{p.says !== '' && <> — {p.says}</>}</span>
              <textarea className="wk-input" rows={5} value={typeof fill[p.name] === 'string' ? fill[p.name] as string : ''} onChange={(e) => setFill({ ...fill, [p.name]: e.target.value })} data-addition-fill={p.name} />
            </label>
          ))}
        </fieldset>
      )}
      {table.fields.map((key) => (
        <label key={key} className="wk-field">
          <span className="wk-label">{label(key)}{str(thing.data, key) !== '' && <> · {t('circles.addition.besideWider')}</>}</span>
          <textarea className="wk-input" rows={3} value={typeof fields[key] === 'string' ? fields[key] as string : ''} onChange={(e) => setFields({ ...fields, [key]: e.target.value })} data-addition-field={key} />
        </label>
      ))}
      {table.items.filter((k) => !FILE_LISTS.has(k)).map((key) => (
        <label key={key} className="wk-field">
          <span className="wk-label">{label(key)} · {t('circles.addition.onePerLine')}</span>
          <textarea className="wk-input" rows={3} value={typed[key] ?? linesOf(items[key] ?? [])}
            onChange={(e) => { setTyped({ ...typed, [key]: e.target.value }); setItems({ ...items, [key]: itemsFromLines(key, start.items[key] ?? [], e.target.value) }); }}
            data-addition-items={key} />
        </label>
      ))}
      {table.items.filter((k) => FILE_LISTS.has(k)).map((key) => (
        <div key={key} className="wk-field" data-addition-files={key}>
          <span className="wk-label">{label(key)}</span>
          <MusicFiles store={store} data={{ [key]: items[key] ?? [] }} which={key as 'files' | 'tracks'} readOnly={busy}
            set={(patch) => setItems({ ...items, [key]: itemsOf(patch, key) })}
            commit={async (patch) => { const next = { ...items, [key]: itemsOf(patch, key) }; setItems(next); return save({ items: next }); }} />
        </div>
      ))}
      <label className="wk-field">
        <span className="wk-label">{t('circles.added.note')}</span>
        <textarea className="wk-input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} data-addition-note="" />
      </label>
      <button type="button" className="wk-btn" disabled={busy} onClick={() => void save()} data-addition-save="">{t('common.save')}</button>
    </section>
  );
}
