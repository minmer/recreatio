/**
 * WHAT I KNOW ABOUT PEOPLE — `PersonNotes` (joint 4 "the content", Cogita package 3) on Cogita's store, entries, kinds and
 * fields: a `CogitaLibrary` over my notes collection (`notesSource.ts`), read by `notesModel.ts`. Nothing of learning —
 * no cards, no revisions, no map.
 *
 * <code>
 *   entryFor(refs)                      what is known about this person (every entry People & Groups joins), or null
 *   setLine(refs, line)                 „who is this to me"
 *   addNote(refs, text, day)
 *   connect(refs, word, to, back?)      in own words, to any address; the way back only towards a person
 *   search(text)                        used only inside „Osoby"
 *   forget(refs)                        the store's `forget`: every entry and note of this person, with all versions
 * </code>
 *
 * Every write goes one after another (`serial`): the first write makes the collection and the two kinds of the data file
 * (`notesKinds.json`, labels in the language of that moment); a second write never makes them twice.
 */

import { t } from '../../core/i18n';
import { newId } from '../../core/ids';
import { WorkspaceError } from '../../core/session';
import type { OldNoteText } from '../../people/notesDoc';
import type { PersonRef } from '../../people/refs';
import { fold } from '../../shell/search';
import { FIELD_KEY, readKind, type FieldType, type KindDef } from '../schema';
import type { BatchItem, CogitaLibrary } from '../store';
import {
  addressOf, cleanAddress, EMPTY, entriesOf, forgetPlan, isDay, LABEL_MAX, LINE_MAX, LINKS_MAX, mergePlan, noteData, NOTE_KEYS, NOTE_REF,
  personData, PERSON_KEYS, PERSON_REF, personNoteOf, readNote, readPerson, refOf, searchIn, STARTING_KINDS, TEXT_MAX, today, WORD_MAX,
  type Connection, type Found, type NoteEntry, type NotesData, type PersonEntry, type PersonNote
} from './notesModel';
import { clearOldNote, notesLib, notesLibMade } from './notesSource';

/* -- Reading -------------------------------------------------------------------------------------------------------------- */

const read = new WeakMap<CogitaLibrary, { readonly revision: number; readonly data: NotesData }>();

/** Everything of the notes base, once per revision. */
export function dataOf(lib: CogitaLibrary | null): NotesData {
  if (lib === null) return EMPTY;
  const had = read.get(lib);
  if (had !== undefined && had.revision === lib.revision) return had.data;
  const person = lib.byImportRef(PERSON_REF, 'kind');
  const note = lib.byImportRef(NOTE_REF, 'kind');
  const when = (id: string) => { const e = lib.store.own(id); return { created: e?.createdAt ?? '', updated: e?.updatedAt ?? '' }; };
  const data: NotesData = {
    kinds: person !== undefined && note !== undefined ? { person: person.id, note: note.id } : null,
    people: person === undefined ? [] : lib.ofKind(person.id).map((e) => { const w = when(e.id); return readPerson(e.id, e.data, w.created, w.updated); }),
    notes: note === undefined ? [] : lib.ofKind(note.id).map((e) => { const w = when(e.id); return readNote(e.id, e.data, w.created, w.updated); })
  };
  read.set(lib, { revision: lib.revision, data });
  return data;
}

/** The kinds of my notes (`@notes/person`, `@notes/note`): what the owner sees and may add fields to. */
export function kindsOf(lib: CogitaLibrary | null): { readonly person: KindDef; readonly note: KindDef } | null {
  const kinds = dataOf(lib).kinds;
  const person = kinds === null ? undefined : lib!.kind(kinds.person);
  const note = kinds === null ? undefined : lib!.kind(kinds.note);
  return person === undefined || note === undefined ? null : { person, note };
}

/** The fields the owner added to a kind (beside the ones the app reads). */
export const ownFields = (kind: KindDef, which: 'person' | 'note') => kind.fields.filter((f) => !(which === 'person' ? PERSON_KEYS : NOTE_KEYS).includes(f.key as never));

/* -- Writing, one after another --------------------------------------------------------------------------------------------- */

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

/** The kinds of the data file, made at the first write (labels in the app's language of this moment). */
async function ensureKinds(lib: CogitaLibrary): Promise<{ readonly person: string; readonly note: string }> {
  const had = dataOf(lib).kinds;
  if (had !== null) return had;
  const ids: Record<string, string> = {};
  for (const k of STARTING_KINDS) ids[k.ref] = lib.byImportRef(k.ref, 'kind')?.id ?? newId();
  const items: BatchItem[] = [];
  for (const k of STARTING_KINDS) {
    if (lib.byImportRef(k.ref, 'kind') !== undefined) continue;
    const def = readKind(ids[k.ref]!, {
      name: t(k.name),
      label: k.label,
      fields: k.fields.map((f) => ({ key: f.key, type: f.type, label: t(f.label), ...(f.to === undefined ? {} : { to: f.to.map((r) => ids[r] ?? r) }) }))
    });
    /* A lasting name is stored as an import stores it: without the „@", in small letters (`json.ts`, `byImportRef`). */
    items.push({ sort: 'kind', def, marks: { _ref: k.ref.replace(/^@/, '').toLowerCase() } });
  }
  if (items.length > 0) await lib.saveBatch(items);
  return { person: ids[PERSON_REF]!, note: ids[NOTE_REF]! };
}

