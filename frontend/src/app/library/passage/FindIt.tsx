/**
 * "FIND IT IN YOUR COPY" — for everybody, without an account, in words a child of twelve understands: how the passage begins, in which chapter, how far
 * into it. An e-book: the words to type into its search. A printed book: first and last page of the CHAPTER, and it says on about which page to look.
 * What was found stays on this device and makes the next answer better (`keep.ts`); for everybody only when somebody who may write there confirms it.
 */
import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { toast } from '../../ui/dialogs';
import type { EditionPages } from './entry';
import { guessPage, guessTime } from './estimate';
import type { Hints } from './hintWords';
import { keepMyCopy, myCopy, withHit, type MyCopy } from './keep';
import { secondsOf, timeText } from '../../scriptorium/sermon';
import './passage.css';

export const copyText = (text: string, done: string, failed: string): void => { void navigator.clipboard.writeText(text).then(() => toast(done, { kind: 'ok' }), () => toast(failed)); };
const whole = (text: string): number | null => { const n = Number(text.trim()); return /^\d{1,5}$/.test(text.trim()) && n > 0 ? n : null; };
/** The chapter as the device remembers it: its number says more than its title. */
export const chapterKey = (h: Hints): string => [h.chapter?.volume ?? '', h.chapter?.number ?? '', h.chapter?.number === undefined ? h.chapter?.label ?? '' : ''].join('|');
/** "Rozdział 4", "IV.": the number says it already. */
const ONLY_A_NUMBER = /^\s*(?:rozdzia\S*|rozdz\.?|chapter|kapitel|caput)?\s*(?:\d+|[ivxlc]+)\s*\.?\s*$/iu;
const howFar = (p: number): string => (p < 4 ? 'start' : p < 40 ? 'early' : p <= 60 ? 'middle' : p < 95 ? 'late' : 'end');

export function FindIt({ hints, work, scene = '', editions = [], start, onConfirm }: {
  hints: Hints;
  /** By this the device remembers the copy: the work. */
  work: string;
  scene?: string;
  editions?: readonly EditionPages[];
  start?: 'print' | 'ebook';
  /** Somebody who may write there: says it for everybody. */
  onConfirm?: (edition: EditionPages) => Promise<boolean>;
}) {
  const t = useT();
  const [mine, setMine] = useState<MyCopy>(() => myCopy(work));
  const kind = mine.kind ?? start ?? 'print';
  const keep = (next: MyCopy): boolean => { setMine(next); return keepMyCopy(work, next); };
  const { chapter, percent } = hints, title = chapter === undefined ? '' : [chapter.volume === undefined ? '' : t('passage.find.volume', { n: chapter.volume }), chapter.number === undefined ? '' : String(chapter.number), chapter.label === undefined || (chapter.number !== undefined && ONLY_A_NUMBER.test(chapter.label)) ? '' : `„${chapter.label}”`].filter((x) => x !== '').join(', ');
  return (
    <section className="psg-find" data-find-it="">
      <h2 className="wk-h2">{t('passage.find.title')}</h2>
      <fieldset className="psg-kinds psg-noprint">
        <legend>{t('passage.find.which')}</legend>
        {(['print', 'ebook', 'audio'] as const).map((k) => (
          <label key={k} className="psg-kind"><input type="radio" name={`psg-${work}`} checked={kind === k} onChange={() => keep({ ...mine, kind: k })} data-find-kind={k} />{t(`passage.find.${k}`)}</label>
        ))}
      </fieldset>
      <dl className="psg-facts">
        {scene !== '' && <div><dt>{t('passage.find.scene')}</dt><dd>{scene}</dd></div>}
        {hints.first !== undefined && <div><dt>{t('passage.find.begins')}</dt><dd className="psg-said" data-find-first="">„{hints.first}…”</dd></div>}
        {hints.last !== undefined && <div><dt>{t('passage.find.ends')}</dt><dd className="psg-said">„…{hints.last}”</dd></div>}
        {title !== '' && <div><dt>{t('passage.find.chapter')}</dt><dd><span data-find-chapter="">{title}</span>{chapter?.number !== undefined && hints.first !== undefined && <small className="psg-quiet"> · {t('passage.find.chapterMay')}</small>}</dd></div>}
        {percent !== undefined && title !== '' && (
          <div>
            <dt>{t(`passage.find.${howFar(percent)}`)}</dt>
            <dd><svg className="psg-bar" viewBox="0 0 100 1" preserveAspectRatio="none" role="img" aria-label={t('passage.find.bar', { percent: Math.round(percent) })}><rect width={Math.max(1, Math.min(100, percent))} height={1} /></svg></dd>
          </div>
        )}
        {hints.paragraph !== undefined && <div><dt>{t('passage.find.paragraph')}</dt><dd>{hints.paragraph} <small className="psg-quiet">· {t('passage.counted')}</small></dd></div>}
        {(hints.around ?? []).length > 0 && <div><dt>{t('passage.find.near')}</dt><dd>{hints.around!.join(' · ')}</dd></div>}
      </dl>
      {kind === 'ebook' && <Ebook hints={hints} />}
      {kind === 'print' && <Printed hints={hints} mine={mine} keep={keep} editions={editions} onConfirm={onConfirm} />}
      {kind === 'audio' && <Audio hints={hints} mine={mine} keep={keep} />}
    </section>
  );
}

