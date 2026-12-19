/**
 * MODUS „DER LERNENDE" (die Grundlage, zuletzt in der Liste): was die Karte einem Lernenden zeigt — die Ansicht (alle · gewusst · zu
 * entdecken · fällig · Luki), das Ziel und unten der Weg in Schritten — und die Knöpfe über einem Turm und am Start (`learnerButtons`).
 *
 * Der Stand des Lernenden (Navigation, was läuft, Abspielen) lebt im Wirt (`WorldLandscape.tsx`); hier steht, was davon auf die Karte geht.
 */

import type { ReactNode } from 'react';

import type { T } from '../../../core/i18n';
import type { MapMode } from '../mapMode';
import type { PanelActions } from '../WorldPanels';
import { homeRepeatBelow, keepRepeatAt, REPEAT_AT } from '../WorldPanels';
import type { TowerButton } from '../WorldPillars';
import { freshRoads } from '../wmFocus';
import { isPathTarget, type QPath } from '../wmPaths';
import type { LevelProgress } from '../wmRuns';
import { dueCount, dueOf } from '../wmViews';
import type { WorldState } from '../wmState';
import { HOME, type Lines } from '../wmTypes';

interface LearnerButtons {
  /** Die Knöpfe über einem Turm (`HOME`: am Start). */
  readonly tower: (id: string) => TowerButton[];
}

/**
 * 2026-11-14 (Eigentümer: „ein Klick auf einen Turm: Knöpfe über ihm, das Feld daneben ist für die Statistik") — DIE KNÖPFE ÜBER EINEM
 * TURM. Noch nicht erobert: „Odkryj" (voll, das Wichtigere) und „Zdobądź od razu" (umrandet). Erobert: jeder Weg weiter
 * (`freshRoads`, gegangen umrandet) — steht ein Wegweiser am Turm, zuerst seine Fragen; „Powtórz" nur, wenn etwas fällig ist (in der
 * Farbe, wie nötig). Gibt es nichts davon, kein Knopf.
 * AM START (2026-11-14): die Fragen, die hier beginnen, die Wege, die von hier etwas Neues bringen, und „Powtórz (N)" mit der Schwelle
 * (ein Klick auf „< 100 %" wechselt sie: 90 · 100 · 115 · 130 %), dazu der Rundgang.
 * Die Knöpfe zeigen den Stand der Karte (`bs`).
 */
