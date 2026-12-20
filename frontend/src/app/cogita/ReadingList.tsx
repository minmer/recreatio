/**
 * 2026-12-19 — "DO PRZECZYTANIA" under the result of a run (attack, training, conquest, revision — `toReadList.ts` decides what
 * is on it): the slides that explain what went wrong or needed a hint, each once, in story order; read one after another like a
 * short story (the self-check's slide reader: `SlideBody` + `SlideActions`); "answer those questions again" asks another variant
 * of each, the re-answers are ordinary answers (via `reading:<id>`, counted like any revision) and the list follows them. Reading
 * writes nothing. Nothing missed: no list at all.
 */

import { useMemo, useState } from 'react';

import { LangScope, useT } from '../core/i18n';
import { newId } from '../core/ids';
import { TexText } from '../ui/tex/Tex';
import type { Card } from './cardBasics';
import { useCardsAhead } from './ahead';
import { answerText, CardFace, storedGiven } from './CardFace';
import { baseLang } from './lang';
import type { Learner } from './learn';
import { againKeys, readingList, type ReadAnswer, type ReadingItem } from './toReadList';
import { readingSourceOf } from './toReadLib';
import { SlideActions, SlideBody } from './SlideView';
import type { CogitaLibrary } from './store';
import { entityNameTex, Markup } from './ui';
import './toRead.css';

export interface ReadingListProps {
  readonly lib: CogitaLibrary;
  /** The cards the run could ask (all variants of its groups — the re-answer picks among them). */
  readonly cards: readonly Card[];
  /** The run's own answers (`ReadAnswer`; `AnswerRecord` fits). */
  readonly answers: readonly ReadAnswer[];
  /** Records the re-answers; without: they only update the list. */
  readonly learner: Pick<Learner, 'record' | 'marks'> | null;
}

export function ReadingList(props: ReadingListProps) {
  return <LangScope lang={baseLang(props.lib)}><ReadingListIn {...props} /></LangScope>;
}

type View = { readonly kind: 'list' } | { readonly kind: 'read'; readonly at: number } | { readonly kind: 'again'; readonly keys: readonly string[]; readonly at: number };

