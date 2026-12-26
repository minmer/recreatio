/**
 * 2026-12-22 — ONE TEXT, DRAWN: its verses, its words one can touch, the pieces of the groups over them (colour + line + letter, never
 * by colour alone), link numbers, notes, the handles of a range or a mark, the rule layers, a solution laid over it (`ghost`). Shared
 * by the text lab of slides and explanations (`TextLab.tsx`) and the text on a workbench (`TextView.tsx`): the drawing is one.
 *
 * Pieces may lie over each other (order §6.5): every piece gets a LANE (the first free one where it begins), and a run of words
 * with the same pieces is wrapped in one span per piece; a piece's line lies lower by its lane, so two groups on one word show two
 * lines in their own colours and styles, and both letters.
 */

import { useMemo, type ReactNode } from 'react';

import { Icon } from '../../../ui/icons';
import type { TextLine, TextSource } from './textModel';
import type { TextRun, TextSeg } from './textRun';
import { between, shortLoc } from './textWords';

/** How a piece looks: its colour (a `tx-*` class), letter, line and name. */
export interface PieceLook { readonly tone: string; readonly letter: string; readonly line: TextLine; readonly label: string }
export interface WordRange { readonly t: string; readonly a: number; readonly b: number }
/**
 * 2026-12-25 — A SIGN BETWEEN TWO WORDS of the chosen piece (owner: "two words next to each other: an easy way to join them, or the
 * other way, to split them"): scissors where the piece may be cut in two (`split`, before word `before`), a join sign where a piece of
 * the same group stands right beside it (`join`, `other` is that piece). Drawn above the gap, its finger target as large as a handle's.
 */
export interface TextCut { readonly kind: 'split' | 'join'; readonly t: string; readonly before: number; readonly seg: string; readonly other?: string }

/** The lanes of the pieces of one text: the first lane free where a piece begins (longer pieces first). */
export function lanesOf(segs: readonly TextSeg[]): Map<string, number> {
  const out = new Map<string, number>();
  const ends: number[] = [];
  for (const g of [...segs].sort((x, y) => x.a - y.a || y.b - x.b || x.id.localeCompare(y.id))) {
    let lane = ends.findIndex((e) => e < g.a);
    if (lane < 0) { lane = ends.length; ends.push(g.b); } else ends[lane] = g.b;
    out.set(g.id, lane);
  }
  return out;
}

export interface TextSectionProps {
  readonly run: TextRun;
  readonly text: TextSource;
  /** null: a piece without a group (the end of a link, a note). */
  readonly look: (g: TextSeg) => PieceLook | null;
  /** The words being taken (a range), drawn in `rangeTone`, with two handles when `rangeHandles`. */
  readonly range: WordRange | null;
  readonly rangeTone?: string;
  readonly rangeHandles: boolean;
  /** Pieces that show their two handles. */
  readonly handles?: ReadonlySet<string>;
  /** A handle lifted by a tap: the next word tapped moves it. */
  readonly armed?: { readonly seg: string | null; readonly end: 'a' | 'b' } | null;
  /** The marks of the rule layers per word (`t:w` → the ways to show them). */
  readonly layerMarks: ReadonlyMap<string, ReadonlySet<string>>;
  /** The solution's look of a word where it differs from the learner's own. */
  readonly ghost?: (t: string, w: number, own: readonly TextSeg[]) => PieceLook | null;
  readonly cursor: { readonly t: string; readonly w: number } | null;
  readonly picked: ReadonlySet<string>;
  readonly flash: ReadonlySet<string>;
  /** Words found (`w`), and the group shown alone (the rest pale). */
  readonly found?: ReadonlySet<number>;
  readonly only?: string | null;
  readonly locked: boolean;
  /** Only these verses (by index), e.g. the one verse of the close zoom. */
  readonly verses?: readonly [number, number];
  readonly head?: boolean;
  /** The title of a link number (its kind). */
  readonly linkTitle: (kind: string) => string;
  readonly noteLabel: string;
  /** Verse numbers are buttons (a tap takes the verse). */
  readonly verseButtons?: boolean;
  /** 2026-12-24 (SCREEN §8) — the links that keep their NUMBER (default: all); the others are drawn as lines by the view. */
  readonly numbered?: (link: string) => boolean;
  /** 2026-12-26 — the classes of a link's number at the piece `seg` (its colour, and whether this end carries or rests). */
  readonly numLook?: (link: string, seg: string) => string;
  /** 2026-12-24 (SCREEN §8) — chosen links (their number drawn stronger), pale links and the groups whose marks are pale (done work). */
  readonly pickedLinks?: ReadonlySet<string>;
  readonly paleLinks?: ReadonlySet<string>;
  readonly paleGroups?: ReadonlySet<string>;
  /** 2026-12-24 (SCREEN §3) — what stands first in the text, after its heading (the room kept free beside a corner of the bench). */
  readonly lead?: ReactNode;
  /** 2026-12-25 — the signs between words of the chosen piece (cut here, join with the one beside), and what they are called. */
  readonly cuts?: readonly TextCut[];
  readonly cutLabel?: { readonly split: string; readonly join: string };
}

