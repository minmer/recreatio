/**
 * WHAT I KNOW ABOUT PEOPLE — THE TWO PLACES of the person window (Cogita package 3, joint 6 of People & Groups):
 * - `who` — the one line „who is this to me", written right there;
 * - `mine` — my notes about this person, newest first, one line to add another, and the connections in my own words, in
 *   both directions (the way back is computed from the claimant's side, decision 3).
 * Both stay folded when others may see (a class, a live lesson, a presentation: `foldedAtFirst`, People & Groups does it);
 * the notes also stand as lines in „last contact" (`registerTraces`) — not then. „Osoby" gets the one line per person and
 * the words its own search finds (`registerPersonLines`).
 *
 * Nothing of it anywhere else: my notes are a collection of their own (`notesSource.ts`), never in `loadedStores()`, never a
 * source of Ctrl K, of a snapshot, of a base's export or of the map (`app-notes-content-check.mjs`). No movement.
 */

import { useEffect, useId, useMemo, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from 'react';

import { fmtDate, t as tr, useT, type T } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { ForgetEntry } from '../../library/ForgetEntry';
import type { LibraryStore } from '../../library/libraryStore';
import type { OldNoteText } from '../../people/notesDoc';
import { registerPersonLines } from '../../people/peopleList';
import { GroupName, PersonName } from '../../people/PersonName';
import { closeSheet, sheetNow } from '../../people/personStore';
import { refKey, type PersonRef } from '../../people/refs';
import { registerPersonPlace, type PersonInput, type SectionResult } from '../../people/sections';
import { registerTraces } from '../../people/traces';
import { viewPath } from '../../routes';
import { ask, toast } from '../../ui/dialogs';
import { FIELD_TYPE_LABEL, type FieldDef, type FieldType } from '../schema';
import {
  firstLine, forgetPlan, isDay, knownBack, knownWords, LINE_MAX, noteTime, personLinesOf, personNoteOf, refOf, TEXT_MAX, today, WORD_MAX,
  type NoteShown, type NotesData, type PersonNote, type Shown
} from './notesModel';
import { dataOf, kindsOf, ownFields, personNotes } from './personNotes';
import {
  findTargetsNow, hrefNow, namesNow, notesAllowed, notesLib, notesLibNow, notesTick, oldNotesNow, subscribeNotesLib, type Target
} from './notesSource';
import './notes.css';

/* -- Shared ---------------------------------------------------------------------------------------------------------------- */

/** What the owner may add as a field of their own. */
const ADDABLE: readonly FieldType[] = ['line', 'text', 'date', 'number', 'url'];

const messageOf = (e: unknown): string => (e instanceof WorkspaceError ? e.message : tr('cogitaNotes.failed'));

const dayShown = (day: string, t: T): string => (isDay(day) ? fmtDate(new Date(`${day}T12:00:00`), { day: 'numeric', month: 'short', year: 'numeric' }, t.lang) : day);

/** My notes as they are now — drawn again at every change of the collection. */
function useNotes(): { readonly data: NotesData; readonly store: LibraryStore | null } {
  useSyncExternalStore(subscribeNotesLib, notesTick, notesTick);
  const lib = notesLibNow();
  return { data: dataOf(lib), store: lib?.store ?? null };
}

/** What these addresses are called, so far as this browser may know (read each time, never stored for a person). */
function useNames(addresses: readonly string[]): ReadonlyMap<string, string> {
  const key = [...new Set(addresses)].sort().join('\n');
  const [names, setNames] = useState<ReadonlyMap<string, string>>(() => new Map());
  useEffect(() => {
    if (key === '') return undefined;
    let live = true;
    void namesNow(key.split('\n')).then((m) => { if (live) setNames(m); }, () => undefined);
    return () => { live = false; };
  }, [key]);
  return names;
}

/** May others see the window now (opened from a class, a live lesson, a presentation)? */
function othersMaySee(): boolean {
  const open = sheetNow().open;
  return open !== null && open.kind === 'person' && open.hint.from !== undefined && open.hint.from !== null;
}

/** A thing a connection or a note leads to: a person or a group opens its window, a text or a tower its page. */
function TargetName({ address, label, names }: { address: string; label: string | null; names: ReadonlyMap<string, string> }) {
  const t = useT();
  const ref = refOf(address);
  const name = names.get(address) ?? null;
  if (ref !== null) return <PersonName refs={ref}>{name ?? t('cogitaNotes.target.someone')}</PersonName>;
  if (address.startsWith('area:')) {
    const areaId = address.slice('area:'.length).split('#')[0]!;
    return <GroupName areaId={areaId} name={name ?? label}>{name ?? label ?? t('cogitaNotes.target.group')}</GroupName>;
  }
  const text = name ?? label ?? t(address.startsWith('event:') ? 'cogitaNotes.target.event' : 'cogitaNotes.target.thing');
  const href = hrefNow(address);
  return href === null ? <span>{text}</span> : <a className="wk-link" href={href} onClick={closeSheet}>{text}</a>;
}

/** Choosing what a connection (or a note) leads to: what Ctrl K finds, the groups, the open bases — or an address. */
function TargetPick({ label, onPick, exclude = [] }: { label: string; onPick: (target: Target) => void; exclude?: readonly string[] }) {
  const t = useT();
  const id = useId();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<readonly Target[] | null>(null);
  const [active, setActive] = useState(0);
  const without = exclude.join('\n');

  useEffect(() => {
    const q = query.trim();
    if (q === '') { setFound(null); return undefined; }
    let live = true;
    const timer = setTimeout(() => {
      const out = new Set(without.split('\n'));
      void findTargetsNow(q).then(
        (list) => { if (live) { setFound(list.filter((x) => !out.has(x.address))); setActive(0); } },
        () => { if (live) setFound([]); }
      );
    }, 200);
    return () => { live = false; clearTimeout(timer); };
  }, [query, without]);

  const open = found !== null && query.trim() !== '';
  const pick = (target: Target) => { onPick(target); setQuery(''); setFound(null); };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, found.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); const x = found[active]; if (x !== undefined) pick(x); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setQuery(''); setFound(null); }
  };

  return (
    <div className="wk-notes-stack">
      <label className="wk-field">
        <span>{label}</span>
        <input
          type="text" role="combobox" autoComplete="off" value={query} placeholder={t('cogitaNotes.links.toPlaceholder')}
          aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={open && found.length > 0 ? `${id}-${active}` : undefined}
          onChange={(e) => setQuery(e.target.value)} onKeyDown={onKey} data-notes-pick=""
        />
      </label>
      {open && found.length === 0 && <p className="wk-side-quiet" role="status">{t('cogitaNotes.links.nothing')}</p>}
      {open && found.length > 0 && (
        <ul className="wk-notes-options" role="listbox" id={`${id}-list`} aria-label={label}>
          {found.map((x, i) => (
            <li key={x.address} id={`${id}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(x)} data-notes-option={x.address}>
              <span>{x.label}</span>
              <span className="wk-side-quiet">{x.kind}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A field the owner added, as an input. */
function FieldInput({ field, value, onChange, onBlur }: { field: FieldDef; value: string; onChange: (v: string) => void; onBlur?: () => void }) {
  const props = { value, onChange: (e: { target: { value: string } }) => onChange(e.target.value), onBlur };
  return (
    <label className="wk-field">
      <span>{field.label}</span>
      {field.type === 'text'
        ? <textarea rows={2} {...props} />
        : <input type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : field.type === 'url' ? 'url' : 'text'} {...props} />}
    </label>
  );
}

const fieldText = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'string' || typeof v === 'number' ? String(v) : JSON.stringify(v));
const fieldValue = (field: FieldDef, s: string): unknown => {
  const clean = s.trim();
  if (clean === '') return null;
  if (field.type === 'number') { const n = Number(clean.replace(',', '.')); return Number.isFinite(n) ? n : null; }
  return field.type === 'text' ? s.replace(/\r\n?/g, '\n').trim() : clean;
};

function FieldShown({ field, value }: { field: FieldDef; value: unknown }) {
  const t = useT();
  const text = fieldText(value);
  if (text === '') return null;
  const shown = field.type === 'date' ? dayShown(text, t) : text;
  return (
    <span className="wk-side-quiet">
      {field.label}{': '}
      {field.type === 'url' && /^https?:\/\//.test(text) ? <a className="wk-link" href={text} target="_blank" rel="noreferrer noopener">{shown}</a> : shown}
    </span>
  );
}

/* -- „Who" ----------------------------------------------------------------------------------------------------------------- */

function WhoView({ input }: { data: null; input: PersonInput }) {
  const t = useT();
  const { data } = useNotes();
  const note = personNoteOf(data, input.refs);
  const line = note?.line ?? '';
  const [draft, setDraft] = useState(line);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (!typing) setDraft(line); }, [line, typing]);

  const save = async () => {
    setTyping(false);
    if (draft.trim().replace(/\s+/g, ' ') === line) return;
    try { await personNotes.setLine(input.refs, draft); setError(null); } catch (e) { setError(messageOf(e)); }
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
    if (e.key === 'Escape' && draft !== line) { e.preventDefault(); e.stopPropagation(); setDraft(line); setTyping(false); }
  };
  const others = note === null ? [] : note.lines.filter((l) => l.id !== note.ids[0]);

  return (
    <div className="wk-notes" data-notes-who="">
      <input
        className="wk-notes-line" type="text" value={draft} maxLength={LINE_MAX} autoComplete="off"
        aria-label={t('cogitaNotes.who.label')} placeholder={t('cogitaNotes.who.placeholder')}
        onFocus={() => setTyping(true)} onChange={(e) => { setTyping(true); setDraft(e.target.value); }}
        onBlur={() => void save()} onKeyDown={onKey} data-notes-line=""
      />
      {others.map((o) => <p key={o.id} className="wk-side-quiet">{t('cogitaNotes.who.other', { line: o.line })}</p>)}
      {error !== null && <p className="wk-warn" role="alert">{error}</p>}
    </div>
  );
}

/* -- „My notes and connections" ------------------------------------------------------------------------------------------- */

function OldNotes({ refs }: { refs: PersonRef[] }) {
  const t = useT();
  const keys = useMemo(() => new Set(refs.map(refKey)), [refs]);
  const [old, setOld] = useState<OldNoteText[] | null>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void oldNotesNow().then((all) => { if (live) setOld(all.filter((o) => keys.has(refKey(o.ref)))); }, () => { if (live) setOld([]); });
    return () => { live = false; };
  }, [keys, round]);

  if (old === null || old.length === 0) return null;
  const take = async () => {
    setBusy(true);
    try {
      const done = await personNotes.takeOver(refs, old);
      toast(t('cogitaNotes.takeOver.done', { count: done.taken }));
      if (done.stayed > 0) toast(t('cogitaNotes.takeOver.stayed', { count: done.stayed }), { kind: 'error' });
    } catch (e) {
      toast(messageOf(e), { kind: 'error' });
    } finally {
      setBusy(false);
      setRound((n) => n + 1);
    }
  };
  return (
    <div className="wk-notes-offer" data-notes-old="">
      <p>{t('cogitaNotes.takeOver.ask', { count: old.length })}</p>
      <ul className="wk-side-list">
        {old.map((o, i) => (
          <li key={i}>
            <span className="wk-side-main"><span className="wk-side-quote">{o.text}</span></span>
            {isDay(o.at.slice(0, 10)) && <span className="wk-side-quiet">{dayShown(o.at.slice(0, 10), t)}</span>}
          </li>
        ))}
      </ul>
      <p className="wk-side-quiet">{t('cogitaNotes.takeOver.body')}</p>
      <div className="wk-side-actions">
        <button type="button" className="wk-btn wk-btn-small" disabled={busy} onClick={() => void take()} data-notes-take="">{t('cogitaNotes.takeOver.button')}</button>
      </div>
    </div>
  );
}

function MergeOffer({ refs, count }: { refs: PersonRef[]; count: number }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const merge = async () => {
    const yes = await ask({ title: t('cogitaNotes.merge.ask'), body: <p>{t('cogitaNotes.merge.body')}</p>, confirm: t('cogitaNotes.merge.confirm') });
    if (!yes) return;
    setBusy(true);
    try { await personNotes.merge(refs); toast(t('cogitaNotes.merge.done')); } catch (e) { toast(messageOf(e), { kind: 'error' }); } finally { setBusy(false); }
  };
  return (
    <div className="wk-notes-offer" data-notes-merge="">
      <p>{t('cogitaNotes.merge.lead', { count })}</p>
      <div className="wk-side-actions">
        <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy} onClick={() => void merge()}>{t('cogitaNotes.merge.button')}</button>
      </div>
    </div>
  );
}

function AddNote({ refs }: { refs: PersonRef[] }) {
  const t = useT();
  const [text, setText] = useState('');
  const [day, setDay] = useState(() => today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() === '' || busy) return;
    setBusy(true);
    try { await personNotes.addNote(refs, text, day); setText(''); setDay(today()); setError(null); } catch (err) { setError(messageOf(err)); } finally { setBusy(false); }
  };
  return (
    <>
      <form className="wk-notes-add" onSubmit={(e) => void add(e)} data-notes-add="">
        <input
          className="wk-notes-text" type="text" value={text} maxLength={TEXT_MAX} autoComplete="off"
          aria-label={t('cogitaNotes.add.label')} placeholder={t('cogitaNotes.add.placeholder')} onChange={(e) => setText(e.target.value)}
        />
        <input type="date" value={day} aria-label={t('cogitaNotes.add.day')} onChange={(e) => setDay(e.target.value)} />
        <button type="submit" className="wk-btn wk-btn-small" disabled={busy || text.trim() === ''}>{t('cogitaNotes.add.button')}</button>
      </form>
      {error !== null && <p className="wk-warn" role="alert">{error}</p>}
    </>
  );
}

function NoteItem({ note, fields, store, names }: { note: NoteShown; fields: readonly FieldDef[]; store: LibraryStore | null; names: ReadonlyMap<string, string> }) {
  const t = useT();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.text);
  const [day, setDay] = useState(note.day);
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [about, setAbout] = useState<readonly string[]>(note.about);
  const [labels, setLabels] = useState<ReadonlyMap<string, string>>(() => new Map());
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    setText(note.text); setDay(note.day); setAbout(note.about); setError(null);
    setExtra(Object.fromEntries(fields.map((f) => [f.key, fieldText(note.extra[f.key])])));
    setEditing(true);
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() === '') { setError(t('cogitaNotes.note.empty')); return; }
    try {
      await personNotes.changeNote(note.id, {
        text, day: isDay(day) ? day : note.day, about,
        extra: Object.fromEntries(fields.map((f) => [f.key, fieldValue(f, extra[f.key] ?? '')]))
      });
      setEditing(false);
    } catch (err) {
      setError(messageOf(err));
    }
  };
  const onKey = (e: KeyboardEvent<HTMLFormElement>) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setEditing(false); }
  };

  if (editing) {
    return (
      <li data-note={note.id}>
        <form className="wk-notes-edit" onSubmit={(e) => void save(e)} onKeyDown={onKey}>
          <label className="wk-field">
            <span>{t('cogitaNotes.note.text')}</span>
            <textarea rows={3} value={text} maxLength={TEXT_MAX} onChange={(e) => setText(e.target.value)} />
          </label>
          <label className="wk-field">
            <span>{t('cogitaNotes.add.day')}</span>
            <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
          {fields.map((f) => <FieldInput key={f.key} field={f} value={extra[f.key] ?? ''} onChange={(v) => setExtra((was) => ({ ...was, [f.key]: v }))} />)}
          {about.length > 0 && (
            <ul className="wk-notes-about" aria-label={t('cogitaNotes.note.about')}>
              {about.map((a) => (
                <li key={a}>
                  <TargetName address={a} label={labels.get(a) ?? null} names={names} />{' '}
                  <button type="button" className="wk-link-btn" onClick={() => setAbout((was) => was.filter((x) => x !== a))}>{t('common.remove')}</button>
                </li>
              ))}
            </ul>
          )}
          <TargetPick label={t('cogitaNotes.note.aboutAdd')} exclude={about}
            onPick={(x) => { setAbout((was) => [...was, x.address]); setLabels((was) => new Map([...was, [x.address, x.label]])); }} />
          {error !== null && <p className="wk-warn" role="alert">{error}</p>}
          <div className="wk-side-actions">
            <button type="submit" className="wk-btn wk-btn-small">{t('common.save')}</button>
            <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => setEditing(false)}>{t('common.cancel')}</button>
          </div>
        </form>
      </li>
    );
  }
  return (
    <li data-note={note.id}>
      <span className="wk-side-main">
        <span className="wk-side-quote">{note.text}</span>
        {fields.map((f) => <FieldShown key={f.key} field={f} value={note.extra[f.key]} />)}
        {note.about.length > 0 && (
          <span className="wk-side-quiet">
            {t('cogitaNotes.note.about')}{': '}
            {note.about.map((a, i) => <span key={a}>{i > 0 && ', '}<TargetName address={a} label={null} names={names} /></span>)}
          </span>
        )}
      </span>
      <span className="wk-side-quiet">{dayShown(note.day, t)}</span>
      <span className="wk-side-actions">
        <button type="button" className="wk-link-btn" onClick={start}>{t('common.edit')}</button>
        {store !== null && <ForgetEntry store={store} ids={[note.id]} />}
      </span>
    </li>
  );
}

function LinkItem({ link, names }: { link: Shown; names: ReadonlyMap<string, string> }) {
  const t = useT();
  const remove = async () => {
    const yes = await ask({ title: t('cogitaNotes.links.removeAsk'), confirm: t('common.remove'), danger: true });
    if (!yes) return;
    try { await personNotes.disconnect(link.entry, link.index); } catch (e) { toast(messageOf(e), { kind: 'error' }); }
  };
  return (
    <li data-notes-link={link.dir}>
      <span className="wk-side-main">
        <span>
          {link.theirs
            ? <><TargetName address={link.other} label={link.label} names={names} />{' · '}{t('cogitaNotes.links.theirs', { word: link.word })}</>
            : <><span className="wk-notes-word">{link.word}</span>{' · '}<TargetName address={link.other} label={link.label} names={names} /></>}
        </span>
        {link.dir === 'in' && <span className="wk-side-quiet">{t(link.theirs ? 'cogitaNotes.links.theirWord' : 'cogitaNotes.links.wayBack')}</span>}
      </span>
      {link.day !== null && <span className="wk-side-quiet">{dayShown(link.day, t)}</span>}
      <span className="wk-side-actions">
        <button type="button" className="wk-link-btn" onClick={() => void remove()}>{t('common.remove')}</button>
      </span>
    </li>
  );
}

function ConnectForm({ refs, data }: { refs: PersonRef[]; data: NotesData }) {
  const t = useT();
  const id = useId();
  const [word, setWord] = useState('');
  const [target, setTarget] = useState<Target | null>(null);
  const [day, setDay] = useState('');
  const [back, setBack] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const words = useMemo(() => knownWords(data), [data]);

  const toPerson = target !== null && refOf(target.address) !== null;
  const said = word.trim();
  const known = toPerson && said !== '' ? knownBack(data, said) : null;
  const askBack = toPerson && said !== '' && (known === null || back !== null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (said === '' || target === null) { setError(t('cogitaNotes.links.invalid')); return; }
    setBusy(true);
    try {
      const way = toPerson ? (back ?? known ?? '') : undefined;
      await personNotes.connect(refs, said, target.address, way, { ...(isDay(day) ? { day } : {}), ...(toPerson ? {} : { label: target.label }) });
      setWord(''); setTarget(null); setDay(''); setBack(null); setError(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="wk-notes-connect" onSubmit={(e) => void submit(e)} data-notes-connect="">
      <div className="wk-notes-pair">
        <label className="wk-field">
          <span>{t('cogitaNotes.links.word')}</span>
          <input type="text" value={word} maxLength={WORD_MAX} list={`${id}-words`} autoComplete="off" placeholder={t('cogitaNotes.links.wordPlaceholder')}
            onChange={(e) => { setWord(e.target.value); setBack(null); }} data-notes-word="" />
          <datalist id={`${id}-words`}>{words.map((w) => <option key={w} value={w} />)}</datalist>
        </label>
        <label className="wk-field">
          <span>{t('cogitaNotes.links.day')}</span>
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </label>
      </div>
      {target === null
        ? <TargetPick label={t('cogitaNotes.links.to')} exclude={refs.map(refKey)} onPick={setTarget} />
        : (
          <p className="wk-notes-chosen" data-notes-chosen={target.address}>
            <span className="wk-side-quiet">{t('cogitaNotes.links.to')}{': '}</span>
            <span>{target.label}</span>
            <span className="wk-side-quiet">{target.kind}</span>
            <button type="button" className="wk-link-btn" onClick={() => setTarget(null)}>{t('cogitaNotes.links.change')}</button>
          </p>
        )}
      {toPerson && said !== '' && !askBack && known !== null && (
        <p className="wk-side-quiet" data-notes-back-known="">
          {t('cogitaNotes.links.backKnown', { back: known })}{' '}
          <button type="button" className="wk-link-btn" onClick={() => setBack(known)}>{t('cogitaNotes.links.change')}</button>
        </p>
      )}
      {askBack && (
        <label className="wk-field">
          <span>{t('cogitaNotes.links.back', { word: said, name: target.label })}</span>
          <input type="text" value={back ?? ''} maxLength={WORD_MAX} autoComplete="off" list={`${id}-words`} placeholder={t('cogitaNotes.links.backPlaceholder')}
            onChange={(e) => setBack(e.target.value)} data-notes-back="" />
          <span className="wk-side-quiet">{t('cogitaNotes.links.backHint')}</span>
        </label>
      )}
      {error !== null && <p className="wk-warn" role="alert">{error}</p>}
      <div className="wk-side-actions">
        <button type="submit" className="wk-btn wk-btn-small" disabled={busy}>{t('cogitaNotes.links.button')}</button>
      </div>
    </form>
  );
}

function PersonField({ refs, field, value }: { refs: PersonRef[]; field: FieldDef; value: unknown }) {
  const shown = fieldText(value);
  const [draft, setDraft] = useState(shown);
  useEffect(() => { setDraft(shown); }, [shown]);
  const commit = () => {
    if (draft === shown) return;
    void personNotes.setField(refs, field.key, fieldValue(field, draft)).catch((e: unknown) => toast(messageOf(e), { kind: 'error' }));
  };
  return <FieldInput field={field} value={draft} onChange={setDraft} onBlur={commit} />;
}

function AddField() {
  const t = useT();
  const [label, setLabel] = useState('');
  const [type, setType] = useState<FieldType>('line');
  const [which, setWhich] = useState<'person' | 'note'>('person');
  const [error, setError] = useState<string | null>(null);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    try { await personNotes.addField(which, label, type); setLabel(''); setError(null); } catch (err) { setError(messageOf(err)); }
  };
  return (
    <form className="wk-notes-stack" onSubmit={(e) => void add(e)} data-notes-add-field="">
      <div className="wk-notes-pair">
        <label className="wk-field">
          <span>{t('cogitaNotes.fields.label')}</span>
          <input type="text" value={label} maxLength={120} autoComplete="off" onChange={(e) => setLabel(e.target.value)} />
        </label>
        <label className="wk-field">
          <span>{t('cogitaNotes.fields.type')}</span>
          <select value={type} onChange={(e) => setType(e.target.value as FieldType)}>
            {ADDABLE.map((x) => <option key={x} value={x}>{t(FIELD_TYPE_LABEL[x])}</option>)}
          </select>
        </label>
        <label className="wk-field">
          <span>{t('cogitaNotes.fields.for')}</span>
          <select value={which} onChange={(e) => setWhich(e.target.value === 'note' ? 'note' : 'person')}>
            <option value="person">{t('cogitaNotes.fields.forPerson')}</option>
            <option value="note">{t('cogitaNotes.fields.forNote')}</option>
          </select>
        </label>
      </div>
      {error !== null && <p className="wk-warn" role="alert">{error}</p>}
      <div className="wk-side-actions">
        <button type="submit" className="wk-btn wk-btn-line wk-btn-small">{t('cogitaNotes.fields.button')}</button>
      </div>
    </form>
  );
}

function ForgetPerson({ refs, data }: { refs: PersonRef[]; data: NotesData }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const forget = async () => {
    const plan = forgetPlan(data, refs);
    const links = plan.rewrite.reduce((n, r) => n + r.entry.links.length - r.links.length, 0);
    const yes = await ask({
      title: t('cogitaNotes.forget.ask'),
      body: (
        <>
          <p>{t('cogitaNotes.forget.goes', { count: plan.entries.length })}</p>
          {links > 0 && <p>{t('cogitaNotes.forget.links', { count: links })}</p>}
          <p>{t('cogitaNotes.forget.stays')}</p>
          <p className="wk-warn">{t('libraryData.forget.backups')}</p>
        </>
      ),
      confirm: t('cogitaNotes.forget.confirm'),
      danger: true
    });
    if (!yes) return;
    setBusy(true);
    try { await personNotes.forget(refs); toast(t('cogitaNotes.forget.done')); } catch (e) { toast(messageOf(e), { kind: 'error' }); } finally { setBusy(false); }
  };
  return (
    <button type="button" className="wk-link-btn wk-danger-link wk-notes-forget" disabled={busy} onClick={() => void forget()} data-notes-forget="">
      {t('cogitaNotes.forget.button')}
    </button>
  );
}

function MineView({ input }: { data: null; input: PersonInput }) {
  const t = useT();
  const { data, store } = useNotes();
  const note: PersonNote | null = personNoteOf(data, input.refs);
  const kinds = kindsOf(notesLibNow());
  const personFields = kinds === null ? [] : ownFields(kinds.person, 'person');
  const noteFields = kinds === null ? [] : ownFields(kinds.note, 'note');
  const names = useNames(note === null ? [] : [...note.links.map((l) => l.other), ...note.notes.flatMap((n) => n.about)]);

  return (
    <div className="wk-notes" data-notes-mine="">
      <OldNotes refs={input.refs} />
      {note !== null && note.ids.length > 1 && <MergeOffer refs={input.refs} count={note.ids.length} />}

      <AddNote refs={input.refs} />
      {note !== null && note.notes.length > 0
        ? (
          <ul className="wk-side-list wk-notes-list" data-notes-list="">
            {note.notes.map((n) => <NoteItem key={n.id} note={n} fields={noteFields} store={store} names={names} />)}
          </ul>
        )
        : <p className="wk-side-quiet">{t('cogitaNotes.note.none')}</p>}

      <div className="wk-notes-stack">
        <p className="wk-side-sub">{t('cogitaNotes.links.title')}</p>
        {note !== null && note.links.length > 0
          ? <ul className="wk-side-list wk-notes-list" data-notes-links="">{note.links.map((l) => <LinkItem key={`${l.dir}:${l.entry}:${l.index}`} link={l} names={names} />)}</ul>
          : <p className="wk-side-quiet">{t('cogitaNotes.links.none')}</p>}
        <ConnectForm refs={input.refs} data={data} />
      </div>

      <details className="wk-fold" data-notes-fields="">
        <summary>{t('cogitaNotes.fields.title')}</summary>
        <div className="wk-notes-stack">
          <p className="wk-side-quiet">{t('cogitaNotes.fields.lead')}</p>
          {personFields.map((f) => <PersonField key={f.key} refs={input.refs} field={f} value={note?.extra[f.key]} />)}
          {noteFields.length > 0 && <p className="wk-side-quiet">{t('cogitaNotes.fields.onNotes', { names: noteFields.map((f) => f.label).join(', ') })}</p>}
          <AddField />
        </div>
      </details>

      {note !== null && <ForgetPerson refs={input.refs} data={data} />}
      <p className="wk-side-quiet">{t('cogitaNotes.private')}</p>
    </div>
  );
}

/* -- Joining the window --------------------------------------------------------------------------------------------------- */

/** Both places: away when this account may not keep notes (decision 8); otherwise there, even before the first note. */
async function loadPlace(): Promise<SectionResult<null>> {
  if (!notesAllowed()) return { state: 'none' };
  await notesLib();
  return { state: 'shown', data: null, locked: false };
}

registerPersonPlace<null>('who', { load: loadPlace, View: WhoView });
registerPersonPlace<null>('mine', { load: loadPlace, View: MineView });

/** „Last contact": my notes, by their day — never while others may see the window. */
registerTraces({
  id: 'notes',
  async load(refs) {
    if (refs.length === 0 || !notesAllowed() || othersMaySee()) return { lines: [] };
    const note = personNoteOf(dataOf(await notesLib()), refs);
    const open = viewPath('people', refKey(refs[0]!));
    return { lines: (note?.notes ?? []).map((n) => ({ at: noteTime(n), what: tr('cogitaNotes.trace', { text: firstLine(n.text) }), open })) };
  }
});

/** „Osoby": the one line per person, and the words its search finds. */
registerPersonLines(async () => (notesAllowed() ? personLinesOf(dataOf(await notesLib())) : { lines: new Map(), words: new Map() }));
