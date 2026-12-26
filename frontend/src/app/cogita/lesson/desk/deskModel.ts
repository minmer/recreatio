/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F3) — THE STEPS OF A LESSON AS A LIST, for the teacher's desk. Pure: no React, no base;
 * checked in `scripts/app-lesson-desk-check.mjs`.
 *
 * <code>
 *   what stands in it   what the lesson plays, in its order: slides, questions, votes, choices, parts of other stories. Conditions and
 *                       values are not steps; the help after a wrong answer is not listed (while the class is in it: `aside`)
 *   a choice            its ways stand under it, one step in; the way the class took is open, the others closed until a tap
 *   state               done · now · left (left out by the teacher) · next — read from the stream (`step`), never kept anywhere
 * </code>
 * Not `storyPath.ts`: that one draws the learner's way, joins steps to parts and drops predictions — and a prediction is the most
 * common vote of a class. The graph is the same (`countedGraph`, mode "lesson"), so the list never shows a step the lesson does not play.
 */

import { isAnswerExit, isRemedialExit, remedialSteps } from '../../adaptive';
import type { Flow } from '../../flow';
import type { GraphNode } from '../../graph';
import { stepKeyOf, streamSteps, type StreamStep } from '../../hostSync';
import { countedGraph, isPredict, skipExitOf, type UseOf } from '../../modes';
import type { Opened } from '../../sessionEvents';
import { skipKey } from '../lessonTally';

export type DeskKind = 'slide' | 'question' | 'vote' | 'choice' | 'chapters' | 'story' | 'other';
export type DeskState = 'done' | 'now' | 'left' | 'next';

export interface DeskStep {
  readonly row: 'step';
  /** '<flow>:<step>' — the same word as `stepKeyOf` and `skipKey`. */
  readonly key: string;
  readonly flow: string;
  readonly step: string;
  readonly name: string;
  readonly kind: DeskKind;
  readonly state: DeskState;
  /** How many ways lie around it. */
  readonly depth: number;
  /** The way it lies in (the key of a `DeskBranch`). */
  readonly branch: string | null;
  /** May it be left out (a choice may not: the lesson would not know where to go)? */
  readonly canLeave: boolean;
  /** Has it notes for the teacher? */
  readonly noted: boolean;
}

export interface DeskBranch {
  readonly row: 'branch';
  readonly key: string;
  readonly flow: string;
  /** The step that divides, and the exit of this way. */
  readonly step: string;
  readonly exit: string;
  readonly name: string;
  readonly depth: number;
  readonly branch: string | null;
  /** The class took this way. */
  readonly taken: boolean;
  /** Steps in it (with those of its own ways). */
  readonly count: number;
}

export interface DeskPart {
  readonly row: 'part';
  readonly key: string;
  readonly name: string;
}

export type DeskRow = DeskStep | DeskBranch | DeskPart;

export type DeskInput =
  | { readonly kind: 'flow'; readonly flow: Flow; readonly name: string }
  | { readonly kind: 'questions'; readonly index: number; readonly name: string; readonly questions: readonly string[] };

export interface DeskWords {
  readonly step: (node: GraphNode) => string;
  /** The name of a way: an option, a chapter, "yes"/"no" of a condition, what follows a wrong answer. */
  readonly way: (node: GraphNode, exit: string) => string;
}

/* -- Where the class is ------------------------------------------------------------------------------------------------------------ */

/** The steps shown since the lesson began (or began again), in their order. */
export function passSteps(opened: readonly Opened[]): StreamStep[] {
  const all = streamSteps(opened);
  let from = -1;
  for (const o of opened) if (o.event.kind === 'step' && (o.body as { again?: unknown } | null)?.again === true) from = Math.max(from, o.event.seq);
  return from < 0 ? all : all.filter((s) => s.seq >= from);
}

/**
 * The step before, as the CLASS saw it (not the one before in the story): after a jump back to the slide the class came from. Who
 * goes back twice comes further back: a step that returns to the one before it takes the newer one off again.
 */
export function backOf(steps: readonly StreamStep[]): StreamStep | null {
  const way: StreamStep[] = [];
  for (const s of steps) {
    /* A step without a name: the lesson has begun, its first step is not shown yet (`startClassLesson.ts`). */
    if (s.kind === 'end' || s.step === '') continue;
    const key = stepKeyOf(s);
    if (way.length > 0 && stepKeyOf(way[way.length - 1]!) === key) continue;
    if (way.length > 1 && stepKeyOf(way[way.length - 2]!) === key) { way.pop(); continue; }
    way.push(s);
  }
  /* At the end of the story the step before is the last one shown. */
  if (steps.length > 0 && steps[steps.length - 1]!.kind === 'end') return way[way.length - 1] ?? null;
  return way[way.length - 2] ?? null;
}

/* -- The order of the steps -------------------------------------------------------------------------------------------------------- */

const STOPS = new Set(['end', 'return', 'restart', 'chapterEnd']);
/** Steps that decide or compute and show nothing. */
const SILENT = new Set(['set', 'condition']);

