/**
 * THE ONE PICKER FOR A PASSAGE: search over everything that has words (books, quotations, Liturgia, songs, own texts and blocks, versions), then the
 * place or some words of it, then how it is written down. It stands wherever a passage goes in: a text, a point of a plan, a footnote, a slide, a
 * thought, a tower, a node, an arrangement. The words are always read from where they stand; what is stored: `put.ts`.
 */
import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkButton } from '../../ui/WorkButton';
import { isRevisionDraft } from '../finished';
import { calledIn, kindOf, str, type Lookup } from '../libraryKinds';
import { openedLibraryNames } from '../library';
import type { Entry, LibraryStore } from '../libraryStore';
import { openStores, storesNotOpen } from '../pointsAt';
import { plainUnits } from '../versions/divide';
import { groundOf, hasText, readPlace } from '../versions/load';
import { narrowed } from '../versions/make';
import { firstWords, langName, nameOf } from '../versions/names';
import { openAddress } from '../versions/open';
import type { Carrier, VUnit } from '../versions/types';
import { useOpenStores } from '../versions/useWorld';
import { asWording, wordFieldsOf } from '../versions/version';
import { WordMarks, type Marks } from '../versions/WordMarks';
import { wordSpans } from '../words';
import { markup, minuteAt, takenBy, toldApart, waysOf, type Picked } from './put';
import '../versions/versions.css';

const KINDS = ['work', 'quote', 'lit_text', 'wording', 'text', 'delivery'], MOST = 20;

export interface PassagePickProps {
  /** Without it the picker belongs to the page and stays open. */
  readonly onClose?: () => void;
  /** Into a text: what is written at the mark, and whether it stands in lines of its own. */
  readonly onMarkup?: (text: string, block: boolean) => void;
  /** Into a field: only these kinds. */
  readonly kinds?: readonly string[];
  readonly onSource?: (id: string, locator: string) => void;
  /** Into an arrangement. */
  readonly onCarrier?: (carrier: Carrier) => void;
  /** Where the text is written: the keys of its sources are used there. */
  readonly store?: LibraryStore;
  /** Words are marked in the text: only the place is written behind them. */
  readonly marked?: string;
  /** … or they are kept as a quotation of their own (the way it always was). */
  readonly onKeep?: () => void;
  /** In one line, as a point of a plan is: no quotation in lines of its own. */
  readonly oneLine?: boolean;
}

interface Read { readonly text: string; readonly carrier: Carrier; readonly units: readonly VUnit[] }

