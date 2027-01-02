/**
 * ORBIS — A SLIDE THAT IS TOLD: above the picture, which keeps its place and its size, below the words. Said is every sentence up to `at`; the one
 * that is being said is the large one, the earlier ones stand above it and can be scrolled back to. Sentences that are lifted stand in the picture;
 * their room is there from the beginning, so nothing moves when one comes. Only the face: who goes on, and by which clock, is `onAt`'s business.
 */

import { lazy, Suspense, useLayoutEffect, useMemo, useRef } from 'react';

import { stepState } from '../../../pages/motion/scene/scheme/standing';
import { boardOf, thingsIn } from '../../content/says';
import type { Saying } from '../../content/content';
import { SlideFace, type SlideLookup } from '../SlideFace';
import './told.css';

const SchemeStage = lazy(() => import('../../../pages/motion/scene/scheme/SchemeStage'));

/** What comes with one sentence has come after this time. */
const STEP_MS = 1500;

/** Is a lifted sentence still there? */
const stands = (s: Saying, i: number, at: number): boolean => s.above !== undefined && i <= at && (s.above === true || at < i + s.above);

export function ToldFace({ says, board, at, language, fallback, identity, lookup, onAt }: {
  readonly says: readonly Saying[]; readonly board: unknown; readonly at: number; readonly language: string; readonly fallback: string; readonly identity: string;
  readonly lookup?: SlideLookup; readonly onAt?: (at: number) => void;
}) {
  const scheme = useMemo(() => boardOf(board), [board]), things = useMemo(() => (scheme === null ? null : thingsIn(scheme)), [scheme]);
  /* the room belongs to the picture: its title is said to who cannot see it, and drawn only where a thing of the picture is the title */
  const drawn = useMemo(() => (scheme === null || scheme.items.some((x) => x.text.trim().toLowerCase() === scheme.name.trim().toLowerCase()) ? scheme : { ...scheme, name: '' }), [scheme]);
  const state = useMemo(() => (things === null ? undefined : stepState(things, says, at, STEP_MS)), [things, says, at]);
  const words = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => { const e = words.current; if (e !== null) e.scrollTop = e.scrollHeight; }, [at]);
  const said = (s: Saying, i: number) => <SlideFace slide={{ n: i, name: '', text: s.text }} language={language} fallback={fallback} identity={`${identity}:${i}`} {...(lookup === undefined ? {} : { lookup })} />;
  const lifted = says.flatMap((s, i) => (s.above === undefined ? [] : [{ s, i }]));
  return (
    <div className="orl-told" data-orl-told={at}>
      <div className={`orl-told-picture${scheme === null ? ' is-words' : ''}`}>
        {drawn !== null && <div className="orl-told-board"><Suspense fallback={null}><SchemeStage scheme={drawn} label={scheme?.name ?? ''} {...(state === undefined ? {} : { state })} /></Suspense></div>}
        {lifted.length > 0 && <div className="orl-told-above" aria-hidden="true">{lifted.map(({ s, i }) => <div key={i} className={`orl-told-law${stands(s, i, at) ? '' : ' is-waiting'}`}>{said(s, i)}</div>)}</div>}
      </div>
      <ol ref={words} className="orl-told-words" tabIndex={0}>
        {says.slice(0, at + 1).map((s, i) => <li key={i} className={i === at ? 'is-now' : ''} {...(i === at ? { 'aria-current': 'step' as const } : {})} {...(onAt === undefined ? {} : { onClick: () => onAt(i) })}>{said(s, i)}</li>)}
      </ol>
    </div>
  );
}
