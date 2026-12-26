/**
 * 2026-12-26 — WHY THIS TAKE FOR THIS PHRASE (documentation/CANTORIUM.md "Editor", decision 49): per phrase the take the comp plays,
 * against the best of the others: how far ahead it is and in which aspects, or why it plays although another scores higher — kept to
 * save a cut (`dsp/takes.ts` `autoComp` lets one more cut win at least its cost), or chosen by hand —, and which notes come from
 * another take because this one did not sing them. Pure.
 */

import type { Phrase, TakeScore } from '../../dsp/takes';
import type { Comp } from '../../store/model';

export const ASPECTS = ['pitch', 'timing', 'stability', 'noise', 'clipping', 'missing'] as const;
export type AspectKey = (typeof ASPECTS)[number];

/**
 * `single`: the only take · `best`: clearly the highest score · `near`: the highest, but hardly · `patched`: another scores higher as
 * sung, but with its missing notes taken from another take this one is better · `steady`: another is a little higher, not enough for
 * one more cut · `hand`: chosen by hand against the score · `whole`: no choice per phrase was made, one take plays · `none`: nothing.
 */
export type WhyRule = 'single' | 'best' | 'near' | 'patched' | 'steady' | 'hand' | 'whole' | 'none';

export interface PhraseWhy {
  /** The take that plays (most of) the phrase. */
  readonly take: string | null;
  readonly rule: WhyRule;
  /** The best of the other takes, and how many points the playing one is ahead of it (negative: behind). */
  readonly rival: string | null;
  readonly margin: number;
  /** Where the playing take is better than the rival, and where worse (at least 8 points, the largest first). */
  readonly gains: readonly AspectKey[];
  readonly losses: readonly AspectKey[];
  /** Other takes that sound inside the phrase (a note this take did not sing). */
  readonly patches: readonly string[];
}

const NEAR = 3;
const ASPECT_DIFF = 8;
/** A cut a little inside the phrase is only its border. */
const PATCH_MIN = 0.08;

export function whyPhrases(phrases: readonly Phrase[], scores: readonly TakeScore[], ids: readonly string[], comp: Comp | undefined, active: string | null): PhraseWhy[] {
  const segs = comp?.segments ?? [];
  return phrases.map((ph, i) => {
    const share = new Map<string, number>();
    for (const s of segs) {
      const o = Math.min(s.to, ph.to) - Math.max(s.from, ph.from);
      if (o > 0) share.set(s.take, (share.get(s.take) ?? 0) + o);
    }
    const take = segs.length === 0 ? active : ([...share].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null);
    const of = (id: string) => scores[ids.indexOf(id)]?.phrases[i] ?? null;
    const mine = take === null ? null : of(take);
    if (take === null || mine === null) return { take, rule: 'none', rival: null, margin: 0, gains: [], losses: [], patches: [] };
    const patches = [...share].filter(([id, o]) => id !== take && o >= PATCH_MIN).map(([id]) => id);
    const rival = ids.filter((id) => id !== take).sort((a, b) => (of(b)?.score ?? 0) - (of(a)?.score ?? 0))[0] ?? null;
    const other = rival === null ? null : of(rival);
    if (rival === null || other === null) return { take, rule: 'single', rival: null, margin: 0, gains: [], losses: [], patches };
    const margin = mine.score - other.score;
    const diff = ASPECTS.map((a) => ({ a, d: mine.aspects[a] - other.aspects[a] }));
    const gains = diff.filter((x) => x.d >= ASPECT_DIFF).sort((x, y) => y.d - x.d).slice(0, 2).map((x) => x.a);
    const losses = diff.filter((x) => x.d <= -ASPECT_DIFF).sort((x, y) => x.d - y.d).slice(0, 2).map((x) => x.a);
    const rule: WhyRule = segs.length === 0 ? 'whole'
      : margin >= NEAR ? 'best'
        : margin >= 0 ? 'near'
          : comp?.auto !== true ? 'hand'
            : patches.length > 0 && mine.missing.length > 0 ? 'patched' : 'steady';
    return { take, rule, rival, margin, gains, losses, patches };
  });
}

/** How many phrases each take plays, in the order of `ids` (takes without one left out). */
export function countPerTake(why: readonly PhraseWhy[], ids: readonly string[]): { readonly take: string; readonly count: number }[] {
  return ids.map((take) => ({ take, count: why.filter((w) => w.take === take).length })).filter((x) => x.count > 0);
}
