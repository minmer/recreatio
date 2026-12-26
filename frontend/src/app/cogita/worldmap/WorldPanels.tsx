/**
 * 2026-11-09 — DIE FELDER NEBEN DER WELTKARTE (spec §4.8: kurz, wenig Text): ein Ort (§7.3 — Stufen, Durchgang, Reihenfolge der
 * Eroberung, woher nie erschienene Karten kommen, „direkt lernen", die Linien hier), ein Abschnitt (§6.1 — die Fahrkarte mit der
 * Quelle jeder neuen Karte), ein Umsteigeort und das Haus (§4.5 — jede Richtung mit Ziel, Folien und Fahrkarte; hier wählt man),
 * die Navigation (§8.2 — der Fahrplan als senkrechte Linie, ein Fenster um den jetzigen Schritt, „Tu możesz też skręcić") und
 * die Liste für Autoren (§11). Rechnet nichts am Modell: alles kommt aus `WorldState`, die Taten aus `PanelActions`.
 */

import { useEffect, useRef, type ReactNode } from 'react';

import type { T } from '../../core/i18n';
import { attemptsText } from './WorldLevels';
import { rgbCss, type LineColour } from './wmColors';
import { stepKey, type Timetable } from './wmNav';
import type { PlanStep } from './wmPlan';
import type { LevelRule } from './wmRuns';
import type { WorldState } from './wmState';
import type { Section, WmIssue } from './wmTypes';
import { reviewPlace } from './wmWays';
import './worldmap.css';

/** Was die Felder tun lassen (die Landschaft führt es aus). */
export interface PanelActions {
  /** Die Erzählung am Anfang dieses Abschnitts öffnen (die Karte hat seine Fahrkarte geprüft). */
  /** 2026-12-10 — `again`: „Odkryj jeszcze raz" — die Erzählung vom Anfang, ohne die gemerkte Stelle. 2026-12-26 (owner: "return to the
      moment where something was paused") — a path left in the middle goes on there by itself; 'start': from the path's beginning. */
  travel(section: string, again?: boolean | 'start'): void;
  learn(cards: readonly string[], title: string): void;
  /** Nur Karten, die wiederholt werden dürfen (`reviewable`). */
  review(cards: readonly string[], title: string): void;
  /** Jede dieser Karten einmal, in zufälliger Folge — auch gut gewusste (die Wiederholung am Haus). */
  repeat(cards: readonly string[], title: string): void;
  run(place: string): void;
  /** „Prowadź mnie tutaj": Navigation in dieser Sitzung (mit einem gewählten Abschnitt). */
  lead(target: string, via?: string): void;
  show(kind: 'place' | 'section', id: string): void;
  open?: (id: string) => void;
}

export interface PanelCtx {
  readonly state: WorldState;
  readonly t: T;
  readonly canLearn: boolean;
  readonly colours: ReadonlyMap<string, LineColour>;
  readonly nameOf: (id: string) => string;
  readonly act: PanelActions;
}

/* -- Kleine Teile ------------------------------------------------------------------------------------------------------------ */

function Chip({ colour }: { colour: LineColour | undefined }) {
  return <span className="cg-wm-chip" aria-hidden="true" ref={(el) => { if (el !== null && colour !== undefined) el.style.background = rgbCss(colour.color); }} />;
}

export function PanelTop({ title, onClose, t }: { title: ReactNode; onClose: () => void; t: T }) {
  return (
    <div className="cg-wm-ptop">
      <h3>{title}</h3>
      <button type="button" className="cg-ls-qclose" aria-label={t('cogitaWorld.panel.close')} onClick={onClose} data-world-panel-close="">×</button>
    </div>
  );
}
const lineOf = (ctx: PanelCtx, s: Section) => ctx.state.lines.lines.get(s.line);
const fromTo = (ctx: PanelCtx, s: Section): string => (s.from === s.to ? ctx.nameOf(s.to) : `${ctx.nameOf(s.from)} → ${ctx.nameOf(s.to)}`);

/* -- Das Haus ------------------------------------------------------------------------------------------------------------------ */

