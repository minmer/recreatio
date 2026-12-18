/**
 * 2026-11-14 — EIN ERFUNDENER STAND DER WELT (`tourInput`): derselbe Turm erst unberührt, dann begonnen, mit Stufe, erobert, fällig — als
 * Eingabe der Welt, wie sie für den echten Lernenden gerechnet wird (`stateOf`). Rein (ohne React), nie gespeichert. Der Rundgang über
 * die Karte (`regions/MapTour.tsx`) zeigt den echten Stand; dieser erfundene dient der Planung einer Stunde (`lesson/lessonPlan.ts`:
 * wie sicher die Klasse kann, was vor dem Anfang liegt).
 */

import type { Facts } from '../logic';
import { stepOwner } from './wmLines';
import type { LearnerInput } from './wmState';
import type { Lines, World } from './wmTypes';

/** Ein erfundener Stand: je Turm die Kenntnis seiner Karten, Stufen, „Mistrzowsko", gegangene und halb gegangene Pfade. */
export interface TourSim {
  readonly cards?: ReadonlyMap<string, number>;
  /** Türme, deren Karten zur Hälfte gesehen sind. */
  readonly half?: ReadonlySet<string>;
  readonly levels?: ReadonlyMap<string, number>;
  readonly perfect?: ReadonlySet<string>;
  readonly travelled?: ReadonlySet<string>;
  /** Pfade, deren erste Hälfte gesehen ist. */
  readonly halfway?: ReadonlySet<string>;
  /** Türme, die eine Einstufung gutgeschrieben hat (gestrichelter Ring). */
  readonly placed?: ReadonlySet<string>;
}

/** Kenntnis: frisch gekonnt. */
const FRESH = 3;

/** Der erfundene Stand als Eingabe der Welt (dieselbe Rechnung wie für den echten Lernenden). */
export function tourInput(world: World, lines: Lines, sim: TourSim, now: number): LearnerInput {
  const placeOf = (card: string) => world.cardPlaces.get(card) ?? [];
  const knowness = (card: string): number => {
    let best = 0;
    for (const p of placeOf(card)) {
      const k = sim.cards?.get(p);
      if (k !== undefined) best = Math.max(best, k);
      else if (sim.half?.has(p) === true) {
        const cards = world.places.get(p)?.cards ?? [];
        if (cards.indexOf(card) < Math.ceil(cards.length / 2)) best = Math.max(best, FRESH);
      }
    }
    return best;
  };
  const visited = new Map<string, Set<string>>();
  const visit = (flow: string, step: string) => { const v = visited.get(flow) ?? new Set<string>(); v.add(step); visited.set(flow, v); };
  for (const [ids, share] of [[sim.travelled, 1], [sim.halfway, 0.5]] as const) {
    for (const id of ids ?? []) {
      const s = lines.sections.get(id);
      if (s === undefined) continue;
      for (const step of s.steps.slice(0, Math.max(1, Math.ceil(s.steps.length * share)))) {
        const owner = stepOwner(lines, s.line, step);
        visit(owner.flow, owner.step);
        visit(s.line, owner.step);
      }
    }
  }
  const facts: Facts = { values: {}, knowness: (id) => knowness(id), answered: () => null, visited: new Set(), now: new Date(now) };
  return {
    now, facts, knowness,
    progress: (flow) => { const v = visited.get(flow); return v === undefined ? undefined : { visited: v, done: false }; },
    storyPassed: () => false,
    level: (place) => sim.levels?.get(place) ?? 0,
    perfect: (place) => sim.perfect?.has(place) === true,
    suspended: () => false,
    placed: (place) => (sim.placed?.has(place) === true ? now : 0)
  };
}