interface Ready {
  readonly lib: CogitaLibrary;
  readonly kinds: { readonly person: string; readonly note: string };
}

async function ready(): Promise<Ready> {
  const lib = await notesLibMade();
  return { lib, kinds: await ensureKinds(lib) };
}

const savePerson = (r: Ready, e: Pick<PersonEntry, 'refs' | 'line' | 'links' | 'extra'> & { readonly id?: string }) =>
  r.lib.saveEntity({ ...(e.id === undefined ? {} : { id: e.id }), kinds: [r.kinds.person], data: personData(e) });

const saveNote = (r: Ready, n: Pick<NoteEntry, 'day' | 'text' | 'whom' | 'about' | 'extra'> & { readonly id?: string }) =>
  r.lib.saveEntity({ ...(n.id === undefined ? {} : { id: n.id }), kinds: [r.kinds.note], data: noteData(n) });

/** The first entry of this person — made (with every ref given) when there is none. */
async function personFor(r: Ready, refs: readonly PersonRef[]): Promise<PersonEntry> {
  const had = entriesOf(dataOf(r.lib), refs)[0];
  if (had !== undefined) return had;
  if (refs.length === 0) throw new WorkspaceError(t('cogitaNotes.failed'));
  const saved = await savePerson(r, { refs: refs.map(addressOf), line: '', links: [], extra: {} });
  const made = dataOf(r.lib).people.find((p) => p.id === saved.id);
  if (made === undefined) throw new WorkspaceError(t('cogitaNotes.failed'));
  return made;
}

const clip = (s: string, max: number): string => s.replace(/\r\n?/g, '\n').trim().slice(0, max);
const word = (s: string | undefined): string => (s ?? '').trim().replace(/\s+/g, ' ').slice(0, WORD_MAX);

