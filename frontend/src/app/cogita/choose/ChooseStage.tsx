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
 * 2026-12-22 (WORKBENCH-ORDER.md C.2, W1) — Leiste, Zurück, Bewegung und Bildschirm sind jetzt die der EINEN Bühne (`ui/stage/`):
 * der Weg ist ein Ort in ihr; ☰ steht in seinem Platz im Kopf der Bühne; die Tafel am Ende bleibt hier.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { fmtNumber, useT, type T } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { MenuButton } from '../../ui/Menu';
import type { MenuItem } from '../../chat/ChatKit';
import { usePortal } from '../../ui/Modal';
import type { PlaceKind } from '../../ui/stage/placeTypes';
import { leaveEntry } from '../../ui/stage/stageStore';
import { StageDock, useStagePlace } from '../../ui/stage/usePlace';
import { useMotion } from '../../ui/motion';
import { CalcDockSlot } from '../calc/calcHost';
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
  const portal = usePortal();
  const motion = useMotion();
  const f = facts[index];
  const kind = f?.way.kind ?? 'episode';
  const leaveRef = useRef(onLeave);
  leaveRef.current = onLeave;
  const [address] = useState(() => (typeof window === 'undefined' ? '' : window.location.hash));
  /*
    2026-12-22 (WORKBENCH-ORDER.md C.2/C.3, W1) — DER WEG IST EIN ORT DER EINEN BÜHNE (`ui/stage/`): ihr Kopf (‹, der Name, darunter wo
    er liegt), ihr Zurück (‹, Esc, „zurück" des Browsers), ihr Knopf für den ganzen Bildschirm. Die eigene Leiste ist fort; die Liste der
    anderen Wege steht im Platz des Ortes im Kopf. Die Welt ist selbst ein Ort (die Karte geht als Karte auf die Bühne): keiner dafür hier.
  */
  const entry = useStagePlace(f === undefined || kind === 'world' ? null : {
    kind: PLACE_OF[kind] ?? 'story', name: wayTitle(f.way), address, inside: null, look: 'fill', cls: 'cg-stage-layer',
    onLeave: () => leaveRef.current()
  });
  /* Der Baustein verlässt den Weg selbst (die Tafel am Ende, das Ende des Inhalts): derselbe Weg hinaus wie mit ‹. */
  useEffect(() => { if (leaving && entry !== null) leaveEntry(entry.key); }, [leaving, entry]);

  if (f === undefined) return null;
  if (kind === 'world') {
    /* Die Karte zieht als eigener Ort auf die Bühne (`MapStartsFull`); hier hängt nur der Inhalt, unsichtbar. */
    const keep = <div ref={bodyRef} className="cg-stage-body is-world" hidden data-stage-body="" data-choose-stage={f.way.key}>{portal === null ? inline : null}</div>;
    return portal === null ? keep : createPortal(keep, portal);
  }
  const stage = (
    <div className={`cg-stage is-${kind}${leaving ? ' is-leaving' : ''}`} data-choose-stage={f.way.key} data-stage-motion={motion}>
      <div ref={bodyRef} className={`cg-stage-body is-${kind}`} data-stage-body="">{portal === null || entry === null ? inline : null}</div>
      {finish !== null && finish.key === f.way.key && (
        <FinishPanel finish={finish} facts={facts} rules={rules} learner={learner} onClose={onFinishClose} onSwitch={onSwitch} onLeave={onLeave} />
      )}
    </div>
  );
  if (entry === null || entry.body === null) return portal === null ? stage : null;
  return (
    <>
      {createPortal(stage, entry.body)}
      {/* W15 — the calculator's strip goes along, below the place in the stage's own row (the world brings its own). */}
      <StageDock><CalcDockSlot /></StageDock>
      {facts.length > 1 && entry.slot !== null && createPortal(
        <span className="cg-stage-switch" data-stage-ways={facts.length}>
          <MenuButton label={t('cogitaChoose.stage.ways')} icon="list" className="cg-stage-tool" items={switchItems(t, facts, index, onSwitch)} />
        </span>,
        entry.slot
      )}
    </>
  );
}

/** 2026-12-22 — welche Art Ort ein Weg ist. */
const PLACE_OF: Readonly<Record<string, PlaceKind>> = { episode: 'story', worksheet: 'worksheet', session: 'question', world: 'map' };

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