export function PassagePick({ onClose, onMarkup, kinds, onSource, onCarrier, store, marked = '', onKeep, oneLine = false }: PassagePickProps) {
  const t = useT(), { stores, stamp } = useOpenStores();
  const [query, setQuery] = useState(''), [chosen, setChosen] = useState<Entry | null>(null), [locator, setLocator] = useState(''), [read, setRead] = useState<Read | null | 'reading'>(null), [marks, setMarks] = useState<Marks>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ground = useMemo(() => groundOf(undefined), [stamp]), look = useMemo((): Lookup => ({ get: (id) => ground.get(id), byKey: () => undefined }), [ground]);
  /* a song of the Library is a work that has its words with it */
  const song = chosen !== null && chosen.kind === 'work' && str(chosen.data, 'lyrics') !== '' && !hasText(chosen.id, ground), book = chosen !== null && chosen.kind === 'work' && !song;
  const found = useMemo(() => {
    const ok = (e: Entry): boolean => !isRevisionDraft(e) && (e.kind !== 'work' && e.kind !== 'quote' ? e.kind === 'lit_text' || e.kind === 'wording' || wordFieldsOf(e).length > 0 : true);
    if (query.trim() === '') return stores.flatMap((s) => s.all().filter((e) => KINDS.includes(e.kind) && e.kind !== 'lit_text')).filter(ok).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8);
    return stores.flatMap((s) => s.ownSearch(query, KINDS)).filter(ok).sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind)).slice(0, MOST);
  }, [query, stamp]); // eslint-disable-line react-hooks/exhaustive-deps

  const apart = useMemo(() => toldApart(found.map((e) => {
    const v = asWording(e, look), at = v?.places[0], book = at === undefined ? undefined : look.get(at.work);
    return { id: e.id, name: `${e.kind} ${nameOf(e)}`, facts: [langName(v?.lang ?? ''), [book === undefined ? '' : nameOf(book as Entry), at?.locator ?? ''].filter((x) => x !== '').join(', '), openedLibraryNames().get(e.libraryId) ?? '', firstWords(v?.text ?? '')] };
  })), [found, look]);

  useEffect(() => {
    setMarks(null);
    if (chosen === null || (book && locator.trim() === '')) { setRead(null); return undefined; }
    let alive = true;
    setRead('reading');
    const wait = setTimeout(() => {
      void (async (): Promise<Read | null> => {
        if (book) { const got = await readPlace(chosen.id, locator.trim(), ground); return got === null || got.words.state !== 'same' ? null : { text: got.words.text, carrier: got.carrier, units: got.words.divisions[0]?.units ?? plainUnits(got.words.text) }; }
        const got = await openAddress({ entry: chosen.id, ...(song ? { lyrics: true as const } : {}) }, ground);
        if (got === null || got.words.state !== 'same' || got.version.carrier === null) return null;
        return { text: got.words.text, carrier: got.version.carrier, units: got.words.divisions[0]?.units ?? plainUnits(got.words.text) };
      })().catch(() => null).then((r) => { if (alive) setRead(r); });
    }, book ? 350 : 0);
    return () => { alive = false; clearTimeout(wait); };
  }, [chosen, locator, book, song, ground]);

  const got = read === null || read === 'reading' ? null : read, spans = useMemo(() => (got === null ? [] : wordSpans(got.text)), [got]);
  const picked: Picked | null = chosen === null ? null : {
    entry: chosen, whole: marks === null, text: got === null ? '' : marks === null ? got.text : got.text.slice(spans[marks[0]]![0], spans[marks[1]]![1]),
    locator: book ? locator.trim() : chosen.kind === 'delivery' && got !== null && marks !== null ? minuteAt(got.units, spans[marks[0]]![0]) : '',
    carrier: got === null ? null : marks === null ? got.carrier : narrowed(got.carrier, [marks[0] + 1, marks[1] + 1], got.text.slice(spans[marks[0]]![0], spans[marks[1]]![1]))
  };
  const token = (id: string): string => { const e = ground.get(id); return e === undefined || store === undefined ? id : calledIn(e, store); };
  const write = (how: Parameters<typeof markup>[1]) => { const made = markup(picked!, how, look, token, [t('passagePick.open'), t('passagePick.close')]); onMarkup!(made.text, made.block); };
  const field = picked === null || kinds === undefined ? null : takenBy(picked, kinds, look), closed = storesNotOpen(['books', 'liturgy', 'writing']).length;

  return (
    <div className="lib-cite-picker" role="dialog" aria-label={t('passagePick.title')} data-passage-pick=""
      /* it may stand inside a form of the page: Enter here must not send that */
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); }}>
      <div className="lib-cite-head"><strong>{t('passagePick.title')}</strong>{onClose !== undefined && <button type="button" className="wk-link-btn" onClick={onClose}>{t('common.close')}</button>}</div>
      {marked !== '' && <p className="ver-fact">{t('passagePick.behind', { words: firstWords(marked) })}{onKeep !== undefined && <> <button type="button" className="wk-link-btn" onClick={onKeep}>{t('scriptorium.tools.saveSelection')}</button></>}</p>}
      {chosen === null ? (
        <>
          <input autoFocus={onClose !== undefined} type="search" value={query} placeholder={t('passagePick.search')} aria-label={t('passagePick.search')} onChange={(e) => setQuery(e.target.value)} />
          <ul className="lib-cite-list">
            {found.map((e) => <li key={e.id}><button type="button" data-pick={e.id} onClick={() => { setChosen(e); setLocator(''); }}><span className="lib-option-kind">{kindOf(e.kind)?.label}</span> {nameOf(e)}{(apart.get(e.id) ?? '') !== '' && <small className="ver-fact" data-pick-apart=""> {apart.get(e.id)}</small>}</button></li>)}
            {found.length === 0 && <li className="wk-hint">{t('passagePick.nothing')}</li>}
          </ul>
          {closed > 0 && <WorkButton className="wk-link-btn" label={t('versions.openMore', { count: closed })} run={() => openStores(storesNotOpen(['books', 'liturgy', 'writing']))} />}
        </>
      ) : (
        <>
          <p><span className="lib-option-kind">{kindOf(chosen.kind)?.label}</span> {nameOf(chosen)} <button type="button" className="wk-link-btn" onClick={() => setChosen(null)}>{t('passagePick.other')}</button></p>
          {book && <label className="wk-field"><span>{t('passagePick.place')}</span><input autoFocus value={locator} placeholder={t(str(chosen.data, 'workType') === 'bible' ? 'scriptorium.tools.locatorBible' : 'scriptorium.tools.locatorPage')} onChange={(e) => setLocator(e.target.value)} /></label>}
          {read === 'reading' && <p role="status" className="ver-fact">{t('common.loading')}</p>}
          {read === null && (!book || locator.trim() !== '') && <p role="status" className="ver-fact">{t(book ? 'passagePick.noText' : 'passagePick.noWords')}</p>}
          {got !== null && <>
            <WordMarks text={got.text} units={got.units} marks={marks} onMarks={setMarks} label={t('versions.words.mark')} />
            <p className="ver-fact" role="status">{marks === null ? t('passagePick.all') : t('versions.words.marked', { words: firstWords(picked!.text) })}</p>
          </>}
          <div className="wk-actions">
            {onMarkup !== undefined && waysOf(picked!).filter((w) => (marked === '' || w === 'place') && !(oneLine && w === 'block')).map((w, i) => <button key={w} type="button" className={i === 0 ? 'wk-btn' : 'wk-btn wk-btn-quiet'} data-way={w} disabled={read === 'reading'} onClick={() => write(w)}>{t(`passagePick.way.${w}`)}</button>)}
            {onSource !== undefined && field !== null && <button type="button" className="wk-btn" data-way="source" onClick={() => onSource(field.id, field.locator)}>{t('passagePick.take')}</button>}
            {onCarrier !== undefined && <button type="button" className="wk-btn" data-way="carrier" disabled={picked!.carrier === null} onClick={() => { onCarrier(picked!.carrier!); setChosen(null); setQuery(''); }}>{t('passagePick.take')}</button>}
          </div>
          {onSource !== undefined && field === null && <p className="ver-fact">{t('passagePick.inNoBook')}</p>}
        </>
      )}
    </div>
  );
}
