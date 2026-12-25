/**
 * 2026-12-24 (guardians order §6, §7) — THE QUESTION SCREEN of a challenge and of a talk with a person. The question has the whole
 * screen: the ordinary `CardFace`, and at the top left ONLY the circle — the guardian (or the person) as a small figure of the four
 * round forms of the map's people (`map3d/gl/models/figure.ts` `personSpheres`, seen from the front), with a ring of his lights round
 * him: one soft light for each question still missing (warmer: won back by a wrong answer); from 13 on one short arc of light that
 * gets shorter. No countdown, no timer, no progress counter. After an answer that was not right the card shows the right answer and
 * its explanation, with "Weiter" (`onNext`). Keyboard: the circle is a button, the card is CardFace's own; Escape is the run's.
 * 2026-12-25 (owner: "there's information who is asking"; "from the down they are coming up something like his strengths";
 * documentation/world-map/ARENA.md): beside the circle one line who asks and how many of his questions wait (`who`); in the circle the
 * ring holds his life (the cool lights), his strength (the warm ones) stands as a small column at his right side, filling from below;
 * his colour is the map's: white while his tower was never conquered, green … red once it was (`tone`). Every answer, right or
 * wrong, shows on the card and stays until "Dalej" (`onNext`).
 * Presentational: the run (ChallengeRun / PersonTalk) decides everything.
 */

import { useEffect, useRef, type ReactNode } from 'react';

import type { Lang } from '../../../core/i18n';
import type { Card } from '../../cardBasics';
import { CardFace, type CardStats } from '../../CardFace';
import type { Outcome } from '../../check';
import type { CogitaLibrary } from '../../store';
import { guardianColour, hashOf } from '../map3d/m3Guardians';
import './challenge.css';

/** Who sits in the circle. */
export interface CircleFigure {
  readonly kind: 'guardian' | 'person';
  /** The tower (guardian) or the episode (person): the small colour difference comes from it. */
  readonly id: string;
  readonly name: string;
  /** The lights still missing (the life); `warm`: won back by a wrong answer. */
  readonly lights: readonly { readonly warm: boolean }[];
  /** The life at the start of the run (≥ lights.length): the arc of a long life shortens against it. */
  readonly of?: number;
  /** 0 … GROW_MAX: a wrong answer made him grow a little. */
  readonly grown?: number;
  /** A person's own colour (the story's); absent: a warm default. */
  readonly colour?: string;
  /** A person: still a lock, or the speech bubble once one can talk. */
  readonly talk?: 'lock' | 'bubble';
  /** A guardian's colour: absent or null white (his tower never conquered), 0 … 1 green … red (`model/challenge.guardianTone`). */
  readonly tone?: number | null;
}

/** Up to this many lights stand as single lights in the ring; more: one arc of light. */
export const RING_DOTS = 12;

const rgb = (c: readonly [number, number, number]): string => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])})`;

/** The guardians exactly as the map draws them (`m3Guardians.guardianColour`: white, or green … red by `tone`, a little different per
 *  tower); people who tell stories are warm (their story's colour when the host gives it). */
export function figureColours(f: Pick<CircleFigure, 'kind' | 'id' | 'colour' | 'tone'>): { readonly body: string; readonly head: string; readonly feet: string } {
  if (f.kind === 'person' && f.colour !== undefined && f.colour !== '') return { body: f.colour, head: 'hsl(32 40% 82%)', feet: f.colour };
  if (f.kind === 'guardian') { const c = guardianColour(hashOf(f.id), false, f.tone ?? null); return { body: rgb(c.body), head: rgb(c.head), feet: rgb(c.feet) }; }
  const hue = 18 + 26 * hashOf(f.id);
  return { body: `hsl(${hue.toFixed(0)} 46% 54%)`, head: `hsl(${hue.toFixed(0)} 32% 76%)`, feet: `hsl(${hue.toFixed(0)} 46% 40%)` };
}

/** Where the single lights stand on the ring (from the top, clockwise; an even spread). */
export function ringDots(n: number, r: number): readonly { readonly x: number; readonly y: number }[] {
  const out: { x: number; y: number }[] = [];
  /* A few lights hang together above the head (as on the map); many go round the whole ring. */
  const span = n <= 7 ? Math.min(2 * Math.PI, (n - 1) * 0.42 + 0.0001) : 2 * Math.PI * (1 - 1 / n);
  for (let i = 0; i < n; i += 1) {
    const a = n === 1 ? 0 : -span / 2 + (span * i) / (n - 1);
    out.push({ x: +(r * Math.sin(a)).toFixed(2), y: +(-r * Math.cos(a)).toFixed(2) });
  }
  return out;
}

/** The arc of a long life: from the top, clockwise, `share` of the ring. */
function arcPath(r: number, share: number): string {
  const s = Math.max(0.02, Math.min(0.999, share));
  const a = 2 * Math.PI * s;
  const x = r * Math.sin(a), y = -r * Math.cos(a);
  return `M 0 ${-r} A ${r} ${r} 0 ${a > Math.PI ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
}

