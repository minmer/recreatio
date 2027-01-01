/**
 * 2026-12-26 (owner: "during waiting for the world, if there's a question with an answer, the user should get it as quick as possible …
 * the next question is given as long as the loading … if the page is loaded, the page is shown directly after the answering of this
 * question … or I can select that I want to see the map now") — A QUESTION WHILE THE WORLD LOADS. It stands around everything of a base
 * (`LearnView.tsx`), so it outlives every level that loads; what loads goes on behind it.
 * <code>
 *   begins    with the loading layer (after `SHOW_AFTER_MS`), when there is a question (`earlyFind.ts`); a fast load shows none.
 *             2026-12-27 — before a map is built at once, and the build waits until it stands (`earlyStage.ts` `first`)
 *   where     in the place of the page — or, once the map lies on the stage, in the card of its loading layer (`earlyStage.ts`): one node
 *             that moves, so what is being typed stays
 *   answered  still loading: „Next question". Ready: right → the world opens by itself after `SEEN_MS`; wrong → the right answer stays
 *             until one goes on
 *   ready     unanswered: „Open the world now" beside the question
 *   ends      no question left, or the map was left: the usual loading layer for the rest of this load; „No questions now": until this
 *             world is left
 * </code>
 * The answers are ordinary review answers; the learner of the world records them (`earlyKeep.ts`).
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { newId } from '../../core/ids';
import { useT } from '../../core/i18n';
import { SHOW_AFTER_MS } from '../../core/loading';
import type { Me } from '../../core/me';
import { NextQuestion } from '../../ui/swap';
import { CardFace } from '../CardFace';
import { holderOfMe } from '../holders';
import type { Lang } from '../lang';
import { answersName, packFromService, packHere } from './earlyFind';
import { sayEarly } from './earlyKeep';
import { inOrder, type EarlyAnswer, type EarlyItem, type EarlyPack } from './earlyPack';
import { afterPaint } from './afterPaint';
import { dropStage, setStage, stageOf, useEarlyStage } from './earlyStage';
import './early.css';

/** A right answer is seen for so long before the world opens. */
export const SEEN_MS = 1_100;
/** The stage has come in and given out the hand after so long. */
const SETTLE_MS = 1_500;
/** A layer that goes and comes back within this time was handed over, not left. */
const HANDOVER_MS = 150;
/** How long the cursor waits for a layer that does not become visible. */
const HIDDEN_AT_MOST_MS = 30_000;

interface EarlyProps {
  readonly id: string;
  /** Does this address load a world at all? */
  readonly on: boolean;
  readonly name: string;
  /** The questions; asked once per load. `going`: false when nobody waits any more. */
  readonly find: (going: () => boolean) => Promise<EarlyPack | null>;
  readonly onAnswer: (answer: EarlyAnswer) => void;
  readonly children: ReactNode;
}

/** For the own account of a base. */
export function EarlyWorld({ me, base, on, id, children }: { readonly me: Me; readonly base: { readonly libraryId: string; readonly areaId: string; readonly name: string }; readonly on: boolean; readonly id: string; readonly children: ReactNode }) {
  const { libraryId, areaId, name } = base;
  const find = useCallback(async (going: () => boolean) => {
    const holder = holderOfMe(me);
    const kept = await packHere(libraryId, holder);
    return kept !== null || !going() ? kept : packFromService(me.ring, { libraryId, areaId }, holder, going);
  }, [me, libraryId, areaId]);
  const said = useCallback((a: EarlyAnswer) => sayEarly(answersName(libraryId, holderOfMe(me)), a), [me, libraryId]);
  return <EarlyQuestion id={id} on={on} name={name} find={find} onAnswer={said}>{children}</EarlyQuestion>;
}

/** Per base, for this window: what was already asked while waiting. */
const ASKED = new Map<string, Set<string>>();
const askedOf = (id: string): Set<string> => { let s = ASKED.get(id); if (s === undefined) { s = new Set(); ASKED.set(id, s); } return s; };