export function learnerButtons(c: {
  readonly bs: WorldState;
  /** Der echte Stand (die Wiederholung am Start). */
  readonly state: WorldState;
  readonly lines: Lines;
  readonly t: T;
  readonly nameOf: (id: string) => string;
  readonly act: PanelActions;
  readonly levelsCount: number;
  readonly levels: ReadonlyMap<string, LevelProgress>;
  readonly pathsAt: (key: string) => readonly QPath[];
  readonly leadPath: (id: string) => void;
  readonly conquerFully: (id: string) => void;
  readonly homePool: readonly string[];
  readonly repeatAt: number;
  readonly setRepeatAt: (v: number) => void;
  /** Der Rundgang über die Karte (am Start); ohne: kein Knopf. */
  readonly startTour?: () => void;
}): LearnerButtons {
  const { bs, state, lines, t, nameOf, act, pathsAt } = c;
  const home = (): TowerButton[] => {
    const out: TowerButton[] = [];
    for (const qp of pathsAt('home')) out.push({ key: `q:${qp.id}`, label: t('cogitaWorld.panel.askButton', { name: qp.title }), onClick: () => c.leadPath(qp.id), data: { 'world-tower-path': qp.id } });
    for (const r of freshRoads(bs, lines, HOME)) {
      const last = r.sections[r.sections.length - 1]!;
      out.push({ key: `r:${r.sections.join('>')}`, label: t('cogitaWorld.panel.roadButton', { name: nameOf(r.to) }),
        onClick: () => (bs.places.get(r.to)?.conquered !== true ? act.lead(r.to, last) : act.show('place', r.to)),
        data: { 'world-onward-to': r.to, 'world-onward-road': r.sections.join(' '), 'world-onward-done': '0' } });
    }
    const list = homeRepeatBelow(state, c.homePool, c.repeatAt);
    const pct = Math.round(c.repeatAt * 100);
    if (list.length > 0) out.push({ key: 'repeat', label: t('cogitaWorld.home.repeatN', { count: list.length }), title: t('cogitaWorld.home.repeatSays'), onClick: () => act.repeat(list, t('cogitaWorld.home.repeatRun', { pct })), data: { 'world-repeat-go': String(list.length) } });
    /* Die Schwelle nur, wenn es überhaupt etwas zu wiederholen gibt. */
    if (c.homePool.length > 0) out.push({ key: 'at', label: t('cogitaWorld.home.below', { pct }), small: true, line: true, title: t('cogitaWorld.home.repeatTitle'),
      onClick: () => { const i = REPEAT_AT.indexOf(c.repeatAt as (typeof REPEAT_AT)[number]); const v = REPEAT_AT[(i + 1) % REPEAT_AT.length]!; c.setRepeatAt(v); keepRepeatAt(v); }, data: { 'world-repeat-at': String(c.repeatAt) } });
    /* 2026-11-14 (Eigentümer) — vom Start aus der Rundgang über die Karte, jederzeit von vorn. */
    if (c.startTour !== undefined) out.push({ key: 'tour', label: t('cogitaWorld.tour.start'), line: true, onClick: c.startTour, data: { 'world-tour-start': '' } });
    return out;
  };
  const tower = (id: string): TowerButton[] => {
    if (id === HOME) return home();
    const ps = bs.places.get(id);
    if (ps === undefined) return [];
    if (!ps.conquered) {
      const unseen = ps.cards.filter((k) => bs.band(k) === 'unseen').length;
      return [
        { key: 'explore', label: t('cogitaWorld.panel.explore'), onClick: () => act.lead(id), data: { 'world-lead': id } },
        { key: 'conquer', label: t('cogitaWorld.panel.conquerDirect'), line: true,
          title: unseen > 0 ? t('cogitaWorld.panel.conquerUnseen', { count: unseen, all: ps.cards.length }) : t('cogitaWorld.panel.conquerSays', { count: ps.cards.length }),
          onClick: () => (c.levelsCount > 0 ? act.run(id) : act.learn(ps.cards.filter((k) => bs.band(k) !== 'known'), nameOf(id))),
          data: { 'world-run-for': String(c.levelsCount > 0 ? Math.min(c.levelsCount, ps.level + 1) : 0), 'world-run-unseen': String(unseen) } }
      ];
    }
    const out: TowerButton[] = [];
    for (const qp of pathsAt(`p:${id}`)) out.push({ key: `q:${qp.id}`, label: t('cogitaWorld.panel.askButton', { name: qp.title }), onClick: () => c.leadPath(qp.id), data: { 'world-tower-path': qp.id } });
    for (const r of freshRoads(bs, lines, id)) {
      const last = r.sections[r.sections.length - 1]!;
      const toConquer = bs.places.get(r.to)?.conquered !== true;
      out.push({ key: `r:${r.sections.join('>')}`, label: t('cogitaWorld.panel.roadButton', { name: nameOf(r.to) }), line: r.travelled,
        onClick: () => (toConquer ? act.lead(r.to, last) : act.show('place', r.to)),
        data: { 'world-onward-to': r.to, 'world-onward-road': r.sections.join(' '), 'world-onward-done': r.travelled ? '1' : '0' } });
    }
    /* 2026-11-14 (Eigentümer) — erobert, aber nicht „Mistrzowsko": „Zdobądź w pełni" (erst die Stufen mit Erklärung, dann Start). */
    if (c.levelsCount > 0 && c.levels.get(id)?.perfect !== true) out.push({ key: 'full', label: t('cogitaWorld.panel.conquerFully'), line: true, onClick: () => c.conquerFully(id), data: { 'world-conquer-full': id } });
    const due = dueOf(bs, id);
    const asks = dueCount(bs, id);
    if (due.length > 0) out.push({ key: 'review', label: t('cogitaWorld.panel.reviewN', { count: asks }), score: ps.share, onClick: () => act.review(due, nameOf(id)), data: { 'world-review': String(asks) } });
    return out;
  };
  return { tower };
}

export function learnerMode(v: {
  readonly lit: ReadonlySet<string> | null;
  readonly goal: string | null;
  /** Der Weg in Schritten (unten). */
  readonly wayCard: ReactNode;
}): MapMode {
  return {
    id: 'learner',
    active: true,
    draw: {
      lit: v.lit,
      /* Ein Weg zu einer Frage ist kein Turm: ohne Fahne. */
      goal: v.goal !== null && isPathTarget(v.goal) ? null : v.goal,
      under: v.wayCard
    }
  };
}