/** Up to this many strength lights stand one over the other beside him; more: one warm bar with its number. */
export const STRENGTH_DOTS = 4;

/** How many growth steps the circle shows (challenge.css: data-grown 1 … 4). */
export const CIRCLE_GROW = 4;

/** The circle's picture: the figure (feet, body, head — the front view of `personSpheres(-1)`), the ring and its lights. */
export function FigureCircle({ figure }: { readonly figure: CircleFigure }) {
  const c = figureColours(figure);
  const n = figure.lights.length;
  const warm = figure.lights.filter((l) => l.warm).length;
  /* The circle's own limit: the four steps challenge.css can show inside the ring (the world's GROW_CAP grew to 5 with MOTION-ORDER W5;
     a fifth step here would fall back to no growth at all and the figure would cover the lights on the ring). */
  const grown = Math.max(0, Math.min(CIRCLE_GROW, Math.round(figure.grown ?? 0)));
  const R = 27;
  /* His life on the ring (the cool lights), his strength beside him (the warm ones, from below). */
  const cool = Math.max(0, n - warm);
  const dots = cool <= RING_DOTS ? ringDots(cool, R) : [];
  const dotR = cool <= 7 ? 3.5 : 2.5;
  const strength = warm <= STRENGTH_DOTS ? Array.from({ length: warm }, (_, i) => 14.5 - i * 6.2) : [];
  /* A person's body is not white: the outline only keeps a white guardian readable on a light ground. */
  const line = figure.kind === 'guardian' ? c.feet : 'none';
  return (
    <svg className="cg-ch-fig" viewBox="-32 -32 64 64" aria-hidden="true" focusable="false" data-ch-lights={n} data-ch-warm={warm} data-ch-grown={grown}
      data-ch-tone={figure.kind !== 'guardian' ? undefined : figure.tone == null ? 'white' : figure.tone.toFixed(2)}>
      <circle className="cg-ch-ringbase" r={R} />
      <g className="cg-ch-person" data-grown={grown}>
        {/* Two feet, a body, a head: the four round forms of the map's people (figure.ts, standing, front view, 36 units high). */}
        <ellipse cx={-4} cy={13.4} rx={4} ry={3.6} fill={c.feet} />
        <ellipse cx={4} cy={13.4} rx={4} ry={3.6} fill={c.feet} />
        <ellipse cx={0} cy={0.8} rx={7.9} ry={9.7} fill={c.body} stroke={line} strokeOpacity={0.55} strokeWidth={0.7} />
        <circle cx={0} cy={-13.2} r={5.4} fill={c.head} stroke={line} strokeOpacity={0.55} strokeWidth={0.7} />
      </g>
      {cool > RING_DOTS ? (
        <g className="cg-ch-lights" data-ch-arc="">
          <path className="cg-ch-arc-glow" d={arcPath(R, cool / Math.max(cool, (figure.of ?? n) - warm))} />
          <path className="cg-ch-arc" d={arcPath(R, cool / Math.max(cool, (figure.of ?? n) - warm))} />
          <text className="cg-ch-count" x={0} y={R - 3}>{cool}</text>
        </g>
      ) : (
        <g className="cg-ch-lights">
          {dots.map((d, i) => (
            <g key={i} className="cg-ch-light" data-ch-light="cool">
              <circle className="cg-ch-glow" cx={d.x} cy={d.y} r={dotR * 1.9} />
              <circle className="cg-ch-dot" cx={d.x} cy={d.y} r={dotR} />
            </g>
          ))}
        </g>
      )}
      {warm > 0 && (warm <= STRENGTH_DOTS ? (
        <g className="cg-ch-strength" data-ch-strength={warm}>
          {strength.map((y, i) => (
            <g key={i} className="cg-ch-light is-warm" data-ch-light="warm">
              <circle className="cg-ch-glow" cx={15} cy={y} r={2.6 * 1.7} />
              <circle className="cg-ch-dot" cx={15} cy={y} r={2.6} />
            </g>
          ))}
        </g>
      ) : (
        <g className="cg-ch-strength" data-ch-strength={warm}>
          <path className="cg-ch-arc-glow is-warm" d="M 15 16 V -6" />
          <path className="cg-ch-arc is-warm" d="M 15 16 V -6" />
          <text className="cg-ch-count" x={15} y={-11}>{warm}</text>
        </g>
      ))}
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

export interface QuestionScreenProps {
  readonly figure: CircleFigure;
  /** The circle's name for screen readers (who, how many questions, what a tap does). */
  readonly circleLabel: string;
  /** A tap on the circle: the challenge shows the map with all guardians; a talk offers to stop. */
  readonly onCircle: () => void;
  /** The card to ask (a variant of the asked group); null: none can be shown (`noCard` instead). */
  readonly card: Card | null;
  /** Changes with every question (a new CardFace). */
  readonly ask: string;
  readonly stats?: ScreenStats;
  readonly lib?: CogitaLibrary;
  readonly lang?: Lang;
  readonly onAnswered: (outcome: Outcome, given: unknown, ms: number) => void;
  /** After an answer that was not right: "Weiter" under the right answer and its explanation. */
  readonly onNext?: () => void;
  readonly nextLabel?: string;
  /** One quiet line under the card after the answer (a talk: "we will come back to this one"). */
  readonly line?: string | null;
  /** Read out to screen readers when it changes (who asks, how many are missing). */
  readonly status?: string;
  /** Shown instead of the card when there is none. */
  readonly noCard?: ReactNode;
  /** Beside the circle: who asks, and one quiet line under it (how many of his questions wait, his strength). */
  readonly who?: { readonly title: string; readonly line?: string };
  /** A map moment shows: the screen stays mounted (the card keeps its answer) but is not seen. */
  readonly away?: boolean;
}

export function QuestionScreen(p: QuestionScreenProps) {
  /* Back from the map after an answer that was not right: "Weiter" takes the focus (it could not while it was unseen). */
  const root = useRef<HTMLElement | null>(null);
  const wasAway = useRef(p.away === true);
  /* 2026-12-24 (MOTION-ORDER M9) — the next question rises in (.mo-next, 6 px, 180 ms); the first one stands at once (first showing). */
  const firstAsk = useRef(p.ask);
  useEffect(() => {
    if (wasAway.current && p.away !== true) root.current?.querySelector<HTMLButtonElement>('[data-card-next]')?.focus({ preventScroll: true });
    wasAway.current = p.away === true;
  }, [p.away]);
  return (
    <section ref={root} className={`cg-ch-screen${p.away === true ? ' is-away' : ''}`} data-ch-screen={p.figure.kind} data-ch-who={p.figure.id} aria-hidden={p.away === true ? true : undefined}>
      <header className="cg-ch-top">
        <button type="button" className="cg-ch-circle" onClick={p.onCircle} aria-label={p.circleLabel} title={p.circleLabel} data-ch-circle={p.figure.id}>
          <FigureCircle figure={p.figure} />
        </button>
        {p.who !== undefined && (
          <div className="cg-ch-who" data-ch-who-line="">
            <b className="cg-ch-who-name">{p.who.title}</b>
            {p.who.line !== undefined && p.who.line !== '' && <span className="cg-ch-who-line">{p.who.line}</span>}
          </div>
        )}
      </header>
      {p.status !== undefined && <p className="cg-sr" role="status" data-ch-status="">{p.status}</p>}
      <div className="cg-ch-card">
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