const kindOf = (n: GraphNode): DeskKind => {
  switch (n.type) {
    case 'show': case 'expand': case 'opening': case 'line': return 'slide';
    case 'question': return isPredict(n) ? 'vote' : 'question';
    case 'scene': return n.config.question === true ? 'question' : 'slide';
    case 'choice': return 'choice';
    case 'chapters': return 'chapters';
    case 'subflow': case 'each': case 'handoff': case 'detour': return 'story';
    default: return 'other';
  }
};

interface Item { readonly node: GraphNode; readonly ways: readonly { readonly exit: string; readonly items: readonly Item[] }[] }

/** What the lesson plays of a flow, as a tree: a step, and under a fork its ways. */
function itemsOf(flow: Flow, useOf: UseOf | undefined): Item[] {
  const counted = countedGraph(flow.graph, flow.start, { mode: 'lesson', predict: 'keep', ...(useOf === undefined ? {} : { useOf }) });
  const nodes = new Map(counted.graph.nodes.map((n) => [n.id, n] as const));
  const help = remedialSteps(counted.graph, counted.start);
  const edges = counted.graph.edges.filter((e) => !isRemedialExit(e.out) && !help.has(e.to));
  const to = (from: string, exit: string): string | null => edges.find((e) => e.from === from && e.out === exit)?.to ?? null;
  const reach = (from: string | null, stop: string): Set<string> => {
    const out = new Set<string>();
    const todo = from === null ? [] : [from];
    while (todo.length > 0) {
      const id = todo.shift()!;
      if (id === stop || out.has(id)) continue;
      out.add(id);
      for (const e of edges) if (e.from === id) todo.push(e.to);
    }
    return out;
  };
  const seen = new Set<string>();
  /** The ways of a step that leads on in more than one direction; nothing for a step with one way on. */
  const forkOf = (n: GraphNode): string[] => {
    const outs = [...new Set(edges.filter((e) => e.from === n.id).map((e) => e.out))];
    if (n.type === 'choice') return outs.filter((o) => /^o\d+$/.test(o)).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    if (n.type === 'chapters') return outs.filter((o) => /^c\d+$/.test(o)).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    if (n.type === 'condition') return ['yes', 'no'].filter((o) => outs.includes(o));
    if (n.type === 'scene' && n.config.question !== true) { const own = outs.filter((o) => o !== 'next' && !isAnswerExit(o)); return own.length > 1 ? own : []; }
    /* An answer with an own way on (not the help, which comes back by itself): what follows a wrong one. */
    const right = to(n.id, 'right'), wrong = to(n.id, 'wrong');
    return right !== null && wrong !== null && wrong !== right && !reach(right, n.id).has(wrong) ? ['wrong'] : [];
  };
  const onOf = (n: GraphNode): string | null => {
    const first = skipExitOf(n);
    for (const exit of [first, 'right', 'next', 'done', 'passed', 'skip']) { const at = exit === null ? null : to(n.id, exit); if (at !== null) return at; }
    return edges.find((e) => e.from === n.id)?.to ?? null;
  };
  const walk = (from: string | null, stop: ReadonlySet<string>): Item[] => {
    const out: Item[] = [];
    let at = from;
    while (at !== null && !stop.has(at) && !seen.has(at)) {
      const n = nodes.get(at);
      if (n === undefined || STOPS.has(n.type)) break;
      seen.add(at);
      const fork = forkOf(n);
      if (fork.length === 0) { if (!SILENT.has(n.type)) out.push({ node: n, ways: [] }); at = onOf(n); continue; }
      const answers = fork[0] === 'wrong';
      /* Where the ways come together again: the first step of one of them that every one of them reaches. */
      const all = (answers ? ['right', 'wrong'] : fork).map((exit) => reach(to(n.id, exit), n.id));
      const meet = n.type === 'chapters' ? to(n.id, 'done') : [...(all[0] ?? [])].find((id) => all.every((r) => r.has(id))) ?? null;
      const until = new Set(meet === null ? stop : [...stop, meet]);
      if (answers) { out.push({ node: n, ways: [{ exit: 'wrong', items: walk(to(n.id, 'wrong'), until) }] }); at = to(n.id, 'right'); continue; }
      const ways = fork.map((exit) => ({ exit, items: walk(to(n.id, exit), until) }));
      if (SILENT.has(n.type)) {
        /* A condition with one way that shows something is no fork for the teacher: it plays or it does not. */
        const full = ways.filter((w) => w.items.length > 0);
        if (full.length === 1) out.push(...full[0]!.items); else if (full.length > 1) out.push({ node: n, ways });
      } else out.push({ node: n, ways });
      at = meet;
    }
    return out;
  };
  return walk(counted.start, new Set());
}

const countOf = (items: readonly Item[]): number => items.reduce((n, i) => n + (SILENT.has(i.node.type) ? 0 : 1) + i.ways.reduce((m, w) => m + countOf(w.items), 0), 0);
const idsOf = (items: readonly Item[]): string[] => items.flatMap((i) => [i.node.id, ...i.ways.flatMap((w) => idsOf(w.items))]);