/** A field key from its label: ASCII, starting with a letter, not taken. */
export function fieldKeyOf(label: string, taken: readonly string[]): string {
  const parts = fold(label).normalize('NFD').replace(/[^\x20-\x7e]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  let base = parts.map((p, i) => (i === 0 ? p : p[0]!.toUpperCase() + p.slice(1))).join('').replace(/^[0-9]+/, '').slice(0, 32);
  if (!FIELD_KEY.test(base)) base = 'field';
  let key = base;
  for (let n = 2; taken.includes(key) || [...PERSON_KEYS, ...NOTE_KEYS].includes(key as never); n += 1) key = `${base}${n}`;
  return key;
}

/* -- The content (joint 4) ------------------------------------------------------------------------------------------------- */

export interface PersonNotes {
  entryFor(refs: PersonRef[]): Promise<PersonNote | null>;
  setLine(refs: PersonRef[], line: string): Promise<void>;
  addNote(refs: PersonRef[], text: string, day: string): Promise<void>;
  connect(refs: PersonRef[], word: string, to: string, back?: string, more?: { readonly day?: string; readonly label?: string }): Promise<void>;
  search(text: string): Promise<Found[]>;
  forget(refs: PersonRef[]): Promise<void>;
}

/** And what the window needs besides. */
export interface PersonNotesMore extends PersonNotes {
  disconnect(entryId: string, index: number): Promise<void>;
  changeNote(id: string, change: Partial<Pick<NoteEntry, 'day' | 'text' | 'about' | 'extra'>>): Promise<void>;
  setField(refs: PersonRef[], key: string, value: unknown): Promise<void>;
  addField(which: 'person' | 'note', label: string, type: FieldType): Promise<string>;
  merge(refs: PersonRef[]): Promise<number>;
  takeOver(refs: PersonRef[], old: readonly OldNoteText[]): Promise<{ readonly taken: number; readonly stayed: number }>;
}

export const personNotes: PersonNotesMore = {
  async entryFor(refs) {
    return personNoteOf(dataOf(await notesLib()), refs);
  },

  setLine: (refs, line) => serial(async () => {
    const clean = line.trim().replace(/\s+/g, ' ').slice(0, LINE_MAX);
    const lib = await notesLib();
    const had = entriesOf(dataOf(lib), refs)[0];
    if (had === undefined && clean === '') return;
    if (had !== undefined && had.line === clean) return;
    const r = await ready();
    const e = await personFor(r, refs);
    await savePerson(r, { ...e, line: clean });
  }),

  addNote: (refs, text, day) => serial(async () => {
    const clean = clip(text, TEXT_MAX);
    if (clean === '') return;
    const r = await ready();
    const e = await personFor(r, refs);
    await saveNote(r, { day: isDay(day) ? day : today(), text: clean, whom: e.id, about: [], extra: {} });
  }),

  connect: (refs, w, to, back, more = {}) => serial(async () => {
    const said = word(w);
    const target = cleanAddress(to);
    if (said === '' || target === null) throw new WorkspaceError(t('cogitaNotes.links.invalid'));
    const toPerson = refOf(target) !== null;
    if (toPerson && refs.some((r) => addressOf(r) === target)) throw new WorkspaceError(t('cogitaNotes.links.self'));
    const r = await ready();
    const e = await personFor(r, refs);
    if (toPerson && e.refs.includes(target)) throw new WorkspaceError(t('cogitaNotes.links.self'));
    const way = word(back);
    const label = (more.label ?? '').trim().replace(/\s+/g, ' ').slice(0, LABEL_MAX);
    const link: Connection = {
      word: said, to: target,
      ...(toPerson && way !== '' ? { back: way } : {}),
      ...(isDay(more.day) ? { day: more.day } : {}),
      ...(!toPerson && label !== '' ? { label } : {})
    };
    const rest = e.links.filter((l) => !(fold(l.word) === fold(said) && l.to === target));
    await savePerson(r, { ...e, links: [...rest, link].slice(-LINKS_MAX) });
  }),

  async search(text) {
    return searchIn(dataOf(await notesLib()), text);
  },

  forget: (refs) => serial(async () => {
    const lib = await notesLib();
    if (lib === null) return;
    const plan = forgetPlan(dataOf(lib), refs);
    for (let at = 0; at < plan.entries.length; at += 150) await lib.store.forget(plan.entries.slice(at, at + 150));
    const kinds = dataOf(lib).kinds;
    if (kinds !== null) for (const one of plan.rewrite) await savePerson({ lib, kinds }, { ...one.entry, links: one.links });
  }),

  disconnect: (entryId, index) => serial(async () => {
    const r = await ready();
    const e = dataOf(r.lib).people.find((p) => p.id === entryId);
    if (e === undefined || index < 0 || index >= e.links.length) return;
    await savePerson(r, { ...e, links: e.links.filter((_, i) => i !== index) });
  }),

  changeNote: (id, change) => serial(async () => {
    const r = await ready();
    const n = dataOf(r.lib).notes.find((x) => x.id === id);
    if (n === undefined) return;
    const textNow = change.text === undefined ? n.text : clip(change.text, TEXT_MAX);
    if (textNow === '') return;
    await saveNote(r, {
      id, whom: n.whom,
      day: change.day !== undefined && isDay(change.day) ? change.day : n.day,
      text: textNow,
      about: change.about === undefined ? n.about : change.about.map(cleanAddress).filter((a): a is string => a !== null),
      extra: change.extra === undefined ? n.extra : { ...n.extra, ...change.extra }
    });
  }),

  setField: (refs, key, value) => serial(async () => {
    if ((PERSON_KEYS as readonly string[]).includes(key) || !FIELD_KEY.test(key)) return;
    const r = await ready();
    const e = await personFor(r, refs);
    const extra = { ...e.extra };
    if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) delete extra[key]; else extra[key] = value;
    await savePerson(r, { ...e, extra });
  }),

  addField: (which, label, type) => serial(async () => {
    const r = await ready();
    const kinds = kindsOf(r.lib);
    const kind = kinds?.[which];
    if (kind === undefined) throw new WorkspaceError(t('cogitaNotes.failed'));
    const name = label.trim().replace(/\s+/g, ' ').slice(0, 120);
    if (name === '') throw new WorkspaceError(t('cogitaNotes.fields.noName'));
    const key = fieldKeyOf(name, kind.fields.map((f) => f.key));
    await r.lib.saveKind({ ...kind, fields: [...kind.fields, { key, label: name, type, multi: false, uncertain: false }] });
    return key;
  }),

  merge: (refs) => serial(async () => {
    const lib = await notesLib();
    const plan = lib === null ? null : mergePlan(dataOf(lib), refs);
    const kinds = dataOf(lib).kinds;
    if (lib === null || plan === null || kinds === null) return 0;
    await lib.saveBatch([
      { sort: 'entity', id: plan.keep, kinds: [kinds.person], data: plan.data },
      ...plan.notes.map((n): BatchItem => ({ sort: 'entity', id: n.id, kinds: [kinds.note], data: noteData(n) }))
    ]);
    await lib.store.forget(plan.drop);
    return plan.drop.length + 1;
  }),

  takeOver: (refs, old) => serial(async () => {
    if (old.length === 0) return { taken: 0, stayed: 0 };
    const r = await ready();
    const e = await personFor(r, refs);
    /* Copied first, cleared after: nothing is lost in between. What a try before already copied is not copied twice. */
    const had = new Set(dataOf(r.lib).notes.filter((n) => n.whom === e.id).map((n) => n.text));
    const copy = old.filter((o) => !had.has(clip(o.text, TEXT_MAX)));
    if (copy.length > 0) await r.lib.saveBatch(copy.map((o): BatchItem => ({
      sort: 'entity', id: newId(), kinds: [r.kinds.note],
      data: noteData({ day: isDay(o.at.slice(0, 10)) ? o.at.slice(0, 10) : today(), text: clip(o.text, TEXT_MAX), whom: e.id, about: [], extra: {} })
    })));
    let taken = 0;
    for (const o of old) if (await clearOldNote(o.ref, o.text).catch(() => false)) taken += 1;
    return { taken, stayed: old.length - taken };
  })
};
