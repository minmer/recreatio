/**
 * THE ANSWERS SIDE BY SIDE (2026-12-28; documentation/COGITA.md "Boards") — what was said to one question, or about one card, in every sermon:
 * per sermon its date, occasion and whom it was for, and only the passages that belong here. "Hear the answer" plays the core passages with
 * everything they need, in order; the switch adds what only supports. Nothing is copied: it is computed from the passages.
 */

import { useMemo, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Lookup } from '../../../library/libraryKinds';
import { str } from '../../../library/libraryKinds';
import { isContext, noteAt } from '../../../scriptorium/sermons/context';
import { ContextNote } from '../../../scriptorium/sermons/page/ContextNote';
import { withNeeds, type AnswerPiece, type SaidPassage } from '../../../scriptorium/sermons/passages/passages';
import type { SaidAll, SaidSermon } from '../../../scriptorium/sermons/passages/said';
import type { PlayedPiece } from '../../../scriptorium/sermons/playerBus';
import { audienceLabel, correctionsOf } from '../../../scriptorium/sermons/sermonModel';
import { segmentsOf } from '../../../scriptorium/sermons/transcript';
import { dateWords } from '../../../scriptorium/sermon';
import { Icon } from '../../../ui/icons';
import type { BoardWorld } from '../boardWorld';
import type { BoardWays } from './BoardPlace';
import { rangeText, wordsAt } from './things';

export interface Answer { readonly of: SaidSermon; readonly core: ReadonlySet<SaidPassage>; readonly support: ReadonlySet<SaidPassage>; readonly pieces: (support: boolean) => AnswerPiece[] }

export const answersTo = (said: SaidAll, issue: string): Answer[] => said.issue(issue).map((a) => ({
  of: a.of, core: new Set(a.core), support: new Set(a.of.passages.filter((p) => p.issues.some((i) => i.issue === issue && i.role === 'support'))), pieces: a.pieces
}));
export const answersAbout = (said: SaidAll, card: string): Answer[] => said.card(card).map((p) => ({
  of: p.of, core: new Set(p.passages), support: new Set(), pieces: () => withNeeds(p.of.passages, p.passages, p.of.length)
}));

const played = (a: Answer, support: boolean): PlayedPiece[] => a.pieces(support).map((x) => ({ delivery: a.of.id, from: x.from, to: x.to }));
const FIRST = 6;

export function Answers({ answers, world, look, play, ways }: { answers: readonly Answer[]; world: BoardWorld; look: Lookup; play: (pieces: readonly PlayedPiece[]) => void; ways: BoardWays }) {
  const t = useT();
  const [support, setSupport] = useState(false);
  const [most, setMost] = useState(FIRST);
  if (answers.length === 0) return <p className="wk-empty">{t('boards.said.not')}</p>;
  const heard = answers.filter((a) => played(a, support).length > 0);
  return (
    <section className="bd-answers" aria-label={t('boards.answers.title')}>
      <div className="bd-answers-head">
        <h3 className="wk-h3">{t('boards.answers.title')} <span className="bd-muted">{t('boards.answers.sermons', { count: answers.length })}</span></h3>
        {heard.length > 0 && <button type="button" className="wk-btn" onClick={() => play(heard.flatMap((a) => played(a, support)))} data-answers-play=""><Icon name="play" /> {t('boards.answers.hear')}</button>}
        {answers.some((a) => a.support.size > 0) && <label className="wk-check"><input type="checkbox" checked={support} onChange={(e) => setSupport(e.target.checked)} data-answers-support="" /><span>{t('boards.answers.support')}</span></label>}
      </div>
      <div className="bd-columns">
        {answers.slice(0, most).map((a) => <Column key={a.of.id} a={a} support={support} world={world} look={look} play={play} ways={ways} />)}
      </div>
      {answers.length > most && <p><button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => setMost(most + 12)}>{t('boards.list.more', { count: answers.length - most })}</button></p>}
    </section>
  );
}

function Column({ a, support, world, look, play, ways }: { a: Answer; support: boolean; world: BoardWorld; look: Lookup; play: (pieces: readonly PlayedPiece[]) => void; ways: BoardWays }) {
  const t = useT();
  const pieces = useMemo(() => a.pieces(support), [a, support]);
  /* a context note is never left out: here it stands under the words it belongs to */
  const notes = useMemo(() => {
    const all = correctionsOf(a.of.delivery.data).filter(isContext);
    if (all.length === 0) return [];
    const segments = segmentsOf(str(a.of.delivery.data, 'transcript'));
    return all.filter((n) => { const at = noteAt(n, segments); return at !== null && pieces.some((p) => at >= p.from - 20 && at <= p.to + 1); });
  }, [a, pieces]);
  const first = pieces[0];
  const href = first === undefined ? null : ways.sermon?.(a.of, first.from) ?? null;
  const facts = [a.of.occasion, a.of.place, a.of.audience.map(audienceLabel).join(', ')].filter((x) => x !== '');
  return (
    <article className="bd-column" data-answer={a.of.id}>
      <header>
        <p className="bd-when">{a.of.date === '' ? '' : dateWords(a.of.date, t.lang)}</p>
        <h4>{a.of.title || t('common.untitled')}</h4>
        {facts.length > 0 && <p className="bd-muted">{facts.join(' · ')}</p>}
      </header>
      <ul className="bd-list">
        {pieces.flatMap((x) => x.passages).map((p) => (
          <li key={p.id} className={a.core.has(p) ? 'is-core' : undefined}>
            <button type="button" className="lib-mark-time" onClick={() => play([{ delivery: a.of.id, from: Math.max(0, p.from - 0.5), to: Math.min(a.of.length, p.to + 0.5) }])} aria-label={t('boards.box.play', { time: rangeText(p) })}>▶ {rangeText(p)}</button>
            <span>{sayingOf(p, world)}</span>
            {!a.core.has(p) && <span className="bd-muted">{a.support.has(p) ? t('boards.answers.isSupport') : t('boards.answers.isNeeded')}</span>}
            {p.proposed && <span className="bd-muted">{t('boards.said.waits')}</span>}
          </li>
        ))}
      </ul>
      {pieces.length === 0 && <p className="bd-muted">{t('boards.answers.onlySupport')}</p>}
      {notes.map((n) => <ContextNote key={n.id} note={n} look={look} prefix={`ba-${a.of.id}-`} quote />)}
      <p className="bd-column-ways">
        {pieces.length > 0 && <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => play(played(a, support))}><Icon name="play" /> {t('boards.answers.hearThis')}</button>}
        {href !== null && <a className="wk-link" href={href}>{t('boards.answers.whole')}</a>}
      </p>
    </article>
  );
}

/** A passage in a few words: the author's own, else what it shows. */
export const sayingOf = (p: SaidPassage, world: BoardWorld): string =>
  p.own || p.caption || [...new Set(p.on.map((o) => wordsAt(world, o.board, o.item.split('/')[0]!)).filter((x) => x !== ''))].join(', ') || p.quote;