export interface DeskPlace {
  /** The steps shown since the beginning (`passSteps`). */
  readonly stream: readonly StreamStep[];
  readonly skipped: ReadonlySet<string>;
  /** Steps with notes, by key. */
  readonly noted: ReadonlySet<string>;
  readonly useOf?: UseOf;
  /** The flow another flow's step plays (`subflow`): the class is „in“ that step while it plays. */
  readonly inner?: (node: GraphNode) => string | null;
}

/** THE LIST: every step the lesson plays, the ways of a choice under it. */
export function deskRows(parts: readonly DeskInput[], place: DeskPlace, words: DeskWords): DeskRow[] {
  const latest = place.stream[place.stream.length - 1] ?? null;
  const now = latest === null || latest.kind === 'end' ? null : stepKeyOf(latest);
  const done = new Set(place.stream.filter((s) => s.kind !== 'end').map(stepKeyOf));
  const flowsSeen = new Set(place.stream.map((s) => s.flow));
  const stateOf = (key: string, inner: string | null): DeskState => (
    key === now || (inner !== null && latest !== null && latest.kind !== 'end' && latest.flow === inner) ? 'now'
      : place.skipped.has(key) ? 'left' : done.has(key) || (inner !== null && flowsSeen.has(inner)) ? 'done' : 'next');
  const rows: DeskRow[] = [];
  parts.forEach((part, at) => {
    if (parts.length > 1) rows.push({ row: 'part', key: `part:${at}`, name: part.name });
    if (part.kind === 'questions') {
      const flow = `~questions:${part.index}`;
      part.questions.forEach((name, i) => { const step = `~q${i}`; const key = skipKey(flow, step); rows.push({ row: 'step', key, flow, step, name, kind: 'question', state: stateOf(key, null), depth: 0, branch: null, canLeave: false, noted: false }); });
      return;
    }
    const flow = part.flow.id;
    /* Which way was taken: the first step after the fork that lies in one of its ways. */
    const takenOf = (item: Item): Set<string> => {
      const out = new Set<string>();
      const ways = item.ways.map((w) => ({ exit: w.exit, ids: new Set(idsOf(w.items)) }));
      for (const w of ways) if (place.stream.some((s) => s.flow === flow && w.ids.has(s.step))) out.add(w.exit);
      return out;
    };
    const put = (items: readonly Item[], depth: number, branch: string | null) => {
      for (const item of items) {
        const n = item.node;
        const key = skipKey(flow, n.id);
        const silent = SILENT.has(n.type);
        if (!silent) {
          rows.push({
            row: 'step', key, flow, step: n.id, name: words.step(n), kind: kindOf(n), state: stateOf(key, place.inner?.(n) ?? null), depth, branch,
            canLeave: skipExitOf(n) !== null, noted: place.noted.has(key)
          });
        }
        const taken = takenOf(item);
        for (const w of item.ways) {
          const way = `${key}:${w.exit}`;
          rows.push({ row: 'branch', key: way, flow, step: n.id, exit: w.exit, name: words.way(n, w.exit), depth: silent ? depth : depth + 1, branch, taken: taken.has(w.exit), count: countOf(w.items) });
          put(w.items, silent ? depth + 1 : depth + 2, way);
        }
      }
    };
    put(itemsOf(part.flow, place.useOf), 0, null);
  });
  return rows;
}

/** Is a row seen: every way around it is open (taken, or opened by a tap)? */
export function shownRows(rows: readonly DeskRow[], isOpen: (branch: DeskBranch) => boolean): DeskRow[] {
  const open = new Map<string, boolean>();
  return rows.filter((r) => {
    if (r.row === 'part') return true;
    const seen = r.branch === null || open.get(r.branch) === true;
    if (r.row === 'branch') open.set(r.key, seen && isOpen(r));
    return seen;
  });
}

/** The step that comes next — `null` at the end, and at a choice (nobody knows yet which way). */
export function nextOf(rows: readonly DeskRow[]): DeskStep | null {
  const seen = shownRows(rows, (b) => b.taken);
  let at = -1;
  seen.forEach((r, i) => { if (r.row === 'step' && r.state === 'now') at = i; });
  if (at < 0) return seen.some((r) => r.row === 'step' && r.state === 'done') ? null : seen.find((r): r is DeskStep => r.row === 'step' && r.state !== 'left') ?? null;
  for (const r of seen.slice(at + 1)) {
    if (r.row === 'branch' && !r.taken && r.exit !== 'wrong') return null;
    if (r.row === 'step' && r.state !== 'left') return r;
  }
  return null;
}

/** The class is at a step that is not in the list (the help after a wrong answer): the step of the list it belongs to — the last one before. */
export function asideOf(rows: readonly DeskRow[], stream: readonly StreamStep[]): string | null {
  const latest = stream[stream.length - 1];
  if (latest === undefined || latest.kind === 'end' || latest.step === '' || rows.some((r) => r.row === 'step' && r.state === 'now')) return null;
  for (let i = stream.length - 2; i >= 0; i -= 1) { const key = stepKeyOf(stream[i]!); if (rows.some((r) => r.row === 'step' && r.key === key)) return key; }
  return null;
}