type Token = { readonly kind: 'w'; readonly i: number } | { readonly kind: 'g'; readonly i: number };

export function TextSection(p: TextSectionProps) {
  const { run, text } = p;
  const state = run.state();
  const segs = useMemo(() => state.segs.filter((g) => g.t === text.id), [state, text.id]);
  const lanes = useMemo(() => lanesOf(segs), [segs]);
  const from = p.verses?.[0] ?? 0;
  const to = p.verses?.[1] ?? text.verses.length - 1;
  const out: ReactNode[] = [];
  for (let vi = Math.max(0, from); vi <= Math.min(text.verses.length - 1, to); vi += 1) out.push(<Verse key={`${text.verses[vi]!.loc}-${vi}`} {...p} segs={segs} lanes={lanes} vi={vi} />);
  return (
    <section className="tx-text" data-tx={text.id} aria-label={text.label}>
      {p.head !== false && <h4 className="tx-head">{text.label}</h4>}
      {p.lead}
      {out}
    </section>
  );
}

function Verse(p: TextSectionProps & { readonly segs: readonly TextSeg[]; readonly lanes: ReadonlyMap<string, number>; readonly vi: number }) {
  const { run, text, vi, segs, lanes } = p;
  const v = text.verses[vi]!;
  const count = v.spans.length;
  const state = run.state();
  /* the pieces over each word, by lane */
  const at: TextSeg[][] = [];
  for (let i = 0; i < count; i += 1) {
    const w = v.start + i;
    at.push(segs.filter((g) => g.a <= w && w <= g.b).sort((x, y) => (lanes.get(x.id) ?? 0) - (lanes.get(y.id) ?? 0)));
  }
  const gapText = (k: number) => between(v.text.slice(k < 0 ? 0 : v.spans[k]![1], k + 1 < count ? v.spans[k + 1]![0] : v.text.length));
  /* the tokens: gap −1, word 0, gap 0, word 1 … and the pieces over each */
  const tokens: { readonly tok: Token; readonly over: readonly TextSeg[] }[] = [{ tok: { kind: 'g', i: -1 }, over: [] }];
  for (let i = 0; i < count; i += 1) {
    tokens.push({ tok: { kind: 'w', i }, over: at[i]! });
    tokens.push({ tok: { kind: 'g', i }, over: i + 1 < count ? at[i]!.filter((g) => at[i + 1]!.includes(g)) : [] });
  }
  /* runs of tokens with the same pieces */
  const runs: { over: readonly TextSeg[]; toks: Token[] }[] = [];
  const key = (o: readonly TextSeg[]) => o.map((g) => g.id).join('|');
  for (const x of tokens) {
    const last = runs[runs.length - 1];
    if (last !== undefined && key(last.over) === key(x.over)) last.toks.push(x.tok);
    else runs.push({ over: x.over, toks: [x.tok] });
  }

  const word = (i: number, own: readonly TextSeg[]): ReactNode => {
    const w = v.start + i;
    const [a, b] = v.spans[i]!;
    const inRange = p.range !== null && p.range.t === text.id && p.range.a <= w && w <= p.range.b;
    const theirs = p.ghost?.(text.id, w, own) ?? null;
    const marks = p.layerMarks.get(`${text.id}:${w}`);
    const cls = ['tx-w', ...[...(marks ?? [])].map((m) => `is-${m}`),
      ...(inRange ? ['is-range', ...(p.rangeTone === undefined || p.rangeTone === '' ? [] : [p.rangeTone])] : []),
      ...(p.cursor?.t === text.id && p.cursor.w === w ? ['is-cursor'] : []),
      ...(p.found?.has(w) === true ? ['is-found'] : []),
      ...(theirs === null ? [] : ['is-ghost', theirs.tone])].join(' ');
    /* the handles: of the range, and of every piece that shows them */
    const grips: ReactNode[] = [];
    const grip = (end: 'a' | 'b', seg: string | null) => {
      const armed = p.armed != null && p.armed.end === end && p.armed.seg === seg;
      grips.push(<span key={`${seg ?? 'r'}-${end}`} className={`tx-h is-${end}${armed ? ' is-armed' : ''}`} data-h={end} data-hseg={seg ?? undefined} aria-hidden="true" />);
    };
    if (inRange && p.rangeHandles && !p.locked && p.range!.a === w) grip('a', null);
    if (!p.locked && p.handles !== undefined) for (const g of own) if (p.handles.has(g.id) && g.a === w) grip('a', g.id);
    const after: ReactNode[] = [];
    if (inRange && p.rangeHandles && !p.locked && p.range!.b === w) after.push(<span key="rb" className={`tx-h is-b${p.armed != null && p.armed.end === 'b' && p.armed.seg === null ? ' is-armed' : ''}`} data-h="b" aria-hidden="true" />);
    if (!p.locked && p.handles !== undefined) for (const g of own) if (p.handles.has(g.id) && g.b === w) after.push(<span key={`${g.id}-b`} className={`tx-h is-b${p.armed != null && p.armed.end === 'b' && p.armed.seg === g.id ? ' is-armed' : ''}`} data-h="b" data-hseg={g.id} aria-hidden="true" />);
    /* the signs in the gap after this word: cut the chosen piece here, or join it with the one beside */
    if (!p.locked) for (const c of p.cuts ?? []) if (c.t === text.id && c.before === w + 1) {
      const label = c.kind === 'split' ? p.cutLabel?.split : p.cutLabel?.join;
      after.push(
        <span key={`cut-${c.kind}-${c.before}`} className={`tx-cut is-${c.kind}`} role="button" aria-label={label} title={label}
          data-cut={c.kind} data-cut-before={c.before} data-cut-seg={c.seg} data-cut-other={c.other}>
          <Icon name={c.kind === 'split' ? 'cut' : 'join'} />
        </span>
      );
    }
    return (
      <span key={`w${w}`} className={cls} data-w={w}>
        {grips}
        {v.text.slice(a, b)}
        {after}
      </span>
    );
  };

  /* a gap inside the range being taken is part of it (one band, not words apart) */
  const gap = (i: number): ReactNode => {
    const w = v.start + i;
    const inRange = p.range !== null && p.range.t === text.id && p.range.a <= w && w + 1 <= p.range.b && i >= 0 && i + 1 < count;
    return inRange ? <span key={`g${w}`} className={`tx-gap is-range${p.rangeTone === undefined || p.rangeTone === '' ? '' : ` ${p.rangeTone}`}`}>{gapText(i)}</span> : gapText(i);
  };

  const nodes: ReactNode[] = [];
  runs.forEach((r, ri) => {
    const inner: ReactNode[] = r.toks.map((tok) => (tok.kind === 'g' ? gap(tok.i) : word(tok.i, at[tok.i]!)));
    if (r.over.length === 0) { nodes.push(...inner); return; }
    const words = r.toks.filter((x): x is Token & { kind: 'w' } => x.kind === 'w');
    const firstW = words.length === 0 ? -1 : v.start + words[0]!.i;
    const lastW = words.length === 0 ? -1 : v.start + words[words.length - 1]!.i;
    /* letters of the pieces that begin here go before the first word; numbers and notes of those that end here after the last */
    const starting = r.over.filter((g) => g.a === firstW);
    const ending = r.over.filter((g) => g.b === lastW);
    const letters = starting.flatMap((g) => { const l = p.look(g); return l === null || l.letter === '' ? [] : [<span key={`l${g.id}`} className={`tx-letter ${l.tone}`} title={l.label} aria-label={l.label}>{l.letter}</span>]; });
    const tail = ending.flatMap((g) => [
      ...state.links.filter((l) => (l.a === g.id || l.b === g.id) && (p.numbered?.(l.id) ?? true)).map((l) => <span key={`n${g.id}${l.id}`} className={`tx-num ${p.numLook?.(l.id, g.id) ?? ''}${run.flagged(l.id) ? ' is-asked' : ''}${p.pickedLinks?.has(l.id) === true ? ' is-picked' : ''}${p.paleLinks?.has(l.id) === true ? ' is-pale' : ''}`} title={p.linkTitle(l.kind)} data-link={l.id} data-from={g.id}>{l.n}{run.flagged(l.id) ? '?' : ''}</span>),
      ...(g.note === '' ? [] : [<span key={`o${g.id}`} className="tx-noted" title={g.note} aria-label={p.noteLabel}><Icon name="edit" /></span>])
    ]);
    const firstIdx = r.toks.findIndex((x) => x.kind === 'w');
    const lastIdx = r.toks.length - 1 - [...r.toks].reverse().findIndex((x) => x.kind === 'w');
    if (letters.length > 0 && firstIdx >= 0) inner[firstIdx] = <span key="first" className="tx-hold">{letters}{inner[firstIdx]}</span>;
    if (tail.length > 0 && lastIdx >= 0) inner[lastIdx] = <span key="last" className="tx-hold">{inner[lastIdx]}{tail}</span>;
    /* one span per piece, the lowest lane inside */
    let el: ReactNode = inner;
    for (const g of r.over) {
      const l = p.look(g);
      const lane = Math.min(2, lanes.get(g.id) ?? 0);
      const cls = ['tx-seg', ...(l === null ? [] : [l.tone, `is-line-${l.line}`]), `is-lane-${lane}`,
        ...(g.a >= firstW && g.a <= lastW ? ['is-first'] : []), ...(g.b >= firstW && g.b <= lastW ? ['is-last'] : []),
        ...(p.picked.has(g.id) ? ['is-picked'] : []), ...(p.flash.has(g.id) ? ['is-flash'] : []),
        ...(p.only != null && g.cat === p.only ? ['is-shown'] : []), ...(g.cat !== null && p.paleGroups?.has(g.cat) === true ? ['is-pale'] : [])].join(' ');
      el = <span key={`${g.id}-${ri}`} className={cls} data-seg={g.id}>{el}</span>;
    }
    nodes.push(el);
  });
  const loc = shortLoc(v.loc);
  return (
    <p className="tx-v" data-vi={vi}>
      {p.verseButtons === true && !p.locked
        ? <span className="tx-loc is-tap" role="button" data-vn={vi} aria-label={v.loc}>{loc}</span>
        : <span className="tx-loc">{loc}</span>}
      {nodes}
    </p>
  );
}
