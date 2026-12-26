/**
 * 2026-12-26 (documentation/COGITA-ORDER.md §D1, §4) — ONE CLEAR NEXT STEP, AND THE FREEDOM TO CHOOSE ANOTHER: one sentence, one button,
 * and "Choose something else" (the world; in a base of facts its stories or flows). The same card stands wherever something ends or
 * begins: after a story, a laboratory and a path, on the reviews page, on the start page, on the page of a class, at the world's entrance.
 * What it says is computed in `nextOfBase.ts` (the map's own rule), after the page has painted.
 * <code>
 *   NextStepCard   inside an open base (`useCtx`)
 *   NextStepBody   the same with a step that was computed already (`useNextStep`), or outside a base
 *   choose         two or three regions: a tap makes one the learner's goal (`goal.ts`), and the card says the next step there
 * </code>
 * Movement: none of its own but M7 (the words take the place of the quiet line).
 */

import { useEffect, useId, useState, type MouseEvent, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import type { Card } from '../cardBasics';
import type { Learner } from '../learn';
import type { CogitaLibrary } from '../store';
import { useCtx } from '../ui';
import { readableBases } from '../worlds';
import { towerHash } from '../pointsHere/towerAddress';
import { keepGoal } from './goal';
import type { BaseNext } from './nextOfBase';
import type { NextWords } from './nextWords';
import { useNextStep, type NextNow } from './useNextStep';
import './nextStep.css';

/**
 * A plain tap follows the link and notes where it came from, so ‹ of the place that opens leads back here (`leaveTo.ts`). `same`: what to do
 * when the address stands there already (the world's entrance, come back from exactly this tower).
 */
export function followNoted(e: MouseEvent<HTMLAnchorElement>, same?: () => void): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const was = window.location.hash;
  window.location.hash = e.currentTarget.getAttribute('href') ?? '';
  if (window.location.hash !== was) window.history.replaceState({ ...(window.history.state as object | null), cgFrom: was }, ''); else same?.();
}

/** Where "Choose something else" leads. */
export function elseHref(lib: CogitaLibrary, href: (...tail: readonly string[]) => string, world: boolean): string {
  return world ? href('swiat') : lib.docs('episode').length > 0 ? href('odcinki') : lib.docs('flow').length > 0 ? href('przebiegi') : href('nauka');
}

export interface NextStepBodyProps {
  readonly now: NextNow;
  readonly lib: CogitaLibrary;
  readonly href: (...tail: readonly string[]) => string;
  readonly learner: Learner | null;
  /** The small word above the sentence (absent: "Next"); null: none. */
  readonly title?: string | null;
  /** Instead of "Choose something else" (the world's entrance: "Open the map"); null: nothing beside the button. */
  readonly beside?: ReactNode;
  /** Instead of the way the step names (the world's entrance, where the step is only "open the map"). */
  readonly main?: ReactNode;
  /** The step's address is where one stands already. */
  readonly onSame?: () => void;
  /** On a card already: no frame of its own. */
  readonly bare?: boolean;
  /** The step is not the main thing of the page: a quieter button. */
  readonly quiet?: boolean;
  /** Regions to choose from are buttons that set the goal; false: only the way to the map (a card outside the base writes nothing). */
  readonly sets?: boolean;
}