/*
  2026-11-10 (Eigentümer) — AM HAUS DIE WIEDERHOLUNG VON ALLEM unter der gewählten Schwelle (90 % … 130 %; über 100 % heisst „na
  zapas"), jede Karte einmal, in zufälliger Folge. Die Schwelle merkt sich dieses Gerät.
  2026-11-14 (Eigentümer: „auch wenn alle Karten bestanden waren, blieben Türme mit Karten, die nie gefragt wurden") — nicht mehr nur
  Karten eroberter Türme: jede Karte unter der Schwelle in jedem Turm, den man angefangen hat (eine Karte gesehen, erobert oder
  gutgeschrieben); nie berührte Türme bleiben draussen.
  2026-12-26 (owner: "I clicked on repetition and then got an information that wasn't done by me") — only cards answered before; what was
  never asked is new, in a begun tower too (it was once repeated from there, credited towers up to 20 cards at a time).
*/
export const REPEAT_AT = [0.9, 1, 1.15, 1.3] as const;
const REPEAT_KEY = 'cg-wm-repeat-at';
export const keptRepeatAt = (): number => {
  try { const v = Number(localStorage.getItem(REPEAT_KEY)); return (REPEAT_AT as readonly number[]).includes(v) ? v : 1; } catch { return 1; }
};
export const keepRepeatAt = (v: number): void => { try { localStorage.setItem(REPEAT_KEY, String(v)); } catch { /* ohne Speicher: nur jetzt */ } };

/** Die schon gefragten Karten angefangener Türme (ohne ausgesetzte). */
export function homeRepeatPool(state: WorldState): string[] {
  const out: string[] = [];
  const free = (k: string) => state.ctx.suspended?.(k) !== true;
  for (const [, ps] of state.places) {
    const begun = ps.conquered || ps.placed > 0 || ps.cards.some((k) => state.band(k) !== 'unseen');
    if (!begun) continue;
    for (const k of ps.cards) {
      /* 2026-12-04 (Mitgewusst) — was der Lernende durch das Spätere kennt, wiederholt er nicht. */
      if (!free(k) || state.implied(k) || !state.asked(k)) continue;
      out.push(k);
    }
  }
  return [...new Set(out)];
}
/** Was davon unter der Schwelle liegt (was unter 0,1 verfiel, immer). */
export const homeRepeatBelow = (state: WorldState, pool: readonly string[], v: number): string[] => pool.filter((k) => state.band(k) === 'unseen' || state.ctx.knowness(k) < v);

/* -- Die Navigation: der Fahrplan ------------------------------------------------------------------------------------------- */

export function stepText(step: PlanStep, ctx: PanelCtx): string {
  const { t, nameOf, state } = ctx;
  switch (step.kind) {
    case 'travel': {
      const s = state.lines.sections.get(step.section);
      if (s === undefined) return step.section;
      return t('cogitaWorld.nav.travel', { line: lineOf(ctx, s)?.name ?? s.line, from: nameOf(s.from), to: nameOf(s.to) });
    }
    case 'learn': return t('cogitaWorld.nav.learn', { place: nameOf(step.place) });
    case 'review': {
      const s = state.lines.sections.get(step.section);
      /* 2026-11-15 — vor der Eroberung eines Turms: was er verlangt. */
      return s === undefined && step.section.startsWith('tower:') ? t('cogitaWorld.nav.reviewTower', { to: nameOf(step.place) }) : t('cogitaWorld.nav.review', { to: nameOf(s?.to ?? step.place) });
    }
    case 'run': return t('cogitaWorld.nav.run', { place: nameOf(step.place), level: step.level });
    case 'know': return t('cogitaWorld.nav.know', { place: nameOf(step.place) });
  }
}

/**
 * 2026-12-25 (the owner: "when I have clicked a tower or a path, then the name of the path or towers should be displayed") — a step's
 * name in full: its kind, what it is (a story: its line, from → to; any other step: its tower) and the short name the map shows at the
 * thing (a story: its line; else the tower).
 */
export function stepName(step: PlanStep, ctx: PanelCtx): { readonly kind: string; readonly name: string; readonly chip: string } {
  const kind = ctx.t(`cogitaWorld.way.kind.${step.kind}`);
  if (step.kind === 'travel') {
    const s = ctx.state.lines.sections.get(step.section);
    return { kind, name: stepText(step, ctx), chip: s === undefined ? step.section : lineOf(ctx, s)?.name ?? s.line };
  }
  /* 2026-12-26 — a review is named by the last conquered tower its questions come from, never by the tower still ahead. */
  const at = step.kind === 'review' ? reviewPlace(step, (id) => ctx.state.places.get(id)?.conquered === true) : step.place;
  const name = at === null ? stepText(step, ctx) : ctx.nameOf(at);
  return { kind, name, chip: at === null ? kind : name };
}

