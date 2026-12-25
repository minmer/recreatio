/**
 * 2026-12-24 (guardians order §6, §7) — THE QUESTION SCREEN of a challenge and of a talk with a person. The question has the whole
 * screen: the ordinary `CardFace`; after an answer the card shows it (the right answer, its explanation) with "Dalej" (`onNext`). No
 * countdown, no timer, no progress counter.
 * 2026-12-25 (owner: "there's information who is asking"; "this sign should be removed entirely, and instead of that there should be a
 * back button to the map"; documentation/world-map/ARENA.md): at the top left ONE back button "‹ Map" (`onBack`: the challenge ends as
 * a step back with nothing lost and the map comes back; a talk: "later"), beside it who asks and one quiet line (how many of his
 * questions wait, his strength). His life is shown over him in the arena (dots), no longer in a circle here. Escape is the run's (the
 * same as the button).
 * Presentational: the run (ChallengeRun / PersonTalk) decides everything.
 */

import { useEffect, useRef, type ReactNode } from 'react';

import type { Lang } from '../../../core/i18n';
import type { Card } from '../../cardBasics';
import { CardFace, type CardStats } from '../../CardFace';
import type { Outcome } from '../../check';
import type { CogitaLibrary } from '../../store';
import { Icon } from '../../../ui/icons';
import { guardianColour, hashOf } from '../map3d/m3Guardians';
import './challenge.css';

/** A small figure of a guardian or a person (the talk's end panel: the person with the speech bubble). */
export interface CircleFigure {
  readonly kind: 'guardian' | 'person';
  /** The tower (guardian) or the episode (person): the small colour difference comes from it. */
  readonly id: string;
  readonly name: string;
  /** A person's own colour (the story's); absent: a warm default. */
  readonly colour?: string;
  /** A person: still a lock, or the speech bubble once one can talk. */
  readonly talk?: 'lock' | 'bubble';
  /** A guardian's colour: absent or null white (his tower never conquered), 0 … 1 green … red (`model/challenge.guardianTone`). */
  readonly tone?: number | null;
}

