/**
 * 2026-12-24 (guardians order §3, §4, §7) — WHAT THE HOST'S BOX SAYS before a challenge and above a person. Pure (the texts come in
 * through `t`), no React: the host (MapView) renders the line and the buttons in its own box above the thing.
 * <code>
 *   challengeNeed(w, state, target)     how much a challenge would still ask (the lights of all its guardians) of how many questions
 *   challengeBox(t, need, kind)         the line ("Hier ist noch alles neu. Kennst du es schon? Dann zeig es.") and the buttons:
 *                                       a region: Herausfordern + Kennenlernen (always); 2026-12-27 (owner) a tower, top to bottom:
 *                                       Kennenlernen (the path that explains it: first, the filled one), in a cascade (with towers
 *                                       beneath to win), only this tower (last)
 *   missingLine(t, n)                   the box above a tower: "Noch 3 Fragen fehlen."
 *   personBox(t, person)                a person with a lock: his own sentence (`before`, else a general one) + "2 Fragen beantworten"
 *                                       + Kennenlernen; nothing left to ask: the speech bubble, his `welcome` and "Zuhören"
 *   fmtTime(t, ms) · brightOf(ms, time) the learner's own time · a quick answer's slightly brighter light (0..1)
 * </code>
 */

import type { T } from '../../../core/i18n';
import type { ModelState } from '../model';
import { lifeOf, startChallenge, type ChallengeTarget, type ChallengeWorld } from '../model/challenge';

export interface ChallengeNeed {
  /** The lights of every guardian it would bring: the questions still missing. */
  readonly missing: number;
  /** All question groups of the target: every tower of the region (won ones too), the tower, the tower with its foundation — so
   *  "everything is new" is said only where nothing at all is known yet. */
  readonly all: number;
  /** The towers whose guardians would take part (not yet won). */
  readonly towers: readonly string[];
}

/** How much a challenge of `target` would still ask now. */
export function challengeNeed(w: ChallengeWorld, state: ModelState, target: ChallengeTarget): ChallengeNeed {
  const cs = startChallenge(w, state, target, state.now, 'preview');
  const towers = [...new Set(cs.towers)];
  let missing = 0, all = 0;
  const taking: string[] = [];
  for (const id of towers) {
    const life = lifeOf(w, state, id).length;
    if (life > 0) taking.push(id);
    missing += life;
  }
  const scope = new Set(target.kind === 'region' ? w.model.regions.get(target.region)?.towers ?? towers : target.kind === 'repeat' ? towers : [target.tower, ...towers]);
  for (const id of scope) all += w.model.towers.get(id)?.groups.length ?? 0;
  return { missing, all: Math.max(all, missing), towers: taking };
}

export interface BoxButton {
  /** challenge: start it · withFoundation: the tower with the towers it stands on · getToKnow: learn it (the explanation path) ·
   *  answer: a person's questions · listen: the person's story. */
  readonly key: 'challenge' | 'withFoundation' | 'getToKnow' | 'answer' | 'listen';
  readonly label: string;
  /** A quieter (outlined) button. */
  readonly line?: boolean;
}

export interface BoxSays {
  readonly line: string;
  readonly buttons: readonly BoxButton[];
}

/**
 * The box before a challenge: honest about how much is new; "Kennenlernen" always beside it. `foundation`: on a tower, how many
 * towers beneath it a challenge "with foundation" would add (0: no such button).
 */
export function challengeBox(t: T, need: ChallengeNeed, kind: ChallengeTarget['kind'], foundation = 0): BoxSays {
  const line = need.missing === 0 ? t('cogitaChallenge.box.none')
    : need.missing >= need.all ? t('cogitaChallenge.box.allNew')
      : t('cogitaChallenge.box.some', { count: need.missing, all: need.all });
  const buttons: BoxButton[] = [];
  if (kind === 'region') {
    if (need.missing > 0) buttons.push({ key: 'challenge', label: t('cogitaChallenge.box.challenge') });
    buttons.push({ key: 'getToKnow', label: t('cogitaChallenge.box.getToKnow'), line: need.missing > 0 });
    return { line, buttons };
  }
  buttons.push({ key: 'getToKnow', label: t('cogitaChallenge.box.getToKnow') });
  if (need.missing > 0 && foundation > 0) buttons.push({ key: 'withFoundation', label: t('cogitaChallenge.box.withFoundation'), line: true });
  if (need.missing > 0) buttons.push({ key: 'challenge', label: t('cogitaChallenge.box.challenge'), line: true });
  return { line, buttons };
}

/** The box above a tower: how many questions are still missing (the exact number of his lights). */
export const missingLine = (t: T, n: number): string => t('cogitaChallenge.box.missing', { count: n });

export interface PersonIn {
  readonly name: string;
  /** The episode's own `before` / `welcome` (absent or empty: the general sentence). */
  readonly before?: string | null;
  readonly welcome?: string | null;
  /** What he still asks (`personAsks`): empty → one can talk to him. */
  readonly asks: readonly string[];
  /** 2026-12-26 — his story still needs something of another world (`storyTalk` outer): he says so and the box names it with the way there; he never asks it. */
  readonly elsewhere?: boolean;
}

export interface PersonSays extends BoxSays {
  readonly talk: 'lock' | 'bubble';
}

/** The box above a person: he speaks himself. */
export function personBox(t: T, p: PersonIn): PersonSays {
  const own = (s: string | null | undefined): string | null => (typeof s === 'string' && s.trim() !== '' ? s.trim() : null);
  /* Nothing left to ask, only something of another world: no question and no "Listen" — the ways there stand under his sentence. */
  if (p.asks.length === 0 && p.elsewhere === true) return { talk: 'lock', line: t('cogitaWorlds.needs.person'), buttons: [] };
  if (p.asks.length === 0) return { talk: 'bubble', line: own(p.welcome) ?? t('cogitaChallenge.person.welcome'), buttons: [{ key: 'listen', label: t('cogitaChallenge.person.listen') }] };
  return {
    talk: 'lock', line: own(p.before) ?? t('cogitaChallenge.person.before'),
    /* 2026-12-27 (the owner) — first (highlighted) learn all that is needed, then answer his questions; no "Get to know" any more */
    buttons: [{ key: 'getToKnow', label: t('cogitaChallenge.person.learnAll') }, { key: 'answer', label: t('cogitaChallenge.person.answer', { count: p.asks.length }), line: true }]
  };
}

/** The learner's own time, calmly: "42 s", "3 min 5 s". */
export function fmtTime(t: T, ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? t('cogitaChallenge.time.sec', { sec: s }) : t('cogitaChallenge.time.minSec', { min: Math.floor(s / 60), sec: s % 60 });
}

/** Under this many seconds (× the question's `time`) an answer is quick. */
export const QUICK_S = 8;

/** A quick answer's slightly brighter light: 0 (not quick) … 1 (at once). Nothing else depends on speed. */
export function brightOf(ms: number, time = 1): number {
  const quick = QUICK_S * 1000 * (Number.isFinite(time) && time > 0 ? time : 1);
  return ms >= quick || !Number.isFinite(ms) ? 0 : Math.round(100 * (1 - Math.max(0, ms) / quick)) / 100;
}