export function stepMeta(step: PlanStep, ctx: PanelCtx, rules: readonly LevelRule[]): string {
  const { t, state } = ctx;
  switch (step.kind) {
    case 'travel': {
      const s = state.lines.sections.get(step.section);
      return [t('cogitaWorld.panel.newCards', { count: step.cards.length }), s === undefined ? '' : t('cogitaWorld.panel.slides', { count: s.slides }), step.locked ? t('cogitaWorld.nav.locked') : ''].filter((x) => x !== '').join(' · ');
    }
    case 'review':
      /* 2026-11-15 — woher die Karten kommen: die Türme, auf denen der nächste Schritt baut. */
      return [t('cogitaWorld.panel.cards', { count: step.cards.length }), step.towers === undefined || step.towers.length === 0 ? '' : t('cogitaWorld.nav.reviewFrom', { towers: step.towers.map(ctx.nameOf).join(', ') })].filter((x) => x !== '').join(' · ');
    case 'learn':
    case 'know': return t('cogitaWorld.panel.cards', { count: step.cards.length });
    case 'run': {
      const r = rules[step.level - 1];
      const rule = r === undefined ? '' : t('cogitaWorld.run.rule', { pct: r.pct, attempts: attemptsText(r.attempts, t) });
      /* 2026-11-10 — wie viele Karten der Durchgang fragt, die nie gefragt wurden. */
      return [rule, step.upTo > step.level ? t('cogitaWorld.nav.runAll', { upTo: step.upTo }) : '', step.unseen.length > 0 ? t('cogitaWorld.nav.runUnseen', { count: step.unseen.length }) : ''].filter((x) => x !== '').join(' · ');
    }
  }
}

/** Was der jetzige Schritt tun lässt. */
export function stepAction(step: PlanStep, ctx: PanelCtx): string | null {
  const { t, state } = ctx;
  switch (step.kind) {
    case 'travel': {
      const st = state.sections.get(step.section);
      /* 2026-12-03 — eine Fahrt fährt (was fehlt, fragt die Wiederholung davor). */
      return st?.travelled === true ? t('cogitaWorld.panel.travelAgain') : t('cogitaWorld.panel.travel');
    }
    case 'learn':
    case 'know': return t('cogitaWorld.panel.learnDirectlyN', { count: step.cards.length });
    case 'review': return t('cogitaWorld.panel.reviewN', { count: step.cards.length });
    case 'run': return t('cogitaWorld.panel.conquerNow');
  }
}

