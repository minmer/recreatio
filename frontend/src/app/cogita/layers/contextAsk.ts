/**
 * 2026-12-11 — FRAGEN IM KONTEXT (documentation/cogita-layers/DESIGN.md §3.4, D12): welche Fassung einer Gruppe ein Odcinek, ein
 * Arkusz oder Zajęcia fragen — rein (ohne React).
 * <code>
 *   variantFor   die eigene gebundene Fassung des Besitzers (die am wenigsten gekonnte, wenn er mehrere hat), sonst die Basisfassung,
 *                die `pickVariant` wählt (nie beantwortet → zuletzt falsch → am längsten her) — nie die Fassung eines anderen Besitzers
 *   askableIn    was ein Besitzer fragen darf: jede Basisfrage und seine eigenen gebundenen
 * </code>
 */

import type { Card } from '../cardBasics';
import type { Mark } from '../knowness';
import type { CogitaLibrary } from '../store';
import { renamer } from '../learn';
import { groupId, ownLast, pickVariant } from '../variants';

/** Was `variantFor` vom Lernenden braucht: seine Antworten je Karte. */
export interface MarksOf {
  marks(key: string, fingerprint?: string, rename?: (key: string) => string): readonly Mark[];
}

/** Die Kennung einer Gruppe in Karten (`group:<name>`) aus dem Namen (wie in "group" und in Verweisen) oder der Kennung. */
export const groupKey = (group: string): string => (group.startsWith('group:') ? group : groupId(group));

/** Darf dieser Besitzer die Karte fragen? Basisfragen immer, gebundene nur die eigenen. */
export const askableIn = (owner: string) => (card: Pick<Card, 'scope' | 'owner'>): boolean => card.scope === undefined || card.owner === owner;

/**
 * DIE FASSUNG, DIE DER BESITZER FÜR EINE GRUPPE FRAGT. `cards`: die Karten der Basis (`lib.cards()`), `bound`: die gebundenen
 * Karten (`lib.contextCards(owner)`), `group`: Name oder `group:<name>`. Ohne Lernenden: die erste passende. `shown`: in diesem
 * Lauf schon gezeigte Fassungen (kommen nach allen anderen). `null`: die Gruppe hat hier keine Fassung.
 */
export function variantFor(lib: CogitaLibrary, cards: readonly Card[], bound: readonly Card[], group: string, owner: string, learner?: MarksOf | null, shown?: ReadonlySet<string>): Card | null {
  const g = groupKey(group);
  const own = bound.filter((c) => c.group === g && c.owner === owner);
  const pool = own.length > 0 ? own : cards.filter((c) => c.group === g && c.scope === undefined);
  if (pool.length === 0) return null;
  if (pool.length === 1 || learner == null) return pool[0]!;
  const rename = renamer(lib.merges());
  const byKey = new Map(pool.map((c) => [c.key, c] as const));
  const key = pickVariant(pool.map((c) => c.key), (k) => ownLast(learner.marks(k, byKey.get(k)?.fingerprint, rename)), () => Math.random(), shown);
  return (key === null ? undefined : byKey.get(key)) ?? pool[0]!;
}
