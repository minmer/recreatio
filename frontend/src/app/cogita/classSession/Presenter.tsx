/**
 * 2026-12-11 — ZAJĘCIA AUF DER LEINWAND (documentation/cogita-layers/DESIGN.md §4.5): ein Punkt nach dem anderen, die Leiterin geht
 * weiter (Knöpfe, Pfeiltasten, Wischen). Folien und Ablaufstücke Seite für Seite, ein Odcinek-Stück im Spieler der Erzählschicht
 * (`mode="present"`), eine Arkusz-Phase im Lauf der Arbeitsblätter (`mode="present"`), eine Frage als Frage im Kontext.
 *
 * `present`: niemand antwortet für sich — nichts wird gemerkt (gesagt wird es). `learn`: ein Lernender geht die Zajęcia selbst durch;
 * seine Antworten zählen für seine Gruppen, wenn er erkannt ist (`countsForKnowledge`). Mit der Klasse: „Start z klasą" legt eine
 * gewöhnliche Stunde mit den Fragen der Zajęcia an (`lessonPartsOf`) — Stimmen und Antworten gehen dann den Weg jeder Stunde.
 */

import { lazy, Suspense, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../core/i18n';
import { InFullFrame } from '../../ui/FullFrame';
import { Loading } from '../../ui/Loading';
import { RichText } from '../CardFace';
import type { Learner } from '../learn';
import { contextVia, type ClassSession, type SessionItem } from '../layers/layers';
import { ContextQuestion } from '../layers/ContextQuestion';
import { SlideBody } from '../SlideView';
import type { CogitaLibrary } from '../store';
import { useAsync, useCtx } from '../ui';
import { advance, countsForKnowledge, flowRange, itemLinks, jumpTo, stepsOf, type PresenterAt, type SessionWorld } from './sessionModel';
import { sessionWorldOf } from './sessionWorld';
import { StartWithClass } from './StartWithClass';
import './classSession.css';

const EpisodePlayer = lazy(() => import('../episode/EpisodePlayer').then((m) => ({ default: m.EpisodePlayer })));
const WorksheetRun = lazy(() => import('../worksheet/WorksheetRun').then((m) => ({ default: m.WorksheetRun })));

export interface PresenterProps {
  readonly session: ClassSession;
  readonly mode: 'present' | 'learn';
  readonly learner: Learner | null;
  readonly onClose: () => void;
  readonly onEdit?: () => void;
}

/** Die Basis der Zajęcia (Karten, eigene gebundene Fragen) — einmal je Stand. */
export function useSessionWorld(lib: CogitaLibrary, session: ClassSession): SessionWorld | null | undefined {
  const sets = useAsync(() => Promise.all([lib.cards(), lib.contextCards(session.id)]), [lib, lib.revision, session.id]);
  return useMemo(() => (sets == null ? sets : sessionWorldOf(lib, sets[0].cards, sets[1], session.id)), [lib, sets, session.id]);
}

const typing = (el: EventTarget | null): boolean =>
  el instanceof HTMLElement && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');

export function Presenter({ session, mode, learner, onClose, onEdit }: PresenterProps) {
  const t = useT();
  const { lib, me, writes } = useCtx();
  const world = useSessionWorld(lib, session);
  const [at, setAt] = useState<PresenterAt>({ item: 0, page: 0 });
  const [screen, setScreen] = useState(false);
  const [classOpen, setClassOpen] = useState(false);
  /* 2026-12-23 (Z6, C.5 "one header") — in a place of the stage its header says the name and ‹ leads back: neither twice (on the
   *  projector, without the stage's header, both stay) */
  const inPlace = useContext(InFullFrame) && !screen;
  const box = useRef<HTMLDivElement | null>(null);
  const n = session.items.length;
  const item = session.items[Math.min(at.item, Math.max(0, n - 1))];
  const pages = stepsOf(item, world ?? null);
  const step = (d: 1 | -1) => setAt((now) => advance(session, now, d, world ?? null));

  /* Pfeiltasten, Bild auf/ab, Leertaste — nie, während jemand schreibt. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || (e.key === ' ' && !(e.target instanceof HTMLButtonElement))) { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1); }
      else if (e.key === 'Escape' && screen) setScreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  /* Wischen: nur über Folien (eine Frage zum Ziehen soll ihr Ziehen behalten). */
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swipeable = item?.kind === 'slides' || item?.kind === 'flow';

  const toScreen = () => {
    const next = !screen;
    setScreen(next);
    if (next) void box.current?.requestFullscreen?.().catch(() => undefined);
    else if (document.fullscreenElement !== null) void document.exitFullscreen?.().catch(() => undefined);
  };

  if (world === undefined) return <Loading />;
  const links = item === undefined || world === null ? null : itemLinks(item, world);
  const towerName = (id: string) => { const e = lib.entity(id); return e === undefined ? id : lib.label(e); };

  return (
    <div ref={box} className={screen ? 'cg-cs-presenter cg-projector' : 'cg-cs-presenter'} data-class-session={session.id} data-cs-mode={mode}
      data-cs-item={item?.id ?? ''} data-cs-page={at.page}>
      <header className="cg-cs-head">
        {!inPlace && <button type="button" className="wk-link-btn" onClick={onClose}>{t('cogitaClassSession.back')}</button>}
        {!inPlace && <strong className="cg-cs-title">{session.name}</strong>}
        <span className={inPlace ? 'cg-muted cg-cs-title' : 'cg-muted'} data-cs-count="">{n === 0 ? '' : t('cogitaClassSession.present.of', { n: at.item + 1, all: n })}</span>
        <span className="cg-cs-tools">
          {mode === 'present' && writes && me !== null && n > 0 && (
            <button type="button" className="wk-btn wk-btn-line" onClick={() => setClassOpen((v) => !v)} data-cs-start-class="">{t('cogitaClassSession.withClass.start')}</button>
          )}
          {onEdit !== undefined && <button type="button" className="wk-btn wk-btn-line" onClick={onEdit}>{t('cogitaClassSession.edit')}</button>}
          <button type="button" className="wk-btn wk-btn-line" onClick={toScreen} data-cs-screen="">{screen ? t('cogitaClassSession.present.leaveScreen') : t('cogitaClassSession.present.screen')}</button>
        </span>
      </header>
      {classOpen && world !== null && <StartWithClass session={session} world={world} onClose={() => setClassOpen(false)} />}
      {mode === 'present' && <p className="cg-muted cg-cs-note" data-context-not-counted="">{t('cogitaClassSession.present.notCounted')}</p>}
      {n === 0 ? <p className="wk-empty">{t('cogitaClassSession.present.empty')}</p> : (
        <>
          <ol className="cg-cs-strip" aria-label={t('cogitaClassSession.present.items')}>
            {session.items.map((it, i) => (
              <li key={it.id}>
                <button type="button" className={i === at.item ? 'cg-cs-dot is-now' : 'cg-cs-dot'} aria-current={i === at.item ? 'step' : undefined}
                  title={t(`cogitaClassSession.kind.${it.kind}`)} onClick={() => setAt(jumpTo(session, i))} data-cs-jump={it.id}>{i + 1}</button>
              </li>
            ))}
          </ol>
          <section className="cg-cs-stage" data-cs-kind={item?.kind}
            onPointerDown={(e) => { if (swipeable) swipe.current = { x: e.clientX, y: e.clientY }; }}
            onPointerUp={(e) => {
              const s = swipe.current;
              swipe.current = null;
              if (s === null) return;
              const dx = e.clientX - s.x;
              if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(e.clientY - s.y)) step(dx < 0 ? 1 : -1);
            }}>
            {item !== undefined && world !== null && <ItemView key={`${item.id}`} session={session} item={item} page={at.page} world={world} mode={mode} learner={learner} onNext={() => step(1)} />}
            {world === null && <p className="wk-error">{t('cogitaClassSession.present.failed')}</p>}
          </section>
          {item?.note !== undefined && <aside className="cg-cs-speaker" data-cs-note=""><RichText text={item.note} /></aside>}
          {links !== null && (links.towers.length > 0 || links.groups.length > 0) && (
            <p className="cg-cs-links" data-cs-links="">
              {links.towers.map((x) => <span key={`t:${x}`} className="cg-cs-chip is-tower" data-cs-tower={x}>{towerName(x)}</span>)}
              {links.groups.map((g) => <span key={`g:${g}`} className="cg-cs-chip is-group" data-cs-group={g}>{g}</span>)}
            </p>
          )}
          <nav className="cg-cs-nav">
            <button type="button" className="wk-btn wk-btn-line" disabled={at.item === 0 && at.page === 0} onClick={() => step(-1)} data-cs-prev="">{t('cogitaClassSession.present.prev')}</button>
            {pages > 1 && <span className="cg-muted">{t('cogitaClassSession.present.page', { n: at.page + 1, all: pages })}</span>}
            <button type="button" className="wk-btn" disabled={at.item >= n - 1 && at.page >= pages - 1} onClick={() => step(1)} data-cs-next="">{t('cogitaClassSession.present.next')}</button>
          </nav>
        </>
      )}
    </div>
  );
}