function Turns({ step, ctx, onChoose }: { step: Extract<PlanStep, { kind: 'travel' }>; ctx: PanelCtx; onChoose: (place: string, section: string) => void }) {
  const { t, state, nameOf } = ctx;
  const effort = (d: number) => (Math.abs(d) < 0.05 ? t('cogitaWorld.nav.costSame') : d > 0 ? t('cogitaWorld.nav.costMore', { n: Math.round(d * 10) / 10 }) : t('cogitaWorld.nav.costLess', { n: Math.round(-d * 10) / 10 }));
  return (
    <details className="cg-wm-turns" data-world-turns={step.alternatives.length}>
      <summary data-world-turns-open="">{t('cogitaWorld.nav.turnHint')}</summary>
      <ul className="cg-wm-rows">
        {step.alternatives.map((a) => {
          const s = state.lines.sections.get(a.section);
          if (s === undefined) return null;
          return (
            <li key={a.section} className="cg-wm-row" data-world-turn={a.section}>
              <span className="cg-wm-rowmain"><Chip colour={ctx.colours.get(s.line)} /><span>{lineOf(ctx, s)?.name ?? s.line}: {fromTo(ctx, s)}</span></span>
              <span className="cg-wm-meta">
                {t('cogitaWorld.panel.slides', { count: a.slides })} · {t('cogitaWorld.nav.covers', { count: a.covers })}
                {a.opens.length > 0 && <> · {t('cogitaWorld.nav.opens', { names: a.opens.slice(0, 3).map(nameOf).join(', ') })}</>} · {effort(a.delta)}
              </span>
              <span className="cg-wm-rowact"><button type="button" className="wk-btn wk-btn-line is-small" onClick={() => onChoose(step.place, a.section)} data-world-turn-choose={a.section}>{t('cogitaWorld.panel.choose')}</button></span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

export function NavPanel({ tt, ctx, rules, onChoose, onGo, onEnd, onPrepare }: {
  tt: Timetable;
  ctx: PanelCtx;
  rules: readonly LevelRule[];
  onChoose: (place: string, section: string) => void;
  onGo: (step: PlanStep) => void;
  onEnd: () => void;
  /** 2026-11-10 — am Turm der zweite Weg: erst wiederholen, was man noch nicht kann. */
  onPrepare?: (step: PlanStep) => void;
}) {
  const { t } = ctx;
  const all = tt.done.length + tt.upcoming.length;
  const boxRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLOListElement | null>(null);
  /* Das Fenster (§8.2): zwei erledigte darüber sichtbar, der Rest durch Blättern. */
  useEffect(() => {
    const box = boxRef.current;
    const list = listRef.current;
    if (box === null || list === null) return;
    const first = list.children[Math.max(0, tt.done.length - 2)] as HTMLElement | undefined;
    if (first !== undefined) box.scrollTop = first.offsetTop;
  }, [tt]);
  const stop = (step: PlanStep, kind: 'done' | 'current' | 'next', key: string) => {
    const meta = stepMeta(step, ctx, rules);
    const action = kind === 'current' && ctx.canLearn ? stepAction(step, ctx) : null;
    return (
      <li key={key} className={`cg-wm-stop is-${kind}`} data-world-stop={stepKey(step)} data-world-stop-kind={step.kind} data-world-stop-state={kind}>
        <span className="cg-wm-stopdot" aria-hidden="true" />
        <div className="cg-wm-stopbody">
          <span className="cg-wm-stoptext">{kind === 'done' ? '✓ ' : ''}{stepText(step, ctx)}</span>
          {meta !== '' && <span className="cg-wm-meta">{meta}</span>}
          {action !== null && (
            <div className="wk-actions">
              <button type="button" className="wk-btn is-small" onClick={() => onGo(step)} data-world-nav-go={step.kind}>{action}</button>
              {step.kind === 'run' && step.prepare.length > 0 && onPrepare !== undefined && <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => onPrepare(step)} data-world-nav-prepare={step.prepare.length}>{t('cogitaWorld.panel.prepareN', { count: step.prepare.length })}</button>}
            </div>
          )}
          {kind !== 'done' && step.kind === 'travel' && step.alternatives.length > 0 && <Turns step={step} ctx={ctx} onChoose={onChoose} />}
        </div>
      </li>
    );
  };
  return (
    <section className="cg-wm-panel cg-wm-nav" data-world-panel="nav" data-world-nav-target={tt.target} data-world-nav-steps={all} data-world-nav-done={tt.done.length}>
      <PanelTop t={t} onClose={onEnd} title={<>⚑ {t('cogitaWorld.nav.target', { name: ctx.nameOf(tt.target) })}</>} />
      <p className="cg-wm-meta" data-world-nav-progress="">{t('cogitaWorld.nav.progress', { done: tt.done.length, all })} · {t('cogitaWorld.map.cardsToGo', { count: tt.cards })}</p>
      {tt.upcoming.length === 0
        ? <p className="wk-note" data-world-nav-arrived="">{t('cogitaWorld.nav.arrived', { name: ctx.nameOf(tt.target) })}</p>
        : (
          <div ref={boxRef} className="cg-wm-tt" data-world-timetable="">
            <ol ref={listRef} className="cg-wm-ttlist">
              {tt.done.map((s, i) => stop(s, 'done', `d:${i}:${stepKey(s)}`))}
              {tt.upcoming.map((s, i) => stop(s, i === 0 ? 'current' : 'next', `u:${stepKey(s)}`))}
            </ol>
          </div>
        )}
      <div className="wk-actions"><button type="button" className="wk-link-btn" onClick={onEnd} data-world-nav-end="">{t('cogitaWorld.nav.end')}</button></div>
    </section>
  );
}

/* -- Die Liste für Autoren (§11, nur Schreibende) ---------------------------------------------------------------------------- */

export function AuthorList({ issues, nameOf, t }: { issues: readonly WmIssue[]; nameOf: (id: string) => string; t: T }) {
  if (issues.length === 0) return <p className="cg-wm-meta" data-world-authors="0">{t('cogitaWorld.issue.none')}</p>;
  const names = (ids: readonly string[]) => {
    const list = [...new Set(ids.map(nameOf))];
    return list.length > 6 ? `${list.slice(0, 6).join(', ')} … (+${list.length - 6})` : list.join(', ');
  };
  const errors = issues.filter((i) => i.level === 'error').length;
  return (
    <details className="cg-wm-authors" data-world-authors={issues.length} data-world-authors-errors={errors}>
      <summary>{t('cogitaWorld.issue.title', { count: issues.length })}</summary>
      <ul className="cg-wm-rows">
        {issues.map((i, n) => (
          <li key={`${i.code}:${n}`} className="cg-wm-row" data-world-issue={i.code} data-world-issue-level={i.level}>
            <span className={`cg-wm-tag is-${i.level}`}>{t(`cogitaWorld.issue.level.${i.level}`)}</span>
            <span>{t(`cogitaWorld.issue.${i.code}`, { ...(i.data ?? {}), count: typeof i.data?.count === 'number' ? i.data.count : i.ids.length, names: names(i.ids) })}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
