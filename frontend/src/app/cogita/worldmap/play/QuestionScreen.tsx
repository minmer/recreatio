/**
 * 2026-12-24 (guardians order §6, §7) — THE QUESTION SCREEN of a challenge and of a talk with a person. The question has the whole
 * screen: the ordinary `CardFace`; after an answer the card shows it (the right answer, its explanation) with "Dalej" (`onNext`). No
 * countdown, no timer, no progress counter.
 * 2026-12-25 (owner: "there's information who is asking"; "this sign should be removed entirely, and instead of that there should be a
 * back button to the map"; documentation/world-map/ARENA.md): at the top left ONE back button "‹ Map" (`onBack`: the challenge ends as
 * a step back with nothing lost and the map comes back; a talk: "later"), beside it who asks and one quiet line (how many of his
 * questions wait, his strength). His life is shown over him in the arena (dots), no longer in a circle here. Escape is the run's (the
 * same as the button).
 * 2026-12-25 (owner: "think about short, quick animation, how the card, the question is appearing and disappearing"; "also think
 * about the growing of the card. A short animation when the right answer is revealed") — MOTION-ORDER M9 in ui/moves.css: after
 * "Dalej" the old card leaves where it stood (a still copy, `.mo-gone`, 140 ms; taken in the tap, before the run changes anything)
 * while the new one comes in (`.mo-next`, 180 ms) and takes the focus (CardFace); when the answer is revealed the card grows
 * (`.mo-grow`, 180 ms: what was added is uncovered downwards, measured before it is painted). Reduced: fades only; off: nothing.
 * Presentational: the run (ChallengeRun / PersonTalk) decides everything.
 */

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';

import type { Lang } from '../../../core/i18n';
import type { Card } from '../../cardBasics';
import { calcTakesFocus } from '../../calc/calcHub';
import { CardFace, type Arranged, type CardStats } from '../../CardFace';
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
  /** 2026-12-26 — the order of the card's parts, kept while the question waits at its guardian (CardFace `Arranged`). */
  readonly arranged?: Arranged;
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

/** What `data-motion` on <html> says now (ui/motion.ts sets it; the CSS of ui/moves.css follows the same attribute). */
const motionNow = (): 'full' | 'reduced' | 'off' => {
  const v = typeof document === 'undefined' ? undefined : document.documentElement.dataset.motion;
  return v === 'reduced' || v === 'off' ? v : 'full';
};

/** The attributes a still copy must not carry: names and ids (a radio of the copy would join the card's group), what screen readers
 *  and the keyboard read, and the hooks that find the card (`data-card`, "Dalej", …). Classes and the rest stay: it looks the same. */
const GONE_DROP = /^(?:id|name|for|role|tabindex|autofocus|aria-.*|data-(?:card|card-next|card-skip|card-stats|ch-ask|h-pick|hint-next|known-burst))$/;

