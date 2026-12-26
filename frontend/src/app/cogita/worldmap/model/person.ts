/**
 * 2026-12-24 — PEOPLE WHO TELL STORIES ASK FIRST (documentation/world-map/GUARDIANS-ORDER.md §7). Pure: no React, no texts.
 * Checked in `scripts/app-wm-person-check.mjs`. It replaces the rule "the beginning of every story is open to everybody".
 * <code>
 *   needs      what the story really needs (`personNeedsOf`): the episode's own `needs` — single questions ("@question": exactly
 *              these) and towers; a needed tower without named questions → its widest questions, at most WIDEST_MAX. `needs`
 *              absent: the towers the map derives for the story (`StoryLayer.required`). `needs: []`: open to everybody (null)
 *   asks       `personAsks`: of those only what is not known now — the one measure (`evidence.ts` knownAt: 10 % or more, answered
 *              anywhere but on the tower's own path) is skipped; a conquered tower needs nothing more.
 *              Questions that cover others of the list come first (a right answer may make the rest unnecessary: ask again after
 *              each answer). Empty → a speech bubble; else a lock
 *   widest     the tower's questions that cover the most others (`covers`); equal: the later ones of the tower (its order puts
 *              what is needed first, so the later ones build on more)
 *   talk       `storyTalk`: 'bubble' (one can talk now: nothing missing, open to everybody, or the story already begun) or 'lock'
 * </code>
 * Answers given to a person are ordinary answers (`VIA.talk(story, id)`, source helper). A wrong one has no consequence here.
 */

import { knownAt } from './evidence';
import type { ChallengeWorld } from './challenge';
import { hasTower, type ModelState, type ModelWorld } from './world';

/** At most this many questions stand for a needed tower without named questions. */
export const WIDEST_MAX = 3;

export interface PersonNeeds {
  readonly towers: readonly string[];
  /** Question entry ids, card keys or groups. */
  readonly questions: readonly string[];
  /** 2026-12-26 — what the story needs in another world ("@@…"): the person names it (with the way there), he never asks it. Absent: nothing. */
  readonly outer?: readonly string[];
}

/**
 * What a story needs, from its episode: `raw` = the episode's own `needs` with references resolved (towers and questions, as
 * `resolveEpisode` gives them — NOT the map's tower-only list); absent → `derived` (the map's required towers). `[]` → null: open to
 * everybody. Anything that is not a tower counts as a question (`groupsOfRef` drops what the world does not know).
 * `derivedOuter` (2026-12-26): what the map derives for it in other worlds (`StoryLayer.outer`), when the episode states nothing itself.
 */
export function personNeedsOf(raw: readonly string[] | undefined, derived: readonly string[], isTower: (id: string) => boolean, derivedOuter: readonly string[] = []): PersonNeeds | null {
  if (raw === undefined) return { towers: [...new Set(derived.filter(isTower))], questions: [], ...(derivedOuter.length === 0 ? {} : { outer: derivedOuter }) };
  if (raw.length === 0) return null;
  const outer = [...new Set(raw.filter((x) => x.startsWith('@@')))];
  return { towers: [...new Set(raw.filter(isTower))], questions: [...new Set(raw.filter((x) => !isTower(x) && !x.startsWith('@@')))], ...(outer.length === 0 ? {} : { outer }) };
}

/** The groups a reference stands for: a question entry → its groups; a card key → its group; a group → itself. */
export function groupsOfRef(model: ModelWorld, ref: string): readonly string[] {
  const q = model.questionGroups.get(ref);
  if (q !== undefined) return q;
  const g = model.cardGroup.get(ref);
  if (g !== undefined && model.groups.has(g)) return [g];
  return model.groups.has(ref) ? [ref] : [];
}

/** The widest questions of a tower (most covered groups first; equal: the later ones of the tower), at most `max`. */
export function widestOf(w: ChallengeWorld, tower: string, max = WIDEST_MAX): string[] {
  const gs = w.model.towers.get(tower)?.groups ?? [];
  const n = (g: string) => (w.covers.get(g) ?? []).length;
  return gs.map((g, i) => ({ g, i })).sort((a, b) => n(b.g) - n(a.g) || b.i - a.i).slice(0, Math.max(0, max)).map((x) => x.g);
}

/**
 * The groups the person still asks: named questions exactly; for a needed tower without named questions its widest ≤ 3 questions
 * (none when the tower is conquered); only those not known now. Empty → he can be talked to (speech bubble).
 */
export function personAsks(w: ChallengeWorld, state: ModelState, needs: PersonNeeds): readonly string[] {
  const now = state.now;
  const list: string[] = [];
  const same = (a: string, b: string) => (w.covers.get(a)?.includes(b) ?? false) && (w.covers.get(b)?.includes(a) ?? false);
  const add = (g: string) => { if (!list.some((x) => x === g || same(x, g)) && !knownAt(state.groups.get(g), now)) list.push(g); };
  for (const q of needs.questions) for (const g of groupsOfRef(w.model, q)) add(g);
  for (const t of needs.towers) {
    const ts = state.towers.get(t);
    if (ts === undefined || ts.conquered) continue;
    for (const g of widestOf(w, t)) add(g);
  }
  const rank = new Map(list.map((g, i) => [g, i] as const));
  const covering = (g: string) => { const c = w.covers.get(g) ?? []; return list.filter((x) => x !== g && c.includes(x)).length; };
  return list.slice().sort((a, b) => covering(b) - covering(a) || rank.get(a)! - rank.get(b)!);
}

export type Talk = 'bubble' | 'lock';

/**
 * The mark above the person (§7) and what he asks: `needs` null (open to everybody) or `begun` (the learner already listened —
 * nothing he had is taken away) → bubble; else bubble when nothing is missing, lock otherwise.
 */
export function storyTalk(w: ChallengeWorld, state: ModelState, needs: PersonNeeds | null, o: { readonly begun?: boolean } = {}): { readonly talk: Talk; readonly asks: readonly string[]; readonly outer?: readonly string[] } {
  if (needs === null || o.begun === true) return { talk: 'bubble', asks: [] };
  const asks = personAsks(w, state, needs);
  /* 2026-12-26 — what is missing in another world holds the story up, too; it is named (`outer`), not asked. */
  const outer = (needs.outer ?? []).filter((r) => !hasTower(state, r));
  return { talk: asks.length === 0 && outer.length === 0 ? 'bubble' : 'lock', asks, ...(outer.length === 0 ? {} : { outer }) };
}
