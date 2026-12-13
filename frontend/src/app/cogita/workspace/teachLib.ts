/**
 * 2026-12-13 (T1–T9) — DER LERNWEG IN DER APP: die Basis aus der Bibliothek (`teachBaseOf` über ihren Einträgen, ihrem Graphen der
 * Voraussetzungen und ihren aufgelösten Abläufen) und „gekonnt" eines Turms mit genau der Regel der Weltkarte: `stateOf` über der
 * gelesenen Welt (Stufen aus den Durchgängen, Einstufung `~placed.<turm>`, Anteil gekonnter Karten, Fassungen einmal, ausgesetzte
 * Karten nie) — ein Turm, der kein Ort der Karte ist, nach demselben Anteil seiner Karten. Nichts davon wird gespeichert.
 */

import type { Card } from '../cardBasics';
import { cardKnowness, impliedVerdict, itemKnowness } from '../knowing';
import type { Learner } from '../learn';
import type { Facts } from '../logic';
import { fieldsOf, valuesOf } from '../schema';
import type { CogitaLibrary } from '../store';
import { learnerGauge } from '../storyLock';
import { unitMap, oneEach } from '../variants';
import { flowsOf, worldInputOf } from '../worldmap/wmInput';
import { readWorld } from '../worldmap/wmGraph';
import { PLACED_PREFIX } from '../worldmap/wmPlacement';
import { effectiveWorldFor } from '../worldmap/wmReview';
import { levelsByPlace } from '../worldmap/wmRuns';
import { stateOf, type LearnerInput } from '../worldmap/wmState';
import type { Lines } from '../worldmap/wmTypes';
import { teachBaseOf, teachFlowOf, type TeachBase } from './teach';

const BASES = new WeakMap<object, { revision: number; base: TeachBase }>();

/** Ein kurzer Satz aus einem Text (Zapis): ohne Zeichen der Auszeichnung, höchstens `n` Zeichen. */
const shortText = (s: string, n = 160): string => {
  const plain = s.replace(/\$[^$]*\$/g, (m) => m.slice(1, -1)).replace(/[#*_`>[\]{}|]/g, '').replace(/\s+/g, ' ').trim();
  return plain.length > n ? `${plain.slice(0, n - 1).trimEnd()}…` : plain;
};

/** DIE BASIS DES LERNWEGS aus der Bibliothek — einmal je Stand. */
export function teachBaseOfLib(lib: CogitaLibrary): TeachBase {
  const had = BASES.get(lib.store);
  if (had !== undefined && had.revision === lib.revision) return had.base;
  const graph = lib.prerequisites();
  const resolve = (ref: string): string | null => {
    const r = ref.trim();
    if (r === '') return null;
    if (r.startsWith('@')) return lib.byImportRef(r.slice(1), 'entity')?.id ?? null;
    return lib.entity(r) !== undefined ? r : lib.resolve(r) ?? null;
  };
  const base = teachBaseOf({
    entries: lib.entities(),
    resolve,
    label: (id) => { const e = lib.entity(id); if (e === undefined) return id; if (e.kinds.includes('question')) return typeof e.data.prompt === 'string' && e.data.prompt.trim() !== '' ? shortText(e.data.prompt, 90) : lib.label(e); return lib.label(e) || id; },
    needs: (id) => graph.needs.get(id) ?? [],
    circles: graph.circles.map((d) => [d.parent, d.child] as const),
    flows: flowsOf(lib).map(teachFlowOf),
    /* Die kurze Beschreibung: das erste lange Textfeld des Eintrags (Text, Zapis). */
    description: (id) => {
      const e = lib.entity(id);
      if (e === undefined) return undefined;
      for (const f of fieldsOf(e, lib.look)) {
        if (f.type !== 'markup' && f.type !== 'text') continue;
        const v = valuesOf(e, f)[0]?.value;
        if (typeof v === 'string' && v.trim() !== '') return shortText(v);
      }
      return undefined;
    }
  });
  BASES.set(lib.store, { revision: lib.revision, base });
  return base;
}

/** Linien braucht „gekonnt" nicht (nur die Fahrkarten und Wege der Karte). */
const NO_LINES: Lines = { lines: new Map(), sections: new Map(), stations: new Map(), introducedBy: new Map(), stepFlow: new Map(), junctions: new Map(), links: [], loops: [], issues: [] };

/** Was von einem Lernenden gebraucht wird (`Learner` hat es; die Prüfung reicht ein kleines Objekt). */
export type MasteryLearner = Pick<Learner, 'progress' | 'marks'> & Partial<Pick<Learner, 'holder' | 'spacing'>>;

/**
 * „GEKONNT" EINES TURMS — die Regel der Weltkarte (`wmState.ts`): erobert (mit Stufen: die letzte Stufe; ohne: der Anteil gekonnter
 * Karten `knownShare`; eine Einstufung gilt bis zu ihrer Stufe). Ohne Lernenden: nichts gekonnt. `cards`: die Basiskarten.
 */
export function masteryOf(lib: CogitaLibrary, cards: readonly Card[], learner: MasteryLearner | null, now = Date.now()): (tower: string) => boolean {
  if (learner === null) return () => false;
  const base = cards.filter((c) => c.scope === undefined);
  const world = readWorld(worldInputOf(lib, base));
  const gauge = learnerGauge(lib, base, learner as Learner);
  const eff = effectiveWorldFor(lib, learner as Learner);
  const progress = learner.progress;
  const levels = levelsByPlace(progress.runs?.values() ?? [], eff.rules, eff.levels);
  const units = unitMap(base);
  const facts: Facts = { values: progress.values ?? {}, knowness: (id) => itemKnowness(gauge, id), answered: () => null, visited: new Set(), now: new Date(now) };
  const input: LearnerInput = {
    now, facts, knowness: (k) => cardKnowness(gauge, k), progress: () => undefined,
    level: (p) => levels.get(p)?.level ?? 0, perfect: (p) => levels.get(p)?.perfect === true,
    suspended: (c) => progress.suspended?.has(c) === true,
    placed: (p) => progress.values?.[`${PLACED_PREFIX}${p}`] ?? 0,
    impliedSkip: (k) => impliedVerdict(gauge, k) === 'skip',
    ...(units === null ? {} : { unitOf: (k: string) => units.get(k) ?? k })
  };
  const state = stateOf(world, NO_LINES, input, { levels: eff.levels, knownShare: eff.knownShare, openAt: eff.openAt });
  const memo = new Map<string, boolean>();
  return (tower) => {
    const place = state.places.get(tower);
    if (place !== undefined) return place.conquered;
    let v = memo.get(tower);
    if (v === undefined) {
      /* Kein Ort der Karte (die Karte nimmt andere Arten): derselbe Anteil gekonnter Einheiten seiner Karten. */
      const own = oneEach(base.filter((c) => (c.about ?? []).includes(tower) || (c.template !== undefined && c.entity === tower)));
      v = own.length > 0 && own.filter((c) => state.band(c.key) === 'known').length / own.length >= eff.knownShare - 1e-9;
      memo.set(tower, v);
    }
    return v;
  };
}