function Ebook({ hints }: { hints: Hints }) {
  const t = useT();
  const words = hints.search ?? hints.first;
  if (words === undefined) return null;
  return (
    <div className="psg-box">
      <p>{t('passage.find.type')}</p>
      <div className="psg-type"><strong data-find-search="">{words}</strong><button type="button" className="wk-btn" onClick={() => copyText(words, t('common.copied'), t('common.failed'))}>{t('common.copy')}</button></div>
      {hints.once === false && <p>{t('passage.find.more')}</p>}
      <p className="psg-quiet">{t('passage.find.nothing')}</p>
    </div>
  );
}

function Printed({ hints, mine, keep, editions, onConfirm }: { hints: Hints; mine: MyCopy; keep: (next: MyCopy) => boolean; editions: readonly EditionPages[]; onConfirm?: (edition: EditionPages) => Promise<boolean> }) {
  const t = useT();
  const key = chapterKey(hints), had = mine.chapters[key];
  const [first, setFirst] = useState(had === undefined ? '' : String(had[0])), [last, setLast] = useState(had === undefined ? '' : String(had[1])), [page, setPage] = useState(''), [name, setName] = useState('');
  const [said, setSaid] = useState('');
  const a = whole(first), b = whole(last), at = whole(page), { percent } = hints;
  const guess = useMemo(() => (a === null || b === null || percent === undefined ? null : guessPage({ chapter: key, first: a, last: b, percent }, mine.hits)), [a, b, percent, key, mine.hits]);
  const inside = at !== null && a !== null && b !== null && at >= a && at <= b;
  const found = (): void => {
    if (a === null || b === null || at === null || percent === undefined) return;
    if (!inside) { setSaid(t('passage.find.outside')); return; }
    setSaid(t(keep({ ...mine, chapters: { ...mine.chapters, [key]: [a, b] }, hits: withHit(mine.hits, { chapter: key, first: a, last: b, percent, page: at }) }) ? 'passage.find.kept' : 'passage.find.notKept'));
  };
  return (
    <div className="psg-box">
      {hints.page !== undefined && <p data-find-this="">{t('passage.find.thisEdition', { page: hints.page })}</p>}
      {editions.length > 0 && (
        <div data-find-known="">
          <h3 className="lib-box-h">{t('passage.find.known')}</h3>
          <ul>{editions.map((e) => {
            const about = e.page ?? (percent === undefined ? null : guessPage({ chapter: key, first: e.first, last: e.last, percent })?.page ?? null);
            return <li key={e.name}>{about === null ? e.name : t(e.page === null ? 'passage.find.knownAbout' : 'passage.find.knownPage', { name: e.name, page: about })}</li>;
          })}</ul>
        </div>
      )}
      {percent === undefined ? <p>{t('passage.find.noPercent')}</p> : (
        <div className="psg-box psg-noprint">
          <p>{t('passage.find.open')}</p>
          <div className="psg-pages">
            <label className="wk-field"><span>{t('passage.find.first')}</span><input className="wk-input" inputMode="numeric" value={first} onChange={(e) => setFirst(e.target.value)} data-find-from="" /></label>
            <label className="wk-field"><span>{t('passage.find.last')}</span><input className="wk-input" inputMode="numeric" value={last} onChange={(e) => setLast(e.target.value)} data-find-to="" /></label>
          </div>
          <div aria-live="polite">
            {a !== null && b !== null && b < a && <p>{t('passage.find.order')}</p>}
            {guess !== null && <><p className="psg-answer" data-find-page={guess.page}>{t('passage.find.about', { page: guess.page })}</p>{a !== b && <p>{t('passage.find.beside')}</p>}</>}
          </div>
          {guess !== null && (
            <form className="psg-pages" onSubmit={(e) => { e.preventDefault(); found(); }}>
              <label className="wk-field"><span>{t('passage.find.found')}</span><input className="wk-input" inputMode="numeric" value={page} onChange={(e) => setPage(e.target.value)} data-find-real="" /></label>
              <button type="submit" className="wk-btn" disabled={at === null}>{t('passage.find.keep')}</button>
            </form>
          )}
          <p aria-live="polite" data-find-said="">{said}</p>
          {onConfirm !== undefined && guess !== null && (
            <form className="psg-box" data-find-confirm="" onSubmit={(e) => { e.preventDefault(); if (inside && name.trim() !== '') void onConfirm({ name: name.trim(), first: a!, last: b!, page: at }).then((ok) => setSaid(t(ok ? 'passage.confirm.done' : 'common.failed'))); }}>
              <h3 className="lib-box-h">{t('passage.confirm.title')}</h3>
              <p className="psg-quiet">{t('passage.confirm.says')}</p>
              <div className="psg-pages">
                <label className="wk-field"><span>{t('passage.confirm.name')}</span><input className="wk-input" value={name} onChange={(e) => setName(e.target.value)} /></label>
                <button type="submit" className="wk-btn" disabled={!inside || name.trim() === ''}>{t('passage.confirm.do')}</button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

function Audio({ hints, mine, keep }: { hints: Hints; mine: MyCopy; keep: (next: MyCopy) => boolean }) {
  const t = useT();
  const key = chapterKey(hints), had = mine.times[key];
  const [from, setFrom] = useState(had === undefined ? '' : timeText(had[0])), [to, setTo] = useState(had === undefined ? '' : timeText(had[1]));
  const a = secondsOf(from.trim()), b = secondsOf(to.trim()), at = a === null || b === null || hints.percent === undefined ? null : guessTime(hints.percent, a, b);
  const remember = (): void => { if (a !== null && b !== null && b > a) keep({ ...mine, times: { ...mine.times, [key]: [a, b] } }); };
  return (
    <div className="psg-box psg-noprint">
      <p className="wk-note">{t('passage.find.untried')}</p>
      {hints.percent === undefined ? <p>{t('passage.find.noPercent')}</p> : (
        <>
          <p>{t('passage.find.openAudio')}</p>
          <div className="psg-pages" onBlur={remember}>
            <label className="wk-field"><span>{t('passage.find.from')}</span><input className="wk-input" value={from} placeholder="1:02:10" onChange={(e) => setFrom(e.target.value)} /></label>
            <label className="wk-field"><span>{t('passage.find.to')}</span><input className="wk-input" value={to} placeholder="1:31:45" onChange={(e) => setTo(e.target.value)} /></label>
          </div>
          <div aria-live="polite">{at !== null && <p className="psg-answer" data-find-time="">{t('passage.find.aboutTime', { time: timeText(at) })}</p>}</div>
        </>
      )}
    </div>
  );
}