function ReadingListIn({ lib, cards, answers, learner }: ReadingListProps) {
  const t = useT();
  const id = useMemo(() => newId(), []);
  const [again, setAgain] = useState<readonly ReadAnswer[]>([]);
  const [view, setView] = useState<View>({ kind: 'list' });
  const [answered, setAnswered] = useState(false);
  const byKey = useMemo(() => new Map(cards.map((c) => [c.key, c] as const)), [cards]);
  const src = readingSourceOf(lib);
  const list = useMemo(() => readingList([...answers, ...again], cards, src), [answers, again, cards, src]);
  const items = list.items;
  useCardsAhead(() => (view.kind === 'again' ? view.keys.slice(view.at + 1, view.at + 4).map((k) => byKey.get(k)) : []), view.kind === 'again' ? view.at : null);

  if (items.length === 0) {
    /* Nothing was missed: no list (no empty state). After the re-answers cleared everything: one quiet line. */
    return again.length > 0 && view.kind === 'list' ? <p className="cg-muted" data-to-read="cleared">{t('cogitaToRead.allRight')}</p> : null;
  }

  const name = (item: ReadingItem): string => item.kind === 'slide' ? entityNameTex(lib, item.id) : promptOf(byKey.get(item.key));

  if (view.kind === 'again') {
    const key = view.keys[view.at];
    const card = key === undefined ? undefined : byKey.get(key);
    if (card === undefined) return null;
    const advance = () => { setAnswered(false); setView(view.at + 1 < view.keys.length ? { ...view, at: view.at + 1 } : { kind: 'list' }); };
    return (
      <section className="cg-toread" data-to-read="again" data-to-read-card={card.key}>
        <p className="cg-toread-head">
          <strong>{t('cogitaToRead.againOf', { n: view.at + 1, all: view.keys.length })}</strong>{' · '}
          <button type="button" className="wk-link-btn" onClick={() => { setAnswered(false); setView({ kind: 'list' }); }} data-to-read-stop="">{t('cogitaToRead.stop')}</button>
        </p>
        <CardFace key={`${id}:${view.at}:${card.key}`} card={card} lib={lib} lang={baseLang(lib)}
          onAnswered={(o, given, ms) => {
            if (answered) return;
            setAnswered(true);
            const hints = o.hints;
            learner?.record(card, o.correctness, { via: `reading:${id}`, ms, given: storedGiven(card, given), ...(hints === undefined ? {} : { hints }) });
            setAgain((was) => [...was, { key: card.key, at: Date.now(), correctness: o.correctness, ...(hints === undefined ? {} : { hints }), again: true }]);
          }}
          onNext={advance} nextLabel={t('cogitaToRead.next')} />
      </section>
    );
  }

  if (view.kind === 'read') {
    const at = Math.min(view.at, items.length - 1);
    const item = items[at]!;
    const entity = item.kind === 'slide' ? lib.entity(item.id) : undefined;
    const card = item.kind === 'answer' ? byKey.get(item.key) : undefined;
    return (
      <section className="cg-toread is-reading" data-to-read="read" data-to-read-at={at}>
        <p className="cg-toread-head">
          <strong>{t('cogitaToRead.title')}</strong>{' · '}<span className="cg-muted">{t('cogitaToRead.of', { n: at + 1, all: items.length })}</span>
        </p>
        <article className="cg-toread-sheet" data-to-read-item={item.kind === 'slide' ? item.id : item.key} data-to-read-kind={item.kind}>
          <h4 className="cg-toread-name"><TexText text={name(item)} /></h4>
          {entity !== undefined && <SlideBody lib={lib} entity={entity} />}
          {entity !== undefined && <SlideActions lib={lib} entity={entity} questions={false} />}
          {card !== undefined && (
            <>
              <p className="cg-muted">{t('cogitaToRead.noSlide')}</p>
              <p data-to-read-answer=""><TexText text={t('cogitaToRead.rightAnswer', { answer: answerText(card) })} /></p>
              {card.explanation !== undefined && card.explanation !== '' && <Markup text={card.explanation} lib={lib} />}
            </>
          )}
        </article>
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn-line" disabled={at === 0} onClick={() => setView({ kind: 'read', at: at - 1 })} data-to-read-prev="">{t('cogitaToRead.prev')}</button>
          {at + 1 < items.length
            ? <button type="button" className="wk-btn" onClick={() => setView({ kind: 'read', at: at + 1 })} data-to-read-next="">{t('cogitaToRead.next')}</button>
            : <button type="button" className="wk-btn" onClick={() => setView({ kind: 'list' })} data-to-read-done="">{t('cogitaToRead.toList')}</button>}
          {at + 1 < items.length && <button type="button" className="wk-link-btn" onClick={() => setView({ kind: 'list' })} data-to-read-list="">{t('cogitaToRead.toList')}</button>}
        </div>
      </section>
    );
  }

  const startAgain = () => {
    const keys = againKeys(list.missed, cards, (k) => learner?.marks(k, byKey.get(k)?.fingerprint) ?? [], () => Math.random());
    if (keys.length > 0) setView({ kind: 'again', keys, at: 0 });
  };
  return (
    <section className="cg-toread" data-to-read="list" data-to-read-items={items.length} data-to-read-missed={list.missed.length}>
      <h3 className="cg-toread-title">{t('cogitaToRead.title')}</h3>
      <p className="cg-muted">{t('cogitaToRead.lede')}</p>
      <ol className="cg-toread-list">
        {items.map((item, i) => {
          const why = item.why;
          const count = item.kind === 'slide' ? item.keys.length : 1;
          return (
            <li key={item.kind === 'slide' ? `s:${item.id}` : `a:${item.key}`} data-to-read-entry={item.kind === 'slide' ? item.id : item.key} data-to-read-why={why} data-to-read-from={item.kind === 'slide' ? item.from : 'answer'}>
              <button type="button" className="wk-link-btn cg-toread-open" onClick={() => setView({ kind: 'read', at: i })}><TexText text={name(item)} /></button>
              <span className="cg-toread-meta">{t(`cogitaToRead.why.${why}`)} · {t('cogitaToRead.questions', { count })}</span>
            </li>
          );
        })}
      </ol>
      <div className="wk-actions">
        <button type="button" className="wk-btn" onClick={() => setView({ kind: 'read', at: 0 })} data-to-read-start="">{t('cogitaToRead.readAll')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={startAgain} data-to-read-again={list.missed.length}>{t('cogitaToRead.again', { count: list.missed.length })}</button>
      </div>
    </section>
  );
}

/** The question in words (for the list and the "answer" fallback). */
function promptOf(card: Card | undefined): string {
  if (card === undefined) return '';
  const text = card.answer.form === 'gap' ? card.answer.shown : card.prompt.map((p) => p.text).join(' ');
  return text.replace(/\s+/g, ' ').trim().slice(0, 300);
}