export function EarlyQuestion({ id, on, name, find, onAnswer, children }: EarlyProps) {
  const stage = useEarlyStage(id);
  const [pack, setPack] = useState<EarlyPack | null>(null);
  const [item, setItem] = useState<EarlyItem | null>(null);
  const [count, setCount] = useState(0);
  const [done, setDone] = useState<'right' | 'wrong' | null>(null);
  /** Left for this load (asked for, or nothing more to ask). */
  const [over, setOver] = useState(false);
  const { state, slot, first } = stage;
  const loading = on && state === 'loading';

  const end = useCallback(() => { setItem(null); setDone(null); setOver(true); setStage(id, { held: false, first: false }); }, [id]);
  const next = useCallback((from: EarlyPack | null) => {
    const one = from === null ? undefined : inOrder(from.items, Date.now(), askedOf(id))[0];
    if (one === undefined) { end(); return; }
    askedOf(id).add(one.card.key);
    setItem(one); setDone(null); setCount((n) => n + 1); setStage(id, { held: true });
  }, [id, end]);

  /* A new load (the page, later the map): questions again — not after „No questions now", until this world was left. */
  const refused = useRef(false);
  useEffect(() => { if (loading) { setOver(refused.current); setCount(0); } }, [loading]);
  useEffect(() => { setStage(id, { there: true }); return () => dropStage(id); }, [id]);
  useEffect(() => { if (!on) { refused.current = false; end(); } }, [on, end]);

  /* The questions are looked for as soon as something loads, and shown with the loading layer. */
  const packs = useRef<Promise<EarlyPack | null> | null>(null);
  const waits = useRef(false);
  waits.current = loading && !over && item === null;
  useEffect(() => { packs.current = null; setPack(null); }, [find]);
  useEffect(() => {
    if (!loading) return undefined;
    let alive = true;
    const since = Date.now();
    let timer = 0;
    packs.current ??= find(() => stageOf(id).state === 'loading').catch(() => { packs.current = null; return null; });
    void packs.current.then((found) => {
      if (!alive) return;
      if (found === null) { setStage(id, { first: false }); return; }
      setPack(found);
      timer = window.setTimeout(() => {
        if (!alive) return;
        if (waits.current) next(found);
        /* Nothing more is asked during this load: the map need not wait. */
        else if (!stageOf(id).held) setStage(id, { first: false });
      }, first ? 0 : Math.max(0, since + SHOW_AFTER_MS - Date.now()));
    });
    return () => { alive = false; window.clearTimeout(timer); };
  }, [loading, find, id, next, first]);
  /* It stands, painted: now the map may be built. */
  useEffect(() => (first && item !== null ? afterPaint(() => setStage(id, { first: false })) : undefined), [first, item, id]);

  /* Ready, and answered right: the world opens by itself. */
  const ready = state !== 'loading';
  /* What failed needs its „Try again": the question gives way to the loading layer. */
  useEffect(() => { if (state === 'failed') end(); }, [state, end]);
  useEffect(() => {
    if (item === null || done !== 'right' || !ready) return undefined;
    const timer = window.setTimeout(end, SEEN_MS);
    return () => window.clearTimeout(timer);
  }, [item, done, ready, end]);

  /* The map's layer went away with the question on it: the map was left. */
  const lent = useRef(false);
  useEffect(() => {
    if (slot !== null) { lent.current = true; return undefined; }
    if (!lent.current) return undefined;
    const timer = window.setTimeout(() => { lent.current = false; end(); }, HANDOVER_MS);
    return () => window.clearTimeout(timer);
  }, [slot, end]);

  const [node] = useState(() => (typeof document === 'undefined' ? null : Object.assign(document.createElement('div'), { className: 'cg-early-node' })));
  const home = useRef<HTMLDivElement | null>(null);
  const held = item !== null;
  /* The field one is typing in. */
  const field = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (node === null || !held) return undefined;
    const look = (e: Event) => { const el = e.target as HTMLElement; if (node.contains(el)) field.current = el.matches('input, textarea') ? el : null; };
    document.addEventListener('focusin', look);
    document.addEventListener('input', look);
    return () => { document.removeEventListener('focusin', look); document.removeEventListener('input', look); field.current = null; };
  }, [node, held]);
  useLayoutEffect(() => {
    if (node === null) return undefined;
    const target = held ? slot ?? home.current : null;
    if (target === null) { node.remove(); return undefined; }
    if (node.parentNode === target) return undefined;
    target.appendChild(node);
    /* The stage took the hand when it opened: back to the field one was typing in, as soon as the stage has settled. */
    let until = Date.now() + SETTLE_MS;
    const last = Date.now() + HIDDEN_AT_MOST_MS;
    let frame = 0;
    const back = () => {
      const f = field.current;
      const hand = document.activeElement;
      /* Somebody took another control meanwhile: it is theirs. */
      if (f === null || !node.contains(f) || (hand !== f && hand?.matches('input, textarea, select, button, a') === true)) return;
      /* The opening layer is invisible at first, longer on a slow device, and nothing invisible holds the cursor: the time counts from when it is seen. */
      if (Date.now() < last && getComputedStyle(f).visibility === 'hidden') until = Date.now() + SETTLE_MS;
      else if (hand !== f) f.focus({ preventScroll: true });
      if (Date.now() < until) frame = window.requestAnimationFrame(back);
    };
    back();
    return () => window.cancelAnimationFrame(frame);
  }, [node, slot, held]);

  const inPage = held && slot === null;
  return (
    <>
      {held && <div ref={home} className="cg cg-early-home" hidden={!inPage} data-early-home="" />}
      {held && node !== null && createPortal(
        <EarlyPanel item={item} first={count <= 1} lang={(pack?.lang === '' ? undefined : pack?.lang) as Lang | undefined} name={name} ready={ready} line={stage.line} fraction={stage.fraction} done={done}
          onAnswered={(a) => { setDone(a.correctness >= 0.999 ? 'right' : 'wrong'); onAnswer(a); }}
          onNext={() => (ready ? end() : next(pack))} onSkip={() => (ready ? end() : next(pack))} onLeave={() => { refused.current ||= !ready; end(); }} />, node)}
      <div className="cg-early-under" hidden={inPage}>{children}</div>
    </>
  );
}