/* -- Ein Punkt -------------------------------------------------------------------------------------------------------------- */

function ItemView({ session, item, page, world, mode, learner, onNext }: {
  session: ClassSession; item: SessionItem; page: number; world: SessionWorld; mode: 'present' | 'learn'; learner: Learner | null; onNext: () => void;
}) {
  const t = useT();
  const { lib } = useCtx();
  switch (item.kind) {
    case 'slides': return <SlidePage lib={lib} id={world.entity(item.slides[page] ?? '') ?? item.slides[page] ?? ''} />;
    case 'flow': {
      const f = world.flow(item.flow);
      if (f === null) return <Gone what={item.flow} />;
      const slides = flowRange(f, item.from, item.to).filter((s) => s.kind === 'slide');
      return (
        <>
          <p className="cg-muted cg-cs-from">{f.name}</p>
          {slides.length === 0 ? <p className="wk-empty">{t('cogitaClassSession.present.noSlides')}</p> : <SlidePage lib={lib} id={slides[page]?.of ?? ''} />}
        </>
      );
    }
    case 'episode': {
      const e = world.episode(item.episode);
      if (e === null) return <Gone what={item.episode} />;
      /* Die Leinwand der Zajęcia ist schon die Bühne: kein eigenes Vollbild des Spielers (`InFullFrame`). */
      return <InFullFrame.Provider value><Suspense fallback={<Loading />}><EpisodePlayer episode={e} mode={mode} learner={mode === 'learn' ? learner : null} {...(item.from === undefined ? {} : { from: item.from })} {...(item.to === undefined ? {} : { to: item.to })} /></Suspense></InFullFrame.Provider>;
    }
    case 'worksheet': {
      const w = world.worksheet(item.worksheet);
      if (w === null) return <Gone what={item.worksheet} />;
      return <InFullFrame.Provider value><Suspense fallback={<Loading />}><WorksheetRun worksheet={w} mode={mode} learner={mode === 'learn' ? learner : null} {...(item.phase === undefined ? {} : { phase: item.phase })} /></Suspense></InFullFrame.Provider>;
    }
    case 'question': {
      const q = world.question(item.question);
      if (q === null) return <Gone what={item.question} />;
      if (q.card === null) return <VoteOnly lib={lib} id={q.id} />;
      const record = countsForKnowledge({ identified: learner !== null }, { graded: true }, mode);
      return <ContextQuestion lib={lib} learner={learner} card={q.card} via={contextVia('classsession', session.id)} record={record} onDone={onNext}
        nextLabel={t('cogitaClassSession.present.next')} />;
    }
  }
}

