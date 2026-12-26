/**
 * 2026-12-13 (T1–T9) — DER LERNWEG IN DER APP: die Basis aus der Bibliothek (`teachBaseOf` über ihren Einträgen, ihrem Graphen der
 * Voraussetzungen und ihren aufgelösten Abläufen) und „gekonnt" eines Turms mit genau der Regel der Weltkarte (`learnerTowers.ts`,
 * 2026-12-26: die Kenntnis gewinnt und hält einen Turm) — ein Turm, der kein Ort der Karte ist, nach demselben Anteil seiner Karten.
 * Nichts davon wird gespeichert.
 */

import type { Card } from '../cardBasics';
import { cardKnowness } from '../knowing';
import { FORGOTTEN } from '../knowness';
import type { Learner } from '../learn';
import { fieldsOf, valuesOf } from '../schema';
import type { CogitaLibrary } from '../store';
import { learnerGauge } from '../storyLock';
import { oneEach } from '../variants';
import { learnerTowers } from '../worldmap/learnerTowers';
import { rulesOf, shareOfWin } from '../worldmap/model';
import { flowsOf, worldInputOf } from '../worldmap/wmInput';
import { readWorld } from '../worldmap/wmGraph';
import { linesOf } from '../worldmap/wmLines';
import { effectiveWorldFor } from '../worldmap/wmReview';
import { winLevelOf } from '../worldmap/wmRuns';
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

/** Was von einem Lernenden gebraucht wird (`Learner` hat es; die Prüfung reicht ein kleines Objekt). */
export type MasteryLearner = Pick<Learner, 'progress' | 'marks'> & Partial<Pick<Learner, 'holder' | 'spacing'>>;

/**
 * „GEKONNT" EINES TURMS — die Regel der Weltkarte: gewonnen und noch gehalten (`model/towers.ts`). Ohne Lernenden: nichts gekonnt.
 * `cards`: die Basiskarten.
 */
export function masteryOf(lib: CogitaLibrary, cards: readonly Card[], learner: MasteryLearner | null, now = Date.now()): (tower: string) => boolean {
  if (learner === null) return () => false;
  const base = cards.filter((c) => c.scope === undefined);
  const input = worldInputOf(lib, base);
  const world = readWorld(input);
  const eff = effectiveWorldFor(lib, learner as Learner);
  const { towers } = learnerTowers(lib, { world, lines: linesOf(world, input.flows) }, base, learner, eff, now);
  const memo = new Map<string, boolean>();
  let gauge: ReturnType<typeof learnerGauge> | null = null;
  return (tower) => {
    const place = towers.get(tower);
    if (place !== undefined) return place.conquered;
    let v = memo.get(tower);
    if (v === undefined) {
      /* Kein Ort der Karte (die Karte nimmt andere Arten): derselbe Anteil bekannter Einheiten (ab 10 %) seiner Karten. */
      const own = oneEach(base.filter((c) => (c.about ?? []).includes(tower) || (c.template !== undefined && c.entity === tower)));
      const g = gauge ??= learnerGauge(lib, base, learner as Learner);
      v = own.length > 0 && own.filter((c) => cardKnowness(g, c.key) >= FORGOTTEN).length / own.length >= shareOfWin(rulesOf(eff), winLevelOf(eff)) - 1e-9;
      memo.set(tower, v);
    }
    return v;
  };
}
