/**
 * 2026-12-13 — „WYBÓR NAUKI" IM GANZEN FENSTER (Seitenbaustein `cogita-choose`, `pages/parts/chooseViews.tsx`), nach dem Vorbild der
 * Bühne einer Live-Stunde (Leinwand der Zajęcia, `classSession/Presenter.tsx`; das Spiel der Weltkarte im ganzen Fenster): der Weg
 * nimmt den ganzen Schirm, oben nur eine schmale Leiste — nachgeladen, erst wenn ein Weg geöffnet wird.
 *
 * <code>
 *   Leiste     (2026-12-13 U) eine schmale Reihe nur aus Zeichen, ohne Text: ‹ zurück zur Seite · ☰ die anderen Wege (eine Liste,
 *              nur bei mehreren — ein Klick wechselt, ohne zur Seite zu gehen) · Bildschirm/Fenster · ×. Name, Art, Ring und Sterne
 *              stehen nicht mehr oben: der Inhalt (Arkusz, Odcinek, Karte) trägt seinen eigenen Kopf
 *   Bühne      der Grund der App (`--wk-ground`, hell oder dunkel nach `theme.ts`), getönt mit der Farbe der Art; die Karte füllt sie
 *              ganz (ihr eigenes Spiel, eingefasst: `contain` macht die Bühne zu ihrem Fenster)
 *   Abschluss  wird der Weg hier zu Ende: eine Tafel unten — Sterne (die neuen leuchten auf), was dazukam, Punkte, der nächste Weg
 *   Bewegung   herein/hinaus gleitend; „ograniczone": nur Überblenden; „wyłączone" oder prefers-reduced-motion: sofort (CSS, `data-motion`)
 *   zurück     Esc (nicht in einem Feld/Dialog, nicht von der Karte selbst genommen), × und „zurück" des Browsers/Telefons; Telefone und
 *              die Android-Hülle: immer das ganze Fenster (ohne Fullscreen-Schnittstelle kein Knopf „Bildschirm")
 * </code>
 */

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { fmtNumber, useT, type T } from '../../core/i18n';
import { useBackStep } from '../../chat/backStep';
import { Icon } from '../../ui/icons';
import { MenuButton } from '../../ui/Menu';
import type { MenuItem } from '../../chat/ChatKit';
import { holdFullPage } from '../../ui/fullPage';
import { usePortal } from '../../ui/Modal';
import { useMotion } from '../../ui/motion';
import { EpisodePlayer } from '../episode/EpisodePlayer';
import { episodesOf } from '../episode/episodeLib';
import { readWorksheet } from '../layers/layers';
import type { Learner } from '../learn';
import { RewardBoard } from '../RewardViews';
import type { RewardRules } from '../rewards';
import type { CogitaLibrary } from '../store';
import { WorksheetRun } from '../worksheet/WorksheetRun';
import { goWord, Stars, wayLabel, wayTitle } from './WayBits';
import { WAY_ICON, type NextWhy, type Way } from './chooseModel';
import type { WayFact } from './wayFacts';
import '../episode/episode.css';
import '../worksheet/worksheet.css';
import './choose.css';

/** Solange sie steht, nimmt „zurück" des Browsers sie fort. */
function BackStep({ onBack }: { onBack: () => void }) {
  useBackStep(onBack);
  return null;
}

const canScreen = (): boolean => typeof document !== 'undefined' && typeof document.documentElement.requestFullscreen === 'function';