/** A still copy of the card as it stands (what the DOM does not copy: typed values, ticks, the pixels of a picture). */
function stillCopy(el: HTMLElement): HTMLElement {
  const g = el.cloneNode(true) as HTMLElement;
  const from = el.querySelectorAll('input, textarea, select'), to = g.querySelectorAll('input, textarea, select');
  from.forEach((x, i) => {
    const y = to[i];
    if (x instanceof HTMLInputElement && y instanceof HTMLInputElement) { y.value = x.value; y.checked = x.checked; }
    else if ((x instanceof HTMLTextAreaElement && y instanceof HTMLTextAreaElement) || (x instanceof HTMLSelectElement && y instanceof HTMLSelectElement)) y.value = x.value;
  });
  const cf = el.querySelectorAll('canvas'), ct = g.querySelectorAll('canvas');
  cf.forEach((x, i) => { try { ct[i]?.getContext('2d')?.drawImage(x, 0, 0); } catch { /* a picture that cannot be read stays empty */ } });
  for (const n of [g, ...g.querySelectorAll('*')]) for (const a of [...n.attributes]) if (GONE_DROP.test(a.name)) n.removeAttribute(a.name);
  g.classList.remove('mo-next');
  return g;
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

  /*
    2026-12-25 (owner: "how the card, the question is appearing and disappearing") — M9 the old card leaves. "Dalej" takes a still copy
    of the card where it stands (before the run changes anything: the spark leaves from the same place); when the next question comes
    in the same moment, the copy stands over it in its old place, inert and unseen by screen readers, fades out rising 6 px (`.mo-gone`)
    and is gone; the new one comes in under it (`.mo-next`) and can be answered at once. Off: no copy (the new card stands at once).
  */
  const askEl = useRef<HTMLDivElement | null>(null);
  const frameEl = useRef<HTMLDivElement | null>(null);
  const leavingCopy = useRef<{ readonly el: HTMLElement; readonly r: DOMRect; readonly at: number; readonly top: number } | null>(null);
  const gone = useRef<{ readonly el: HTMLElement; readonly tm: number } | null>(null);
  const dropGone = (): void => { const g = gone.current; if (g === null) return; gone.current = null; window.clearTimeout(g.tm); g.el.remove(); };
  const onNextNow = useRef(p.onNext);
  onNextNow.current = p.onNext;
  const onNext = p.onNext === undefined ? undefined : (): void => {
    const el = askEl.current;
    leavingCopy.current = null;
    if (el !== null && motionNow() !== 'off') {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) leavingCopy.current = { el: stillCopy(el), r, at: performance.now(), top: root.current?.offsetTop ?? 0 };
    }
    onNextNow.current?.();
  };
  /* 2026-12-25 — the keyboard stays on the card: was the focus on it last (it goes with the old card), the next question takes it —
     its first answer or field, never scrolling. Away (the map's moment) it waits for the card. */
  const focusOnCard = useRef(false);
  useEffect(() => {
    const on = (ev: FocusEvent): void => { focusOnCard.current = cardEl.current?.contains(ev.target as Node) === true; };
    /* A tap beside it (on the map) takes the focus to nothing: then the next question does not take it either. The old card's own
       button removed sends the same blur, before it goes: told apart after the change (still there = a real blur). */
    const off = (ev: FocusEvent): void => {
      const t = ev.target as Node | null;
      if (ev.relatedTarget === null && t !== null) queueMicrotask(() => { if (t.isConnected) focusOnCard.current = false; });
    };
    document.addEventListener('focusin', on);
    document.addEventListener('focusout', off);
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off); };
  }, []);
  const focusLost = useRef(false);
  const takeFocus = (): void => {
    const a = askEl.current, f = document.activeElement;
    focusLost.current = false;
    /* 2026-12-27 — the calculator stands open for the new question: its strip has the focus */
    if (a === null || calcTakesFocus() || (f !== null && f !== document.body && f.isConnected)) return;
    /* the answer first (a field, else the first option), else whatever the card offers */
    (a.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), select:not([disabled])') ?? a.querySelector<HTMLElement>('.cg-option:not([disabled])')
      ?? a.querySelector<HTMLElement>('button:not([disabled]), [tabindex="0"]'))?.focus({ preventScroll: true });
  };
  useEffect(() => { if (focusLost.current && p.away !== true && p.hold !== true) takeFocus(); }, [p.away, p.hold]); // eslint-disable-line react-hooks/exhaustive-deps -- when it shows again
  /* A screen centred in its place (the arena's card beside the amphitheatre, 1280 px) moves when the card's size changes: it settles
     from where it stood (`.mo-settle`, M9, the same 180 ms), so neither "‹ Map" nor the card jumps. Only by translate; reduced and
     off: it stands where it is at once. `from`: its place in the scroller (offsetTop: scrolling does not move it). */
  const settle = (from: number): void => {
    const r = root.current;
    if (r === null || motionNow() !== 'full') return;
    const shift = from - r.offsetTop;
    if (Math.abs(shift) < 1) return;
    r.style.setProperty('--mo-shift', `${shift}px`);
    r.classList.remove('mo-settle');
    void r.offsetWidth;
    r.classList.add('mo-settle');
  };
  useEffect(() => {
    const r = root.current;
    if (r === null) return undefined;
    const ended = (ev: AnimationEvent): void => { if (ev.target === r && ev.animationName === 'mo-settle') r.classList.remove('mo-settle'); };
    r.addEventListener('animationend', ended);
    return () => r.removeEventListener('animationend', ended);
  }, []);
  const shownAsk = useRef(p.ask);
  useLayoutEffect(() => {
    if (shownAsk.current === p.ask) return;
    shownAsk.current = p.ask;
    if (focusOnCard.current) { focusLost.current = true; if (p.away !== true && p.hold !== true) takeFocus(); }
    const c = leavingCopy.current, host = root.current?.parentElement;
    leavingCopy.current = null;
    /* only the copy of this very tap (a question that comes later — after a moment away — simply comes in) */
    if (c === null || host == null || performance.now() - c.at > 250 || p.away === true || p.hold === true) return;
    settle(c.top);
    dropGone();
    const wrap = document.createElement('div');
    wrap.className = 'cg-ch-card cg-ch-gone mo-gone';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.setAttribute('inert', '');
    wrap.dataset.chGone = '';
    wrap.appendChild(c.el);
    wrap.style.left = `${c.r.left}px`;
    wrap.style.top = `${c.r.top}px`;
    wrap.style.width = `${c.r.width}px`;
    host.appendChild(wrap);
    /* fixed to the window — unless an ancestor holds it: then by what it is off */
    const r2 = wrap.getBoundingClientRect();
    if (Math.abs(r2.left - c.r.left) > 0.5 || Math.abs(r2.top - c.r.top) > 0.5) { wrap.style.left = `${2 * c.r.left - r2.left}px`; wrap.style.top = `${2 * c.r.top - r2.top}px`; }
    const g = { el: wrap, tm: window.setTimeout(() => { if (gone.current === g) dropGone(); }, 1000) };
    gone.current = g;
    wrap.addEventListener('animationend', (ev) => { if (ev.target === wrap && gone.current === g) dropGone(); });
  }, [p.ask]); // eslint-disable-line react-hooks/exhaustive-deps -- one swap per question
  useEffect(() => () => dropGone(), []); // eslint-disable-line react-hooks/exhaustive-deps -- gone with the screen

  /*
    2026-12-25 (owner: "also think about the growing of the card. A short animation when the right answer is revealed") — M9 the card
    grows: once the answer shows (the verdict, the right answer, the explanation under the options), every growth of the card is
    uncovered downwards (`.mo-grow`, --mo-cut = the px added), measured after the layout and before the picture (ResizeObserver), so
    the larger card is never painted at once. Reduced: the added part fades in (`.mo-fade`); off: nothing.
  */
  useLayoutEffect(() => {
    const el = frameEl.current;
    if (el === null || typeof ResizeObserver !== 'function') return undefined;
    let h = el.getBoundingClientRect().height, top = root.current?.offsetTop ?? 0;
    const restart = (x: HTMLElement, cls: string): void => { x.classList.remove(cls); void x.offsetWidth; x.classList.add(cls); };
    const ro = new ResizeObserver(() => {
      const now = el.getBoundingClientRect().height, was = top;
      const grew = now - h;
      h = now;
      top = root.current?.offsetTop ?? 0;
      if (grew < 2 || el.querySelector('.cg-face-after > *') === null) return;
      const m = motionNow();
      if (m === 'off') return;
      if (m === 'reduced') { const part = el.querySelector<HTMLElement>('.cg-face-after'); if (part !== null) restart(part, 'mo-fade'); return; }
      el.style.setProperty('--mo-cut', `${Math.ceil(grew)}px`);
      restart(el, 'mo-grow');
      /* centred: it moved up by half of what was added — it settles from where it stood (the added part is still uncovered downwards) */
      settle(was);
    });
    ro.observe(el);
    const ended = (ev: AnimationEvent): void => {
      const x = ev.target as HTMLElement;
      if (x === el) el.classList.remove('mo-grow');
      else if (x.classList.contains('cg-face-after')) x.classList.remove('mo-fade');
    };
    el.addEventListener('animationend', ended);
    return () => { ro.disconnect(); el.removeEventListener('animationend', ended); };
  }, [p.ask, p.card === null]); // eslint-disable-line react-hooks/exhaustive-deps -- one frame per question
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
          <div key={p.ask} ref={askEl} className={p.ask === firstAsk.current ? 'cg-ch-ask' : 'cg-ch-ask mo-next'} data-ch-ask={p.ask}>
            {/* the card's surface (in the arena screen its frame): it grows when the answer is revealed */}
            <div className="cg-ch-frame" ref={frameEl}>
              <CardFace card={p.card} {...(p.arranged === undefined ? {} : { arranged: p.arranged })} {...(p.lib === undefined ? {} : { lib: p.lib })} {...(p.lang === undefined ? {} : { lang: p.lang })}
                {...(p.stats == null ? {} : { stats: p.stats })} onAnswered={p.onAnswered}
                {...(onNext === undefined ? {} : { onNext })} {...(p.nextLabel === undefined ? {} : { nextLabel: p.nextLabel })}
                foot={p.line == null || p.line === '' ? undefined : <p className="cg-ch-line" data-ch-line="">{p.line}</p>} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