function SlidePage({ lib, id }: { lib: CogitaLibrary; id: string }) {
  const e = lib.entity(id);
  if (e === undefined) return <Gone what={id} />;
  return (
    <article className="cg-cs-slide" data-cs-slide={id}>
      <h2>{lib.label(e)}</h2>
      <SlideBody lib={lib} entity={e} />
    </article>
  );
}

/** Eine Frage ohne richtige Antwort (eine Abstimmung, `use: "lesson"`): gezeigt, nie gezählt. */
function VoteOnly({ lib, id }: { lib: CogitaLibrary; id: string }) {
  const t = useT();
  const e = lib.entity(id);
  const prompt = typeof e?.data.prompt === 'string' ? e.data.prompt : e === undefined ? '' : lib.label(e);
  const options = Array.isArray(e?.data.options) ? (e!.data.options as unknown[]).filter((o): o is string => typeof o === 'string' && o.trim() !== '') : [];
  return (
    <div className="cg-cs-vote" data-cs-vote={id}>
      <div className="cg-prompt"><RichText text={prompt} /></div>
      {options.length > 0 && <ol className="cg-cs-options" type="A">{options.map((o, i) => <li key={i}><RichText text={o} /></li>)}</ol>}
      <p className="cg-muted">{t('cogitaClassSession.present.voteOnly')}</p>
    </div>
  );
}

function Gone({ what }: { what: string }) {
  const t = useT();
  return <p className="wk-error" data-cs-gone={what}>{t('cogitaClassSession.present.gone', { ref: what })}</p>;
}
