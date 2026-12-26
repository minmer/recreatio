/**
 * 2026-12-18, own file since 2026-12-26 — THE LEVEL RULES of a tower (`wmRuns.ts` LevelRule, set per base) as the model reads them. Pure.
 */

export type Attempts = 'any' | 'one' | 'first';
export interface LevelRuleIn {
  /** 0–100: this share of the tower's questions must be known at once. */
  readonly pct: number;
  readonly attempts: Attempts;
}

/** The recommended rules of every new base (`wmRuns.ts` RECOMMENDED_LEVELS). */
export const DEFAULT_RULES: readonly LevelRuleIn[] = [{ pct: 75, attempts: 'any' }, { pct: 90, attempts: 'one' }];

export const fitsAttempts = (tries: number, a: Attempts): boolean => a === 'any' || (a === 'one' ? tries <= 2 : tries === 1);
