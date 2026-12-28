/**
 * "CHANGE", IN PLACE (2026-12-28) — for whoever writes in the base, beside the box of an element, wherever a board is shown: another label on
 * this board, another card in its place, the words of the card everywhere, two that are the same become one, one that is two becomes two.
 * Whatever pointed at what was joined or split is listed here and asked again in the check of its sermon; nothing else is.
 */

import { useCallback, useMemo, useState, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { newId } from '../../../core/ids';
import type { LibraryStore } from '../../../library/libraryStore';
import { dateWords } from '../../../scriptorium/sermon';
import { askAgainWrites, pointingAt, type Written } from '../../../scriptorium/sermons/passages/check/checkAnswers';
import { sendAnswer, writtenBases } from '../../../scriptorium/sermons/passages/check/send';
import type { SaidAll } from '../../../scriptorium/sermons/passages/said';
import { templateOf } from '../../../pages/motion/scene/scheme/templates';
import { openedLibraryWrites } from '../../../library/library';
import { patternKeys } from '../../schema';
import type { CogitaLibrary } from '../../store';
import { homeIn, useWritings, type BoardBase } from '../bases';
import { changeItem, joinBoards, joinEntries, splitCard, stays, type Changes, type Place } from '../join';
import { proposedState, withoutShown } from '../proposal';
import { settle } from '../settle';
import { thingAt, rangeText } from './things';

/** The field of a kind that holds the words of a card: the first one its name is made of. */
export function wordsKey(lib: CogitaLibrary, id: string): string | null {
  const kind = lib.kind(lib.entity(id)?.kinds[0] ?? '');
  return kind === undefined ? null : patternKeys(kind.label).find((k) => kind.fields.some((f) => f.key === k)) ?? null;
}

/** New words for a card, a question or the name of a board: my own, so nothing about them waits. */
export function wordsWrites(base: BoardBase, id: string, words: string): Written<LibraryStore>[] {
  const store = writtenBases().find((s) => s.libraryId === homeIn(base.lib, id));
  const entry = base.lib.entry(id);
  const key = entry?.kind === 'board' ? 'name' : wordsKey(base.lib, id);
  if (store === undefined || entry === undefined || key === null) return [];
  if (proposedState(entry.data) !== null) return [{ store, ...settle(store.all(), new Map([[id, { yes: true, words: { [key]: words } }]])) }];
  return [{ store, save: [{ id, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data: { ...withoutShown(entry.data), [key]: words } }], remove: [] }];
}

/** `change` for a `BoardPlace`; `undefined`: this account only reads the base. */
export function useChange(base: BoardBase | null | undefined, said: SaidAll | null): ((board: string, item: string) => ReactNode) | undefined {
  const writings = useWritings();
  const change = useCallback((board: string, item: string) => (base == null ? null : <ChangeItem key={`${board} ${item}`} base={base} said={said} writings={writings} board={board} item={item} />), [base, said, writings]);
  return base == null || !openedLibraryWrites(base.lib.libraryId) ? undefined : change;
}

type Way = 'label' | 'words' | 'other' | 'same' | 'split';
const fold = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const stems = (s: string): Set<string> => new Set(fold(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3).map((w) => w.slice(0, 5)));

export function ChangeItem({ base, said, writings, board, item }: { base: BoardBase; said: SaidAll | null; writings: readonly LibraryStore[]; board: string; item: string }) {
  const t = useT();
  const { world, lib } = base;
  const [way, setWay] = useState<Way | null>(null);
  const [busy, setBusy] = useState(false);
  const thing = thingAt(world, board, item);
  const id = thing?.card ?? thing?.board;
  if (thing === null) return null;
  const card = thing.card === undefined ? undefined : world.card(thing.card);
  const name = card?.text ?? (thing.board === undefined ? thing.words : world.board(thing.board)?.name ?? '');
  const storeOf = (of: string): LibraryStore | undefined => writtenBases().find((s) => s.libraryId === homeIn(lib, of));

  const write = async (make: () => readonly Written<LibraryStore>[]) => {
    setBusy(true);
    const ok = await sendAnswer(make(), t('common.saved'));
    setBusy(false);
    if (ok) setWay(null);
  };
  const inBase = (of: string, make: (all: ReturnType<LibraryStore['all']>) => Changes): Written<LibraryStore>[] => { const store = storeOf(of); return store === undefined ? [] : [{ store, ...make(store.all()) }]; };
  const ways: Way[] = ['label', ...(id === undefined ? [] : ['words' as const]), ...(thing.card === undefined || item.includes('/') ? [] : ['other' as const]), ...(id === undefined ? [] : ['same' as const]), ...(thing.card === undefined || card?.gap === true ? [] : ['split' as const])];
  return (
    <section data-change-item={item}>
      <h4>{t('boards.change.title')}</h4>
      <p className="bd-chips">{ways.map((w) => <button key={w} type="button" className="ui-tag" aria-expanded={way === w} onClick={() => setWay(way === w ? null : w)} data-change-way={w}>{t(`boards.change.${w}`)}</button>)}</p>
      {way === 'label' && <Words key="label" start={thing.words} says={t('boards.change.labelSays')} busy={busy} empty onSave={(label) => void write(() => inBase(board, (all) => changeItem(all, board, item, { label: label === name ? '' : label })))} />}
      {way === 'words' && <Words key="words" start={name} says={t('boards.change.wordsSays')} busy={busy} onSave={(words) => void write(() => wordsWrites(base, id!, words))} />}
      {way === 'other' && <Find base={base} not={[id!]} like={name} what="card" busy={busy} onPick={(to) => void write(() => inBase(board, (all) => changeItem(all, board, item, { card: to })))} />}
      {way === 'same' && (
        <Same base={base} said={said} id={id!} what={thing.card === undefined ? 'board' : 'card'} name={name} busy={busy} onJoin={(to) => void write(() => {
          const store = storeOf(id!);
          if (store === undefined) return [];
          const all = store.all();
          const stay = stays(all, to, id!);
          const drop = stay === to ? id! : to;
          const label = nameOf(base, drop);
          const place = (form: string): string => templateOf(world.book, form).places[0]?.name ?? '';
          return [{ store, ...(thing.card === undefined ? joinBoards(all, stay, drop, { label, place }) : joinEntries(all, stay, drop, { label })) }, ...askAgainWrites(writings, pointingAt(said, [drop], world), t('boards.change.askJoined', { name: label, with: nameOf(base, stay) }))];
        })} />
      )}
      {way === 'split' && <Split base={base} said={said} card={thing.card!} name={name} busy={busy} onSplit={(words, places) => void write(() => {
        const entry = lib.entry(thing.card!);
        const key = wordsKey(lib, thing.card!);
        if (entry === undefined || key === null) return [];
        const data = Object.fromEntries(Object.entries(withoutShown(entry.data)).filter(([k]) => k === '_kinds' || !k.startsWith('_')));
        return [...inBase(thing.card!, (all) => splitCard(all, thing.card!, { id: newId(), kind: entry.kind, data: { ...data, [key]: words } }, places)), ...askAgainWrites(writings, pointingAt(said, [thing.card!], world), t('boards.change.askSplit', { name, new: words }))];
      })} />}
    </section>
  );
}

const nameOf = (base: BoardBase, id: string): string => base.world.card(id)?.text ?? base.world.board(id)?.name ?? '';

function Words({ start, says, busy, empty = false, onSave }: { start: string; says: string; busy: boolean; empty?: boolean; onSave: (words: string) => void }) {
  const t = useT();
  const [words, setWords] = useState(start);
  const now = words.trim();
  return (
    <form className="bd-change" onSubmit={(e) => { e.preventDefault(); if (now !== start.trim() && (empty || now !== '')) onSave(now); }}>
      <label className="wk-field"><span className="bd-muted">{says}</span><textarea className="wk-input" rows={2} value={words} onChange={(e) => setWords(e.target.value)} /></label>
      <button type="submit" className="wk-btn wk-btn-small" disabled={busy || now === start.trim() || (!empty && now === '')}>{t('common.save')}</button>
    </form>
  );
}

/** Another card or board of the base, the most alike first. */
export function Find({ base, not, like, what, busy, onPick }: { base: BoardBase; not: readonly string[]; like: string; what: 'card' | 'board' | 'issue'; busy: boolean; onPick: (id: string) => void }) {
  const t = useT();
  const { world } = base;
  const [find, setFind] = useState('');
  const all = useMemo(() => (what === 'card' ? world.cards().map((id) => ({ id, text: world.card(id)?.text ?? '' })) : what === 'board' ? [...world.boards.values()].map((b) => ({ id: b.id, text: b.name })) : [...world.issues.values()].map((i) => ({ id: i.id, text: [i.name, ...i.aliases].join(' · ') })))
    .filter((x) => x.text !== '' && !not.includes(x.id)), [world, what, not]);
  const wanted = fold(find.trim()).split(/\s+/).filter((x) => x !== '');
  const list = useMemo(() => {
    if (wanted.length > 0) return all.filter((x) => { const f = fold(x.text); return wanted.every((w) => f.includes(w)); }).sort((a, b) => a.text.length - b.text.length);
    const mine = stems(like);
    const near = (text: string): number => { let n = 0; for (const s of stems(text)) if (mine.has(s)) n += 1; return n; };
    return all.map((x) => ({ ...x, n: near(x.text) })).filter((x) => x.n > 0 || what === 'issue').sort((a, b) => b.n - a.n || a.text.localeCompare(b.text));
  }, [all, find, like, what]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="bd-change">
      <input type="search" className="wk-input" value={find} onChange={(e) => setFind(e.target.value)} placeholder={t('boards.list.search')} aria-label={t('boards.list.search')} />
      <ul className="bd-list">{list.slice(0, 6).map((x) => <li key={x.id}><button type="button" className="bd-row" disabled={busy} onClick={() => onPick(x.id)} data-find={x.id}>{x.text}</button></li>)}</ul>
      {list.length === 0 && wanted.length > 0 && <p className="bd-muted">{t('boards.list.notFound')}</p>}
    </div>
  );
}

function Asked({ said, base, ids }: { said: SaidAll | null; base: BoardBase; ids: readonly string[] }) {
  const t = useT();
  const list = useMemo(() => pointingAt(said, ids, base.world), [said, ids.join(), base.world]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = list.reduce((n, x) => n + x.passages.length, 0);
  if (count === 0) return <p className="bd-muted">{t('boards.change.noneAsked')}</p>;
  return (
    <div className="bd-muted" data-asked-again={count}>
      <p>{t('boards.change.asked', { count })}</p>
      <ul className="bd-list">{list.map((x) => <li key={x.delivery}>{[x.of.date === '' ? '' : dateWords(x.of.date, t.lang), x.of.title].filter((v) => v !== '').join(', ')}: {x.passages.map(rangeText).join(' · ')}</li>)}</ul>
    </div>
  );
}

function Same({ base, said, id, what, name, busy, onJoin }: { base: BoardBase; said: SaidAll | null; id: string; what: 'card' | 'board'; name: string; busy: boolean; onJoin: (to: string) => void }) {
  const t = useT();
  const [to, setTo] = useState<string | null>(null);
  const not = useMemo(() => [id], [id]);
  if (to === null) return <Find base={base} not={not} like={name} what={what} busy={busy} onPick={setTo} />;
  const all = writtenBases().find((s) => s.libraryId === homeIn(base.lib, id))?.all() ?? [];
  const stay = stays(all, to, id);
  const drop = stay === to ? id : to;
  /* two bases: each keeps its own */
  if (homeIn(base.lib, id) !== homeIn(base.lib, to)) return <p className="wk-note">{t('boards.change.otherBase')}</p>;
  return (
    <div className="bd-change">
      <p>{t('boards.change.joinSays', { stays: nameOf(base, stay), goes: nameOf(base, drop) })}</p>
      <Asked said={said} base={base} ids={[drop]} />
      <p className="wk-actions"><button type="button" className="wk-btn wk-btn-small" disabled={busy} onClick={() => onJoin(to)} data-join="">{t('boards.change.join')}</button><button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => setTo(null)}>{t('common.cancel')}</button></p>
    </div>
  );
}

type Stays = 'old' | 'new' | 'both';
function Split({ base, said, card, name, busy, onSplit }: { base: BoardBase; said: SaidAll | null; card: string; name: string; busy: boolean; onSplit: (words: string, places: readonly (Place & { readonly both?: boolean })[]) => void }) {
  const t = useT();
  const stands = base.world.standsOn(card);
  const [words, setWords] = useState('');
  const [at, setAt] = useState<Readonly<Record<string, Stays>>>({});
  const now = words.trim();
  const places = stands.flatMap((s) => { const a = at[`${s.board} ${s.item}`] ?? 'old'; return a === 'old' ? [] : [{ board: s.board, item: s.item, ...(a === 'both' ? { both: true } : {}) }]; });
  return (
    <form className="bd-change" onSubmit={(e) => { e.preventDefault(); if (now !== '' && now !== name) onSplit(now, places); }}>
      <label className="wk-field"><span className="bd-muted">{t('boards.change.splitSays', { name })}</span><textarea className="wk-input" rows={2} value={words} onChange={(e) => setWords(e.target.value)} /></label>
      {stands.map((s) => { const key = `${s.board} ${s.item}`; return (
        <label key={key} className="wk-field"><span className="bd-muted">{base.world.board(s.board)?.name}</span>
          <select value={at[key] ?? 'old'} onChange={(e) => setAt({ ...at, [key]: e.target.value as Stays })}>
            <option value="old">{t('boards.change.staysOld')}</option><option value="new">{t('boards.change.staysNew')}</option><option value="both">{t('boards.change.staysBoth')}</option>
          </select>
        </label>
      ); })}
      <Asked said={said} base={base} ids={[card]} />
      <button type="submit" className="wk-btn wk-btn-small" disabled={busy || now === '' || now === name} data-split="">{t('boards.change.split')}</button>
    </form>
  );
}