function EarlyPanel({ item, first, lang, name, ready, line, fraction, done, onAnswered, onNext, onSkip, onLeave }: {
  readonly item: EarlyItem; readonly first: boolean; readonly lang: Lang | undefined; readonly name: string; readonly ready: boolean; readonly line: string; readonly fraction: number | null;
  readonly done: 'right' | 'wrong' | null; readonly onAnswered: (a: EarlyAnswer) => void; readonly onNext: () => void; readonly onSkip: () => void; readonly onLeave: () => void;
}) {
  const t = useT();
  const { card } = item;
  const bar = useRef<HTMLSpanElement | null>(null);
  useEffect(() => { bar.current?.style.setProperty('--f', String(fraction ?? 0)); }, [fraction]);
  return (
    <section className="cg-early" aria-label={t('cogitaEarly.title')} data-early-question={card.key} data-early-ready={ready ? '1' : '0'} data-early-done={done ?? ''}>
      <header className="cg-early-head">
        <p className="cg-early-title">{name}</p>
        <p className="cg-early-line" role="status" aria-live="polite" data-early-line="">{ready ? t('cogitaEarly.ready') : line === '' ? t('cogitaEarly.loading') : line}</p>
        {!ready && <span className={`ui-load-bar${fraction === null ? ' is-open' : ''}`} aria-hidden="true"><span ref={bar} /></span>}
        {ready && done === null && <button type="button" className="wk-btn wk-btn-line cg-early-go" onClick={onLeave} data-early-go="">{t('cogitaEarly.openNow')}</button>}
      </header>
      <NextQuestion key={card.key} is={!first}>
        <CardFace card={card} {...(lang === undefined ? {} : { lang })} autoFocus={false}
          onAnswered={(outcome, given, ms) => onAnswered({
            id: newId(), card, given, correctness: outcome.correctness, ms: Math.round(ms), at: Date.now(),
            ...(outcome.marks === undefined ? {} : { marks: outcome.marks }), ...(outcome.hints === undefined ? {} : { hints: outcome.hints })
          })}
          onNext={onNext} nextLabel={ready ? t('cogitaEarly.open') : t('cogitaEarly.next')} onSkip={onSkip} />
      </NextQuestion>
      {!ready && done === null && <p className="cg-early-foot"><button type="button" className="wk-link-btn" onClick={onLeave} data-early-leave="">{t('cogitaEarly.notNow')}</button></p>}
    </section>
  );
}
