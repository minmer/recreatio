/**
 * 2026-12-26 — WHAT A TOWER, A STORY OR A LABORATORY NEEDS IN ANOTHER WORLD, as the learner reads it (documentation/COGITA-WORLDS.md, 4c):
 * "Mathematics: you have 25 of the 100 towers there. Fractions — you need this one, and you have it. Equations — you need this one, and you
 * do not have it yet: go there and win it." Every line is the way there; ‹ over there leads back to the same thing (`?z=`, `leaveTo.ts`).
 * <code>
 *   has       ✓ and calm · lacks: the one that counts, with its frame · unknown: still being looked up, and no number
 *   away      (he cannot read that world, or the worlds need each other in a circle): NOTHING, as if the world needed nothing outside
 * </code>
 * It decides nothing (`worlds/outerNeeds.ts` says who does) and nobody here ever ASKS something of another world: it is named, with the way.
 */

import { useEffect, useMemo, useReducer } from 'react';

import { rich, useT, type T } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { TexText } from '../../ui/tex/Tex';
import type { Learner } from '../learn';
import { followNoted } from '../learnNext/NextStepCard';
import { besideOf, onPicture, pictureNow } from '../worlds/beside';
import { outerSeen, type OuterWorldSeen } from '../worlds/outerNeeds';
import './outerNeeds.css';

const MARK = { has: 'check', lacks: 'ahead', unknown: 'clock' } as const;

export interface OuterNeedsProps {
  /** "@@mathe:@fractions" … (`ModelTower.outer`, `StoryLayer.outer`, `LabLayer.outer`, `StoryLock.outer`). */
  readonly refs: readonly string[];
  readonly learner: Learner | null;
  /** The tower here that needs them (without it a circle between worlds is not recognised). */
  readonly by?: string;
  /** The lasting address of the thing here: ‹ in the other world leads there. */
  readonly back: string;
}

/** What is seen of these references now; empty: nothing. */
export const outerSeenBy = (p: OuterNeedsProps): readonly OuterWorldSeen[] => (p.learner === null || p.refs.length === 0 ? [] : outerSeen(p.refs, {
  beside: besideOf(p.learner), pictureOf: (id) => pictureNow(p.learner!.holder, id), now: Date.now(), back: p.back, ...(p.by === undefined ? {} : { by: p.by })
}));

export function OuterNeeds(p: OuterNeedsProps) {
  const t = useT();
  /* Another world's picture came (or was made here): the numbers are read again. */
  const [seenAt, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => onPicture(() => again()), []);
  const beside = besideOf(p.learner);
  const worlds = useMemo(() => outerSeenBy(p), [p.refs.join(' '), p.learner, p.by, p.back, beside, seenAt]); // eslint-disable-line react-hooks/exhaustive-deps
  return <OuterWorlds worlds={worlds} t={t} />;
}

const bold = { b: (s: string) => <strong><TexText text={s} /></strong> };

/** The same without a learner behind it (the check and the pictures render it so). */
export function OuterWorlds({ worlds, t }: { readonly worlds: readonly OuterWorldSeen[]; readonly t: T }) {
  if (worlds.length === 0) return null;
  return (
    <section className="cg-outer" aria-label={t('cogitaWorlds.needs.label')} data-outer-needs={worlds.reduce((n, w) => n + w.things.length, 0)}>
      {worlds.map((w) => (
        <div key={w.libraryId} className="cg-outer-world" data-outer-world={w.libraryId}>
          <p className="cg-outer-head">{w.count === null ? <strong><TexText text={w.name} /></strong>
            : rich(w.count.have === 0 ? t('cogitaWorlds.needs.none', { world: w.name, count: w.count.of }) : t('cogitaWorlds.needs.have', { world: w.name, have: w.count.have, count: w.count.of }), bold)}</p>
          <ul className="cg-outer-list">
            {w.things.map((x) => (
              <li key={x.ref}>
                <a className={`cg-outer-go is-${x.state}`} href={x.href} onClick={followNoted} data-outer-ref={x.ref} data-outer-state={x.state}>
                  <Icon name={MARK[x.state]} />
                  <span>{x.name === null ? t(`cogitaWorlds.needs.some.${x.state}`) : rich(t(`cogitaWorlds.needs.${x.state}`, { name: x.name }), bold)}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** One line per world for places that only say why something waits ("what comes next" after a path): what is missing there. */
export const outerWhy = (t: T, worlds: readonly OuterWorldSeen[]): string[] => worlds.flatMap((w) => {
  const lacks = w.things.filter((x) => x.state === 'lacks');
  const names = lacks.flatMap((x) => (x.name === null ? [] : [x.name]));
  return lacks.length === 0 ? [] : [names.length === 0 ? t('cogitaWorlds.needs.firstSome', { world: w.name }) : t('cogitaWorlds.needs.first', { world: w.name, names: names.slice(0, 4).join(', ') })];
});
