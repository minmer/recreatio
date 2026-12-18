/**
 * 2026-12-18 — RANKS OF A REGION, WITH WOBBLE (spec Part B5). Pure; names are keys (`cogitaWorldRanks.r1…r4`) unless the world
 * names its ranks (`settings.ranks.names`).
 * <code>
 *   1 Neuling       under the first threshold (or a condition below unmet)
 *   2 Kundschafter  share ≥ 25 % and every core tower started (met or conquered)
 *   3 Kenner        share ≥ 60 % and every core tower conquered
 *   4 Meister       share ≥ 90 %, rank 3's conditions, and the region's fortress solved — a region without a fortress needs none
 *   wobble          the rank shown is the HELD rank: it rises at once; when the computed rank falls below it, the held one stays for
 *                   `graceDays` (a situation "Rang wackelt"), then drops to the computed one. Stored additively as learner values:
 *                     ~rank.<region>        the held rank (1–4; absent: none held yet)
 *                     ~rank.<region>.since  when the computed rank first fell below it (ms; 0: not wobbling)
 *                   `rankStep` takes them and returns what to show and what to write (`write`, null: nothing)
 * </code>
 * Ranks exist on every level; a region's rank comes from all its towers, those of its sub-regions included (`RegionState`).
 */

import type { RankNames, RankSettings } from './settings';
import type { ModelState, ModelWorld } from './world';

export type Rank = 1 | 2 | 3 | 4;
export type FortressState = 'none' | 'open' | 'solved';

/** The locale key of a default rank name. */
export const rankNameKey = (rank: Rank): string => `cogitaWorldRanks.r${rank}`;

/** The world's own name of a rank in `lang` (its list for that language, else its list for every language); null: the default (`rankNameKey`). */
export function rankName(names: RankSettings['names'], rank: Rank, lang: string): string | null {
  const list: RankNames | undefined = names[lang] ?? names['*'];
  return list === undefined ? null : list[rank - 1]!;
}

export interface RankReading {
  readonly region: string;
  readonly rank: Rank;
  readonly share: number;
  readonly core: readonly string[];
  readonly coreStarted: readonly string[];
  readonly coreConquered: readonly string[];
  readonly fortress: FortressState;
  /** What the next rank still needs (null at rank 4). */
  readonly next: {
    readonly rank: Rank;
    /** The share it needs (0–1) and the effort still missing for it. */
    readonly share: number;
    readonly effort: number;
    readonly coreToStart: readonly string[];
    readonly coreToConquer: readonly string[];
    readonly fortress: boolean;
  } | null;
}

const reached = (share: number, pct: number): boolean => share * 100 >= pct - 1e-9;

/** The rank the region has NOW (no wobble). `fortress`: the region's own fortress ('none' when it has none). */
export function readRank(world: ModelWorld, state: ModelState, region: string, settings: Pick<RankSettings, 'thresholds'>, fortress: FortressState = 'none'): RankReading {
  const r = world.regions.get(region);
  const rs = state.regions.get(region);
  const core = r?.core ?? [];
  const share = rs?.share ?? 0;
  const [t2, t3, t4] = settings.thresholds;
  const coreStarted = core.filter((id) => { const t = state.towers.get(id); return t !== undefined && (t.met || t.conquered); });
  const coreConquered = core.filter((id) => state.towers.get(id)?.conquered === true);
  const ok2 = reached(share, t2) && coreStarted.length === core.length;
  const ok3 = ok2 && reached(share, t3) && coreConquered.length === core.length;
  const ok4 = ok3 && reached(share, t4) && fortress !== 'open';
  const rank: Rank = ok4 ? 4 : ok3 ? 3 : ok2 ? 2 : 1;
  const effort = rs?.effort ?? 0;
  const conquered = rs?.conquered ?? 0;
  const next = rank === 4 ? null : (() => {
    const nr = (rank + 1) as Rank;
    const need = (nr === 2 ? t2 : nr === 3 ? t3 : t4) / 100;
    return {
      rank: nr, share: need, effort: Math.max(0, need * effort - conquered),
      coreToStart: core.filter((id) => !coreStarted.includes(id)),
      coreToConquer: nr >= 3 ? core.filter((id) => !coreConquered.includes(id)) : [],
      fortress: nr === 4 && fortress === 'open'
    };
  })();
  return { region, rank, share, core, coreStarted, coreConquered, fortress, next };
}

/* -- Wobble ----------------------------------------------------------------------------------------------------------------- */

export const rankKey = (region: string): string => `~rank.${region}`;
export const rankSinceKey = (region: string): string => `~rank.${region}.since`;

export interface StoredRank {
  /** The held rank; null: none stored. */
  readonly held: Rank | null;
  /** When the computed rank first fell below it (0: not wobbling). */
  readonly since: number;
}

export function readStoredRank(values: Readonly<Record<string, number>> | undefined, region: string): StoredRank {
  const h = values?.[rankKey(region)];
  const s = values?.[rankSinceKey(region)];
  return { held: typeof h === 'number' && h >= 1 && h <= 4 ? (Math.round(h) as Rank) : null, since: typeof s === 'number' && Number.isFinite(s) && s > 0 ? s : 0 };
}

export interface RankView {
  /** What the map shows. */
  readonly rank: Rank;
  readonly computed: Rank;
  readonly wobbling: boolean;
  /** When a wobbling rank drops if left alone. */
  readonly dropsAt: number | null;
  /** Learner values to write now (null: nothing changes). */
  readonly write: Readonly<Record<string, number>> | null;
}

/** One step of the wobble: the computed rank, what is stored, now → what to show and to store. */
export function rankStep(region: string, computed: Rank, stored: StoredRank, now: number, graceDays: number): RankView {
  const grace = Math.max(0, graceDays) * 86_400_000;
  const K = rankKey(region), S = rankSinceKey(region);
  const held = stored.held;
  if (held === null) return { rank: computed, computed, wobbling: false, dropsAt: null, write: computed > 1 ? { [K]: computed } : null };
  if (computed >= held) {
    const write: Record<string, number> = {};
    if (computed !== held) write[K] = computed;
    if (stored.since !== 0) write[S] = 0;
    return { rank: computed, computed, wobbling: false, dropsAt: null, write: Object.keys(write).length === 0 ? null : write };
  }
  if (stored.since === 0) {
    if (grace === 0) return { rank: computed, computed, wobbling: false, dropsAt: null, write: { [K]: computed } };
    return { rank: held, computed, wobbling: true, dropsAt: now + grace, write: { [S]: now } };
  }
  if (now - stored.since >= grace) return { rank: computed, computed, wobbling: false, dropsAt: null, write: { [K]: computed, [S]: 0 } };
  return { rank: held, computed, wobbling: true, dropsAt: stored.since + grace, write: null };
}