/** Der Inhalt eines Weges (Odcinek oder Arkusz) — im Fenster oder, nach dem Verlassen, in der Ablage (der Ton spielt weiter). */
export function WayContent({ lib, learner, way, revision, onClose }: { lib: CogitaLibrary; learner: Learner | null; way: Way; revision: boolean; onClose: () => void }) {
  const t = useT();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- neu mit der Baza
  const episode = useMemo(() => (way.kind === 'episode' ? episodesOf(lib).find((e) => e.id === way.id) : undefined), [lib, lib.revision, way]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sheet = useMemo(() => { if (way.kind !== 'worksheet') return undefined; const d = lib.docs('worksheet').find((x) => x.id === way.id); return d === undefined ? undefined : readWorksheet(d.id, d.data); }, [lib, lib.revision, way]);
  const back = t('cogitaChoose.stage.toPage');
  return (
    <div className="cg cg-stage-content" data-choose-full={way.kind} data-choose-full-item={way.id}>
      {episode !== undefined ? <EpisodePlayer episode={episode} mode="learn" learner={learner} onClose={onClose} backLabel={back} revision={revision} />
        : sheet !== undefined ? <WorksheetRun worksheet={sheet} mode="learn" learner={learner} onClose={onClose} backLabel={back} />
        : <p className="wk-empty">{t('cogitaChoose.stage.gone')}</p>}
    </div>
  );
}

/** 2026-12-13 (U) — die Liste des Wechsels: je Weg Nummer, Zeichen der Art und Titel; der offene ist angehakt. */
export function switchItems(t: T, facts: readonly WayFact[], index: number, onSwitch: (key: string) => void): MenuItem[] {
  return facts.map((o, i) => ({
    label: t('cogitaChoose.stage.wayItem', { n: i + 1, name: wayTitle(o.way) }), icon: WAY_ICON[o.way.kind], checked: i === index,
    onSelect: () => { if (i !== index) onSwitch(o.way.key); }
  }));
}

export interface StageFinish {
  readonly key: string;
  readonly before: WayFact;
  readonly after: WayFact;
  readonly next: { readonly key: string; readonly why: NextWhy } | null;
}

export interface ChooseStageProps {
  readonly facts: readonly WayFact[];
  /** Der offene Weg (Stelle in `facts`). */
  readonly index: number;
  /** Er geht gerade hinaus (Bewegung). */
  readonly leaving: boolean;
  /** Hierhin wandert der Inhalt des Weges. */
  readonly bodyRef: (el: HTMLDivElement | null) => void;
  readonly onLeave: () => void;
  /** Ein anderer Weg des Bausteins, ohne zur Seite zu gehen. */
  readonly onSwitch: (key: string) => void;
  readonly finish: StageFinish | null;
  readonly onFinishClose: () => void;
  readonly rules: RewardRules | null;
  readonly learner: Learner | null;
  /** Ohne DOM (Prüfungen): der Inhalt gleich hier. */
  readonly inline: ReactNode;
}

export function ChooseStage({ facts, index, leaving, bodyRef, onLeave, onSwitch, finish, onFinishClose, rules, learner, inline }: ChooseStageProps) {
  const t = useT();
  const id = useId();
  const portal = usePortal();
  const motion = useMotion();
  const [screen, setScreen] = useState(false);
  const asked = useRef(false);
  const headRef = useRef<HTMLHeadingElement | null>(null);
  const f = facts[index];
  const kind = f?.way.kind ?? 'episode';
  const leaveRef = useRef(onLeave);
  leaveRef.current = onLeave;

  /* Offen: die Seite darunter rollt nicht; der Blick geht auf den Namen; Esc (nicht für die Karte — sie nimmt es selbst) verlässt. */
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const html = document.documentElement;
    html.classList.add('wk-fullframe-locked');
    return () => { html.classList.remove('wk-fullframe-locked'); };
  }, []);
  /* Nur der Weg: die App dahinter (Seitenleiste, Kopfleiste, Leiste des Telefons) tritt zurück (`ui/fullPage.ts`) — beim Hinausgleiten
     kommt sie schon wieder, damit die Seite unter der vergehenden Bühne steht. */
  useEffect(() => (leaving ? undefined : holdFullPage()), [leaving]);
  useEffect(() => { headRef.current?.focus({ preventScroll: true }); }, [f?.way.key]);
  useEffect(() => {
    if (kind === 'world') return undefined;
    const onKey = (e: KeyboardEvent) => {
      /* 2026-12-21 — ein Spiel der Sitzung liegt im eigenen Fenster über der Bühne: Esc gilt nur ihm. */
      if (e.key !== 'Escape' || document.fullscreenElement != null || document.querySelector('.wk-fullframe') !== null) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el !== null && el.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]:not(.cg-stage)') !== null) return;
      window.setTimeout(() => { if (!e.defaultPrevented) leaveRef.current(); }, 0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [kind]);
  /* Der Browser verliess den ganzen Bildschirm (Esc): eine Stufe zurück — das Fenster bleibt. */
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const sync = () => { if (document.fullscreenElement == null && asked.current) { asked.current = false; setScreen(false); } };
    document.addEventListener('fullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      if (asked.current && document.fullscreenElement != null) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);
  const toggleScreen = () => {
    if (screen) { asked.current = false; setScreen(false); if (document.fullscreenElement != null) void document.exitFullscreen().catch(() => undefined); return; }
    setScreen(true);
    void document.documentElement.requestFullscreen().then(() => { asked.current = true; }, () => setScreen(false));
  };

  if (f === undefined) return null;
  const stage = (
    <div className={`cg-stage is-${kind}${leaving ? ' is-leaving' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id}
      data-choose-stage={f.way.key} data-stage-motion={motion} data-stage-screen={screen ? 'screen' : 'page'}>
      <BackStep onBack={onLeave} />
      {/* 2026-12-13 (U, Eigentümer: „oben ist alles unnötig") — keine Zeile mit Text: nur ‹, der Wechsel der Wege (eine Liste, nur bei
          mehreren), Bildschirm und ×; der Name steht für Vorleser (und den Fokus) unsichtbar da, der Inhalt trägt seinen eigenen Kopf. */}
      <header className="cg-stage-rail" data-stage-rail="">
        <button type="button" className="cg-stage-tool" onClick={onLeave} aria-label={t('cogitaChoose.stage.toPage')} title={t('cogitaChoose.stage.leaveSays')} data-stage-leave="">
          <Icon name="back" />
        </button>
        <h2 id={id} ref={headRef} tabIndex={-1} className="cg-stage-name cg-sr">{wayTitle(f.way)}</h2>
        <span className="cg-stage-gap" />
        {facts.length > 1 && (
          <span className="cg-stage-switch" data-stage-ways={facts.length}>
            <MenuButton label={t('cogitaChoose.stage.ways')} icon="list" className="cg-stage-tool" items={switchItems(t, facts, index, onSwitch)} />
          </span>
        )}
        {canScreen() && (
          <button type="button" className="cg-stage-tool" onClick={toggleScreen} aria-label={screen ? t('ui.fullFrame.window') : t('ui.fullFrame.screen')}
            title={screen ? t('ui.fullFrame.windowSays') : t('ui.fullFrame.screenSays')} aria-pressed={screen} data-stage-screen-toggle="">
            <Icon name="fit" />
          </button>
        )}
        <button type="button" className="cg-stage-tool is-x" aria-label={t('cogitaChoose.stage.leaveSays')} title={t('cogitaChoose.stage.leaveSays')} onClick={onLeave} data-stage-x="">
          <Icon name="x" />
        </button>
      </header>
      <div ref={bodyRef} className={`cg-stage-body is-${kind}`} data-stage-body="">{portal === null ? inline : null}</div>
      {finish !== null && finish.key === f.way.key && (
        <FinishPanel finish={finish} facts={facts} rules={rules} learner={learner} onClose={onFinishClose} onSwitch={onSwitch} onLeave={onLeave} />
      )}
    </div>
  );
  return portal === null ? stage : createPortal(stage, portal);
}

/** Die Tafel am Ende eines Weges: die Sterne, was dazukam, Punkte, und wohin als Nächstes. */
function FinishPanel({ finish, facts, rules, learner, onClose, onSwitch, onLeave }: {
  finish: StageFinish; facts: readonly WayFact[]; rules: RewardRules | null; learner: Learner | null; onClose: () => void; onSwitch: (key: string) => void; onLeave: () => void;
}) {
  const t = useT();
  const { before, after } = finish;
  const kind = after.way.kind;
  const pct = (x: number) => fmtNumber(x, { style: 'percent', maximumFractionDigits: 0 }, t.lang);
  const nextIndex = finish.next === null ? -1 : facts.findIndex((f) => f.way.key === finish.next!.key);
  const next = nextIndex < 0 ? null : facts[nextIndex]!;
  return (
    <section className={`cg-stage-finish is-${kind}`} role="status" aria-live="polite" data-stage-finish={after.way.key}>
      <div className="cg-stage-finish-stars"><Stars n={after.stars} from={before.stars} /></div>
      <div className="cg-stage-finish-words">
        <strong className="cg-stage-finish-h">{t(`cogitaChoose.finish.title.${kind}`)}</strong>
        <ul className="cg-stage-finish-gains">
          {after.stars > before.stars && <li data-stage-gain="stars">{t('cogitaChoose.finish.stars', { count: after.stars - before.stars })}</li>}
          {after.progress.know !== null && (
            <li data-stage-gain="know">{t('cogitaChoose.finish.know', { from: pct(before.progress.know ?? 0), to: pct(after.progress.know) })}</li>
          )}
        </ul>
        {rules !== null && learner !== null && <RewardBoard learner={learner} rules={rules} shape="strip" hidden={ONLY_POINTS} live={false} />}
      </div>
      <div className="cg-stage-finish-acts">
        {next !== null && finish.next !== null && (
          <button type="button" className="wk-btn" onClick={() => onSwitch(next.way.key)} data-stage-finish-next={next.way.key}>
            <Icon name={WAY_ICON[next.way.kind]} />{t('cogitaChoose.finish.next', { label: wayLabel(t, next.way, nextIndex), name: wayTitle(next.way) })}
          </button>
        )}
        {next !== null && <span className="cg-stage-finish-why">{t(`cogitaChoose.next.${finish.next!.why}`)} · {goWord(t, next)}</span>}
        <button type="button" className="wk-btn wk-btn-line" onClick={onClose} data-stage-finish-stay="">{t('cogitaChoose.finish.stay')}</button>
        <button type="button" className="wk-link-btn" onClick={onLeave}>{t('cogitaChoose.stage.toPage')}</button>
      </div>
    </section>
  );
}

const ONLY_POINTS: ReadonlySet<string> = new Set(['level', 'badges', 'feed', 'goal']);