export function NextStepBody({ now, lib, href, learner, title, beside, main, onSame, bare = false, quiet = false, sets = true }: NextStepBodyProps) {
  const t = useT();
  const says = useId();
  const { ready, next, words, failed } = now;
  const btn = `wk-btn${quiet ? ' wk-btn-line' : ''} cg-next-btn`;
  const free = elseHref(lib, href, next !== null || failed);
  /* Everything is known ("look around freely"), or the region is chosen in the world: the button itself leads there, one way is enough. */
  const other = beside !== undefined ? beside : next !== null && (words?.what === 'done' || (words?.what === 'choose' && !sets)) ? null
    : <a className="wk-link-btn cg-next-else" href={free} onClick={(e) => followNoted(e)} data-next-else="">{t('cogitaNext.card.else')}</a>;
  const chooses = words?.what === 'choose' && sets && learner !== null ? words.regions ?? [] : null;
  return (
    <section className={`cg-next${bare ? ' is-bare' : ''}`} aria-label={t('cogitaNext.card.label')} aria-busy={!ready || undefined} data-next-step={!ready ? 'finding' : words?.what ?? 'none'}>
      {title !== null && <p className="cg-next-title">{title ?? t('cogitaNext.card.title')}</p>}
      <div className="mo-swap cg-next-words">
        {!ready ? <p className="cg-next-say is-finding" role="status">{t('cogitaNext.card.finding')}</p>
          : <p id={says} className="cg-next-say is-real" data-next-say="">{words?.say ?? t('cogitaNext.card.failed')}</p>}
      </div>
      <div className="cg-next-go">
        {ready && chooses !== null && chooses.map((r) => (
          <button key={r.key} type="button" className={btn} onClick={() => void keepGoal(learner!, lib.libraryId, { kind: 'region', id: r.key })} data-next-region={r.key}>{r.name}</button>
        ))}
        {/* The room of the button while the step is being found: nothing moves under the finger when it comes. */}
        {!ready && <span className={`${btn} is-finding`} aria-hidden="true">{t('cogitaNext.go.tower')}</span>}
        {ready && (main ?? (chooses === null && words !== null && <a className={btn} href={words.href} aria-describedby={says} onClick={(e) => followNoted(e, onSame)} data-next-go={words.what}>{words.button}</a>))}
        {(ready || beside !== undefined) && other}
      </div>
    </section>
  );
}

/**
 * Whether this account can go where the card leads. Inside the base (`learnerStatus` is known there) always; a story or a laboratory on a
 * page is shown to visitors, too: only who reads the base with their own account gets a way into it.
 */
export function useReaches(): boolean {
  const { lib, me, learnerStatus } = useCtx();
  const inside = learnerStatus !== undefined;
  const [reads, setReads] = useState(false);
  useEffect(() => {
    if (inside || me === null) { setReads(false); return undefined; }
    let alive = true;
    void readableBases(me).then((list) => { if (alive) setReads(list.some((b) => b.libraryId.toLowerCase() === lib.libraryId.toLowerCase())); }, () => undefined);
    return () => { alive = false; };
  }, [inside, me, lib.libraryId]);
  return inside || reads;
}

type CardProps = { readonly learner: Learner | null; readonly cards?: readonly Card[] | null } & Pick<NextStepBodyProps, 'title' | 'beside' | 'bare' | 'quiet'>;

/** Nothing where it could lead nowhere (`useReaches`). */
export function NextStepCard(props: CardProps) {
  return useReaches() ? <OwnStep {...props} /> : null;
}

function OwnStep({ learner, cards, ...rest }: CardProps) {
  const { lib, me, href, name, learnerStatus } = useCtx();
  const now = useNextStep({ lib, me, href, baseName: name, learner, waits: learner === null && learnerStatus?.status === 'loading', ...(cards === undefined ? {} : { cards }) });
  return <NextStepBody now={now} lib={lib} href={href} learner={learner} {...rest} />;
}

/**
 * At the end of a path outside the map (`StoryNextChoices.tsx`): first the arena of its tower ("Now show it") when the tower is not won,
 * else — and in a base of facts — the next step.
 */
export function PathEndCard({ learner, flow }: { readonly learner: Learner | null; readonly flow: string }) {
  return useReaches() ? <PathEnd learner={learner} flow={flow} /> : null;
}

function PathEnd({ learner, flow }: { readonly learner: Learner | null; readonly flow: string }) {
  const t = useT();
  const { lib, me, href, name, learnerStatus } = useCtx();
  const now = useNextStep({ lib, me, href, baseName: name, learner, waits: learner === null && learnerStatus?.status === 'loading' });
  const { next } = now;
  const tower = next === null ? null : arenaOf(next, flow);
  if (next === null || tower === null) return <NextStepBody now={now} lib={lib} href={href} learner={learner} />;
  const words: NextWords = {
    what: 'tower', say: t('cogitaNext.pathEnd', { name: next.still.at.world.places.get(tower)?.label ?? tower }), button: t('cogitaNext.go.show'), href: towerHash(href, tower, null, null)
  };
  return <NextStepBody now={{ ...now, words }} lib={lib} href={href} learner={learner} />;
}

/** The last tower this path leads to that is not won yet. */
function arenaOf(next: BaseNext, flow: string): string | null {
  const to = [...next.still.at.lines.sections.values()].filter((s) => s.line === flow && next.still.at.world.places.has(s.to)).map((s) => s.to);
  return to.reverse().find((id) => next.state.towers.get(id)?.conquered !== true) ?? null;
}