const rgb = (c: readonly [number, number, number]): string => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])})`;

/** The guardians exactly as the map draws them (`m3Guardians.guardianColour`: white, or green … red by `tone`, a little different per
 *  tower); people who tell stories are warm (their story's colour when the host gives it). */
export function figureColours(f: Pick<CircleFigure, 'kind' | 'id' | 'colour' | 'tone'>): { readonly body: string; readonly head: string; readonly feet: string } {
  if (f.kind === 'person' && f.colour !== undefined && f.colour !== '') return { body: f.colour, head: 'hsl(32 40% 82%)', feet: f.colour };
  if (f.kind === 'guardian') { const c = guardianColour(hashOf(f.id), false, f.tone ?? null); return { body: rgb(c.body), head: rgb(c.head), feet: rgb(c.feet) }; }
  const hue = 18 + 26 * hashOf(f.id);
  return { body: `hsl(${hue.toFixed(0)} 46% 54%)`, head: `hsl(${hue.toFixed(0)} 32% 76%)`, feet: `hsl(${hue.toFixed(0)} 46% 40%)` };
}

/** The small figure: feet, body, head — the front view of `personSpheres(-1)` — and a person's sign (lock or speech bubble). */
export function FigureCircle({ figure }: { readonly figure: CircleFigure }) {
  const c = figureColours(figure);
  /* A person's body is not white: the outline only keeps a white guardian readable on a light ground. */
  const line = figure.kind === 'guardian' ? c.feet : 'none';
  return (
    <svg className="cg-ch-fig" viewBox="-32 -32 64 64" aria-hidden="true" focusable="false"
      data-ch-tone={figure.kind !== 'guardian' ? undefined : figure.tone == null ? 'white' : figure.tone.toFixed(2)}>
      <circle className="cg-ch-ringbase" r={27} />
      <g className="cg-ch-person">
        {/* Two feet, a body, a head: the four round forms of the map's people (figure.ts, standing, front view, 36 units high). */}
        <ellipse cx={-4} cy={13.4} rx={4} ry={3.6} fill={c.feet} />
        <ellipse cx={4} cy={13.4} rx={4} ry={3.6} fill={c.feet} />
        <ellipse cx={0} cy={0.8} rx={7.9} ry={9.7} fill={c.body} stroke={line} strokeOpacity={0.55} strokeWidth={0.7} />
        <circle cx={0} cy={-13.2} r={5.4} fill={c.head} stroke={line} strokeOpacity={0.55} strokeWidth={0.7} />
      </g>
      {figure.talk === 'lock' && (
        <g className="cg-ch-talk" data-ch-talk="lock" transform="translate(19 -19)">
          <circle r={7} className="cg-ch-talkbg" />
          <rect x={-3.2} y={-0.8} width={6.4} height={5} rx={1} className="cg-ch-talkfg" />
          <path d="M -2 -0.8 v -1.6 a 2 2 0 0 1 4 0 v 1.6" className="cg-ch-talkline" />
        </g>
      )}
      {figure.talk === 'bubble' && (
        <g className="cg-ch-talk" data-ch-talk="bubble" transform="translate(19 -19)">
          <circle r={7} className="cg-ch-talkbg" />
          <path d="M -4 -3 h 8 a 1.4 1.4 0 0 1 1.4 1.4 v 3.4 a 1.4 1.4 0 0 1 -1.4 1.4 h -4.4 l -2.4 2 v -2 h -1.2 a 1.4 1.4 0 0 1 -1.4 -1.4 v -3.4 a 1.4 1.4 0 0 1 1.4 -1.4 z" className="cg-ch-talkfg" />
        </g>
      )}
    </svg>
  );
}

/** What the run needs of the learner for the card's own statistics button (`Learner` fits). */
export type ScreenStats = CardStats | null;

/** Who asks (for the screen's data and the checks): his tower or the person's episode, his lives now (held / taken), his growth. */
export interface ScreenWho {
  readonly kind: 'guardian' | 'person';
  readonly id: string;
  readonly lights?: number;
  readonly taken?: number;
  readonly grown?: number;
  readonly tone?: number | null;
}

export interface QuestionScreenProps {
  readonly figure: ScreenWho;
  /** The back button: its short word ("Map") and its name for screen readers (it holds the word: "Back to the map"). */
  readonly back: { readonly word: string; readonly label: string };
  /** A tap on the back button (or Escape, the run's): the challenge ends as a step back and the map comes back; a talk: later. */
  readonly onBack: () => void;
  /** The card to ask (a variant of the asked group); null: none can be shown (`noCard` instead). */
  readonly card: Card | null;
  /** Changes with every question (a new CardFace). */
  readonly ask: string;
  readonly stats?: ScreenStats;
  readonly lib?: CogitaLibrary;
  readonly lang?: Lang;
  readonly onAnswered: (outcome: Outcome, given: unknown, ms: number) => void;
  /** After an answer: "Dalej" under the verdict, the right answer and its explanation. */
  readonly onNext?: () => void;
  readonly nextLabel?: string;
  /** One quiet line under the card after the answer (a talk: "we will come back to this one"). */
  readonly line?: string | null;
  /** Read out to screen readers when it changes (who asks, how many are missing). */
  readonly status?: string;
  /** Shown instead of the card when there is none. */
  readonly noCard?: ReactNode;
  /** Beside the back button: who asks, and one quiet line under it (how many of his questions wait, his strength). */
  readonly who?: { readonly title: string; readonly line?: string };
  /** A map moment shows: the screen stays mounted (the card keeps its answer) but is not seen. */
  readonly away?: boolean;
  /**
   * 2026-12-25 (owner: the spark starts at the answer) — the answer's reaction plays in the arena: the card stays seen with its answer
   * (the spark leaves it from there) but takes nothing (`inert`); the back button still works.
   */
  readonly hold?: boolean;
}

export function QuestionScreen(p: QuestionScreenProps) {
  /* Back from the map after an answer: "Dalej" takes the focus (it could not while it was unseen). */
  const root = useRef<HTMLElement | null>(null);
  const wasAway = useRef(p.away === true || p.hold === true);
  const cardEl = useRef<HTMLDivElement | null>(null);
  /* 2026-12-24 (MOTION-ORDER M9) — the next question rises in (.mo-next, 6 px, 180 ms); the first one stands at once (first showing). */
  const firstAsk = useRef(p.ask);
  useEffect(() => {
    const off = p.away === true || p.hold === true;
    if (wasAway.current && !off) root.current?.querySelector<HTMLButtonElement>('[data-card-next]')?.focus({ preventScroll: true });
    wasAway.current = off;
  }, [p.away, p.hold]);
  /* Held: seen, but no tap, key or focus reaches the card (React 18 knows no `inert` prop). */
  useEffect(() => { cardEl.current?.toggleAttribute('inert', p.hold === true && p.away !== true); }, [p.hold, p.away]);
  const f = p.figure;
  return (
    <section ref={root} className={`cg-ch-screen${p.away === true ? ' is-away' : ''}`} data-ch-screen={f.kind} data-ch-who={f.id} aria-hidden={p.away === true ? true : undefined}
      data-ch-hold={p.hold === true && p.away !== true ? '' : undefined}
      data-ch-lights={f.lights} data-ch-taken={f.taken} data-ch-grown={f.grown} data-ch-tone={f.kind !== 'guardian' ? undefined : f.tone == null ? 'white' : f.tone.toFixed(2)}>
      <header className="cg-ch-top">
        <button type="button" className="wk-btn wk-btn-line cg-ch-back" onClick={p.onBack} aria-label={p.back.label} title={p.back.label} data-ch-back="">
          <Icon name="prev" /><span>{p.back.word}</span>
        </button>
        {p.who !== undefined && (
          <div className="cg-ch-who" data-ch-who-line="">
            <b className="cg-ch-who-name">{p.who.title}</b>
            {p.who.line !== undefined && p.who.line !== '' && <span className="cg-ch-who-line">{p.who.line}</span>}
          </div>
        )}
      </header>
      {p.status !== undefined && <p className="cg-sr" role="status" data-ch-status="">{p.status}</p>}
      <div className="cg-ch-card" ref={cardEl}>
        {p.card === null ? (p.noCard ?? null) : (
          <div key={p.ask} className={p.ask === firstAsk.current ? 'cg-ch-ask' : 'cg-ch-ask mo-next'} data-ch-ask={p.ask}>
          <CardFace card={p.card} {...(p.lib === undefined ? {} : { lib: p.lib })} {...(p.lang === undefined ? {} : { lang: p.lang })}
            {...(p.stats == null ? {} : { stats: p.stats })} onAnswered={p.onAnswered}
            {...(p.onNext === undefined ? {} : { onNext: p.onNext })} {...(p.nextLabel === undefined ? {} : { nextLabel: p.nextLabel })}
            foot={p.line == null || p.line === '' ? undefined : <p className="cg-ch-line" data-ch-line="">{p.line}</p>} />
          </div>
        )}
      </div>
    </section>
  );
}
