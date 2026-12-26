/**
 * 2026-12-21 — THE TEXT LAB RUNNING: what the learner did with the texts (coloured segments, links, stones of a structure,
 * notes, the rule layers switched on) and what follows from it — computed at once, the same in the browser, in a check and
 * when an answer is graded. It lives in a scene's `Program` (`program.text`); goals and findings read it in the one
 * expression language:
 *
 * <code>
 *   lk, iz                 a text: { id, label, words, verses }
 *   segments(lk, 'Łk 4,16-20')   its segments that touch the range: { id, text, loc, cat, words, note, links, beside, kinds, first, last }
 *   links('citation')      the links (of a kind): { id, kind, n, a, b, shared, flagged, noted } (noted: a side has a note — an allusion explained)
 *   words(iz, 'Iz 61,1')   the words: { text, loc, n, form, lemma, w }   (lemma: its headword in the kit's dictionary `forms`, else the form)
 *   repeat, shared, omitted   a rule layer by its id: the words it marks
 *   tower                  a structure: { levels, stones, top, mirrored, wordsCovered, wordsInRange, … and its readouts (coverage) }
 *
 *   count(segments(lk, 'Łk 4,16-20'), it.cat == 'act') >= 6
 *   all(links('citation'), it.shared > 0)
 *   tower.coverage == 1 && tower.mirrored && contains(tower.top, 'citation')
 * </code>
 *
 * Inside `count`, `all`, `filter` … the element is `it` (the language's own word); `x.has(y)` is written `contains(x, y)`.
 * Every change is one step back (`undo`); `reset` goes to the author's start.
 *
 * 2026-12-22 (workbench) — a segment's `cat` is a GROUP id (a category of the kit = a prepared group, or a group the learner made).
 * Pieces of DIFFERENT groups may lie over each other when the policy says so (`setOverlap`: the kit's `overlap`, on a bench the
 * group's `marks` kind); a piece of a group that overlaps a piece of the SAME group becomes one with it. Without overlap: today's
 * rule (a new piece cuts the others back). More words of the language:
 *
 * <code>
 *   members('g1')          the pieces of a group (segment records, with `group`, `from`, `to`, `fields`)
 *   groups()               the groups: { id, name, letter, kind, members, words }
 *   alike(x)               the words of x's text with x's headword
 *   a word record          { text, loc, n, w, word, form, lemma, repeats, repeatsWritten, groups, group, marks, links: [{ id, kind, n, side, shared, sharedWritten }] }
 * </code>
 *
 * A rule layer is such an expression over a word (`textModel.ts` → `presetWords` writes the three rules of before as expressions).
 */

import { compile, isExprError, isList, isRecord, makeRecord, newEnv, toNum, truth, type Env, type KitFunction, type Val, type ValRecord } from '../expr';
import { wordForm } from '../../../library/words';
import { TEXT_LIMITS, segmentAddress, verseOf, wordAt, wordsIn, type TextLayer, type TextSource, type TextWorld } from './textModel';

export interface TextSeg {
  readonly id: string; readonly t: string; readonly a: number; readonly b: number; readonly cat: string | null; readonly note: string;
  /** The fields of its mark kind (a reason, "sure / unsure"): name → value. */
  readonly fields?: Readonly<Record<string, string>>;
}
/** What the language knows of a group (from the bench's registry; without one: the kit's categories). */
export interface TextGroupInfo { readonly id: string; readonly name: string; readonly letter: string; readonly kind: string }
export interface TextLinkState { readonly id: string; readonly kind: string; readonly a: string; readonly b: string; readonly n: number }
export interface TextState {
  readonly segs: readonly TextSeg[];
  readonly links: readonly TextLinkState[];
  /** Per structure its levels, from the top down; a level holds the ids of its stones (segments). */
  readonly builds: Readonly<Record<string, readonly (readonly string[])[]>>;
  readonly layers: readonly string[];
}

const EMPTY: TextState = { segs: [], links: [], builds: {}, layers: [] };
const str = (v: unknown, max = 60): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * A text state out of an answer or a step (tolerant: what does not fit falls away). `null` for what is no text state at all — a value
 * with none of `segs`, `links`, `builds`, `layers` (junk, or a shot that wraps one): the run then starts from the author's start
 * instead of an empty state. A real empty state (`{ segs: [], … }`) stays empty.
 */
export function readTextState(v: unknown): TextState | null {
  if (!isObj(v) || !('segs' in v || 'links' in v || 'builds' in v || 'layers' in v)) return null;
  const segs = (Array.isArray(v.segs) ? v.segs : []).slice(0, TEXT_LIMITS.segments).flatMap((x): TextSeg[] => {
    if (!isObj(x) || typeof x.a !== 'number' || typeof x.b !== 'number' || str(x.id) === '' || str(x.t) === '') return [];
    const fields = readFields(x.fields);
    return [{ id: str(x.id, 40), t: str(x.t, 40), a: Math.round(x.a), b: Math.round(x.b), cat: str(x.cat, 40) || null, note: str(x.note, TEXT_LIMITS.note), ...(fields === null ? {} : { fields }) }];
  });
  const links = (Array.isArray(v.links) ? v.links : []).slice(0, TEXT_LIMITS.links).flatMap((x): TextLinkState[] => (isObj(x) && str(x.id) !== '' && str(x.a) !== '' && str(x.b) !== '' ? [{ id: str(x.id, 40), kind: str(x.kind, 40), a: str(x.a, 40), b: str(x.b, 40), n: typeof x.n === 'number' ? Math.round(x.n) : 0 }] : []));
  const builds: Record<string, string[][]> = {};
  if (isObj(v.builds)) for (const [k, lv] of Object.entries(v.builds).slice(0, TEXT_LIMITS.structures)) if (Array.isArray(lv)) builds[k] = lv.slice(0, TEXT_LIMITS.levels).map((l) => (Array.isArray(l) ? l.map((x) => str(x, 40)).filter((x) => x !== '').slice(0, 4) : [])).filter((l) => l.length > 0);
  const layers = (Array.isArray(v.layers) ? v.layers : []).map((x) => str(x, 40)).filter((x) => x !== '').slice(0, TEXT_LIMITS.layers);
  return { segs, links, builds, layers };
}

/**
 * A text state as a bench hands it back: the state itself, or an old shot of a text lab (version 1, `{ things: [], text: <state> }`,
 * which `benchStore.readBenchState` keeps whole as the one object of an old bench) — its `text`. `null`: nothing usable (the start).
 */
export function textStateOf(v: unknown): TextState | null {
  if (isObj(v) && !('segs' in v || 'links' in v || 'builds' in v || 'layers' in v) && ('text' in v || 'things' in v)) return readTextState(v.text);
  return readTextState(v);
}

/** A mark's own fields: up to eight names with short words (null: none). */
export function readFields(v: unknown): Readonly<Record<string, string>> | null {
  if (!isObj(v)) return null;
  const out: Record<string, string> = {};
  for (const [k, x] of Object.entries(v).slice(0, 8)) { const name = k.trim().slice(0, 32); const value = str(x, TEXT_LIMITS.note); if (name !== '' && /^[\p{L}_][\p{L}\p{N}_-]*$/u.test(name) && value !== '') out[name] = value; }
  return Object.keys(out).length === 0 ? null : out;
}

/**
 * Do two readings of the same texts say the same (the colours word by word, the links by their words, the structures level by
 * level)? What a segment is called and in which order things were done does not matter.
 */
export function sameReading(a: TextState, b: TextState): boolean {
  const said = (s: TextState): string => {
    const at = new Map(s.segs.map((g) => [g.id, `${g.t}:${g.a}-${g.b}`]));
    return JSON.stringify([
      s.segs.flatMap((g) => (g.cat === null ? [] : [`${at.get(g.id)}:${g.cat}`])).sort(),
      s.links.map((l) => [l.kind, ...[at.get(l.a) ?? '', at.get(l.b) ?? ''].sort()].join('|')).sort(),
      Object.entries(s.builds).filter(([, levels]) => levels.length > 0).map(([k, levels]) => [k, levels.map((l) => l.map((id) => at.get(id) ?? ''))]).sort((x, y) => String(x[0]).localeCompare(String(y[0])))
    ]);
  };
  return said(a) === said(b);
}

/** One word as the layers and `words()` give it. */
interface WordHit { readonly t: string; readonly w: number }

export class TextRun {
  private now: TextState;
  private readonly start: TextState;
  private past: TextState[] = [];
  private ahead: TextState[] = [];
  private readonly listeners = new Set<() => void>();
  private memo: { state: TextState; layers: Map<string, WordHit[]>; shared: Map<string, number>; flagged: Set<string> } | null = null;
  private wordMemo: { state: TextState; records: Map<string, ValRecord[]> } | null = null;
  /** May a piece of this group lie over pieces of other groups? (Default: the kit's `overlap`.) */
  private overlapOf: (cat: string | null) => boolean;
  /** The groups as the bench names them (null: the kit's categories). */
  private groupInfo: (() => readonly TextGroupInfo[]) | null = null;

  constructor(readonly world: TextWorld) {
    this.start = { ...EMPTY, segs: world.segments.map((s) => ({ ...s, note: '' })) };
    this.now = this.start;
    this.overlapOf = () => world.kit.overlap;
  }

  /** The rule of overlapping pieces (a bench gives it from the groups' `marks` kinds); the state is read again under it. */
  setOverlap(of: (cat: string | null) => boolean): void {
    this.overlapOf = of;
    const now = this.clean(this.now);
    if (now !== this.now && JSON.stringify(now) !== JSON.stringify(this.now)) { this.now = now; this.changed(); }
  }
  /** Where the language finds the names and letters of the groups (`groups()`). */
  setGroups(of: (() => readonly TextGroupInfo[]) | null): void { this.groupInfo = of; this.wordMemo = null; }
  /**
   * May pieces of these two groups lie over each other? Never a group over itself (it merges). A piece without a group (the end of a
   * link, a stone, a note) may lie over a piece whose group allows it; two such pieces over each other as the kit says.
   */
  mayOverlap(x: string | null, y: string | null): boolean {
    if (x === y) return x === null && this.overlapOf(null);
    if (x === null) return this.overlapOf(y);
    if (y === null) return this.overlapOf(x);
    return this.overlapOf(x) && this.overlapOf(y);
  }
  /** A group the kit does not name (made on the bench) is always open; a category of the kit as the task offers it. */
  private groupOpen(cat: string): boolean { return !this.world.kit.categories.some((c) => c.id === cat) || this.offered('categories', cat); }

  /* -- the state ------------------------------------------------------------------------------------------------------------ */

  state(): TextState { return this.now; }
  canUndo(): boolean { return this.past.length > 0; }
  canRedo(): boolean { return this.ahead.length > 0; }
  subscribe(f: () => void): () => void { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  private changed(): void { this.memo = null; for (const f of [...this.listeners]) f(); }

  /** Put a state in (an answer played back, the learner's bench from the task before) — clean, without its history. */
  load(state: TextState | null): void {
    this.now = state === null ? this.start : this.clean(state);
    this.past = []; this.ahead = [];
    this.changed();
  }

  reset(): void { if (this.now !== this.start) this.commit(this.start); }
  undo(): boolean { const s = this.past.pop(); if (s === undefined) return false; this.ahead.push(this.now); this.now = s; this.changed(); return true; }
  redo(): boolean { const s = this.ahead.pop(); if (s === undefined) return false; this.past.push(this.now); this.now = s; this.changed(); return true; }

  /** Inside `apply`: the steps are one step. */
  private batch = false;
  /** Inside `connect`: the pieces made for the link, kept until the link holds them. */
  private keep: Set<string> | null = null;

  private commit(next: TextState): boolean {
    if (next === this.now) return false;
    if (this.batch) { this.now = next; return true; }
    this.past.push(this.now);
    if (this.past.length > 200) this.past.shift();
    this.ahead = [];
    this.now = next;
    this.changed();
    return true;
  }

  /** What does not fit the texts falls away: a segment beyond its text, a link or a stone of a segment that is gone. */
  private clean(s: TextState): TextState {
    const segs: TextSeg[] = [];
    /* a piece that overlaps a piece of its own group becomes one with it (where groups may overlap at all) */
    const into = new Map<string, string>();
    for (const g of s.segs) {
      const text = this.text(g.t);
      if (text === undefined || g.a < 0 || g.b < g.a || g.b >= text.words || segs.some((x) => x.id === g.id)) continue;
      const over = segs.filter((x) => x.t === g.t && x.a <= g.b && g.a <= x.b);
      const same = g.cat !== null && this.overlapOf(g.cat) ? over.find((x) => x.cat === g.cat) : undefined;
      if (same !== undefined) { segs[segs.indexOf(same)] = joined(same, [g]); into.set(g.id, same.id); continue; }
      if (over.some((x) => !this.mayOverlap(x.cat, g.cat))) continue;
      segs.push(g);
    }
    return this.redirect({ ...s, segs }, into);
  }

  /** Links and stones of pieces that became one with another follow it; what points to nothing falls away. */
  private redirect(s: TextState, into: ReadonlyMap<string, string>): TextState {
    const to = (id: string): string => into.get(id) ?? id;
    const has = new Set(s.segs.map((g) => g.id));
    const links: TextLinkState[] = [];
    for (const l of s.links) {
      const a = to(l.a); const b = to(l.b);
      if (!has.has(a) || !has.has(b) || a === b || links.some((x) => x.kind === l.kind && ((x.a === a && x.b === b) || (x.a === b && x.b === a)))) continue;
      links.push(a === l.a && b === l.b ? l : { ...l, a, b });
    }
    const builds: Record<string, string[][]> = {};
    for (const [k, levels] of Object.entries(s.builds)) {
      if (!this.world.kit.structures.some((x) => x.id === k)) continue;
      const used = new Set<string>();
      builds[k] = levels.map((l) => l.map(to).filter((id) => has.has(id) && !used.has(id) && (used.add(id), true))).filter((l) => l.length > 0);
    }
    return { segs: s.segs, links, builds, layers: s.layers.filter((id) => this.world.kit.layers.some((x) => x.id === id)) };
  }

  text(id: string): TextSource | undefined { return this.world.texts.find((t) => t.id === id); }
  seg(id: string): TextSeg | undefined { return this.now.segs.find((g) => g.id === id); }
  /** The segment a word stands in (where pieces lie over each other: the first). */
  segAt(t: string, w: number): TextSeg | undefined { return this.now.segs.find((g) => g.t === t && g.a <= w && w <= g.b); }
  /** Every segment a word stands in. */
  segsAt(t: string, w: number): TextSeg[] { return this.now.segs.filter((g) => g.t === t && g.a <= w && w <= g.b); }
  private freshId(prefix: string, taken: readonly { readonly id: string }[]): string { let i = taken.length + 1; while (taken.some((x) => x.id === `${prefix}${i}`)) i += 1; return `${prefix}${i}`; }

  /** The words a tap takes when it does not hit a segment: the word, or (unit verse) its whole verse. */
  unitAt(t: string, w: number): [number, number] {
    const text = this.text(t)!;
    if (this.world.kit.unit === 'word') return [w, w];
    const v = text.verses[verseOf(text, w)]!;
    return [v.start, v.start + v.spans.length - 1];
  }

  /* -- what the learner does ------------------------------------------------------------------------------------------------- */

  /** Is this category / kind of link / layer / structure open in this task (`world.offer`; no list: all of the kit)? */
  offered(what: 'categories' | 'linkKinds' | 'layers' | 'structures', id: string): boolean {
    const open = this.world.offer[what];
    return open === null || open.includes(id);
  }

  /**
   * COLOUR a segment (`cat` null: no colour) — give it to another group. A segment without colour, link, stone or note that the
   * learner made goes away. Where groups may overlap, a piece given to a group it overlaps a piece of becomes one with that piece.
   */
  colour(segId: string, cat: string | null): boolean {
    const g = this.seg(segId);
    if (g === undefined || g.cat === cat || (cat !== null && !this.groupOpen(cat))) return false;
    if (cat === null) return this.commit(this.tidy({ ...this.now, segs: this.now.segs.map((x) => (x.id === segId ? { ...x, cat } : x)) }));
    const done = this.settle(this.now, { ...g, cat });
    return done !== null && this.commit(done.state);
  }

  /**
   * A NEW SEGMENT over words `a`–`b` of a text (a tap on a free word, a drag over a range), coloured `cat`. What may not lie under
   * it is cut back when the kit lets one split, else nothing happens; a piece of the same group it overlaps becomes one with it
   * (where groups may overlap). Without a colour (the end of a link, a stone) it keeps the colour of the segment it is cut out of,
   * and stands until it is linked or stacked (`sweep`). Gives the segment's id.
   */
  mark(t: string, a: number, b: number, cat: string | null): string | null {
    const text = this.text(t);
    if (text === undefined || a < 0 || b < a || b >= text.words || (cat !== null && !this.groupOpen(cat))) return null;
    const exacts = this.now.segs.filter((g) => g.t === t && g.a === a && g.b === b);
    const exact = cat === null ? exacts.find((g) => g.cat === null) ?? exacts[0]
      : !this.overlapOf(cat) ? exacts[0] : exacts.find((g) => g.cat === cat) ?? exacts.find((g) => g.cat === null);
    if (exact !== undefined) { if (cat !== null) this.colour(exact.id, cat); return exact.id; }
    const done = this.settle(this.now, { id: '', t, a, b, cat, note: '' });
    if (done === null) return null;
    this.commit(done.state);
    return done.id;
  }

  /** A piece made LONGER OR SHORTER (its handles): its links, note and stones stay with it. */
  resize(segId: string, a: number, b: number): boolean {
    const g = this.seg(segId);
    const text = g === undefined ? undefined : this.text(g.t);
    if (g === undefined || text === undefined || a < 0 || b < a || b >= text.words || (g.a === a && g.b === b)) return false;
    /* 2026-12-25 — pulled into a piece of its own group: the two become one, whatever the kit says about overlapping */
    const done = this.settle(this.now, { ...g, a, b }, true);
    return done !== null && this.commit(done.state);
  }

  /** WORDS OUT OF THE GROUPS: the pieces (of one group, or of all) lose words `a`–`b`; a piece cut in the middle becomes two. */
  cut(t: string, a: number, b: number, cat?: string): boolean {
    const hit = this.now.segs.filter((g) => g.t === t && g.a <= b && a <= g.b && g.cat !== null && (cat === undefined || g.cat === cat));
    if (hit.length === 0) return false;
    const segs: TextSeg[] = [];
    for (const g of this.now.segs) {
      if (!hit.includes(g)) { segs.push(g); continue; }
      if (a <= g.a && g.b <= b) { segs.push({ ...g, cat: null }); continue; }
      if (g.a < a) segs.push({ ...g, b: a - 1 });
      if (g.b > b) segs.push({ ...g, id: g.a < a ? this.freshId('s', [...this.now.segs, ...segs]) : g.id, a: b + 1, ...(g.a < a ? { note: '' } : {}) });
    }
    segs.sort((x, y) => (x.t === y.t ? x.a - y.a : this.order(x.t) - this.order(y.t)));
    return this.commit(this.tidy({ ...this.now, segs }));
  }

  /** A GROUP REMOVED from the bench: its pieces lose their colour (what holds them otherwise — a link, a note — stays). */
  dropGroup(cat: string): boolean {
    if (!this.now.segs.some((g) => g.cat === cat)) return false;
    return this.commit(this.tidy({ ...this.now, segs: this.now.segs.map((g) => (g.cat === cat ? { ...g, cat: null } : g)) }));
  }

  /** A mark's fields (what its kind asks: a reason, "sure / unsure"). */
  setFields(segId: string, fields: Readonly<Record<string, string>>): boolean {
    const g = this.seg(segId);
    const next = readFields({ ...(g?.fields ?? {}), ...fields });
    if (g === undefined || JSON.stringify(next ?? {}) === JSON.stringify(g.fields ?? {})) return false;
    return this.commit({ ...this.now, segs: this.now.segs.map((x) => (x.id === segId ? (next === null ? { id: x.id, t: x.t, a: x.a, b: x.b, cat: x.cat, note: x.note } : { ...x, fields: next }) : x)) });
  }

  /** A PIECE TAKEN AWAY whole (a piece of no group, a link's end): its links and stones go with it; the author's pieces stay. */
  removeSeg(segId: string): boolean {
    const g = this.seg(segId);
    if (g === undefined) return false;
    if (this.world.segments.some((x) => x.id === segId)) return g.cat !== null && this.colour(segId, null);
    return this.commit(this.tidy(this.drop({ ...this.now, segs: this.now.segs.filter((x) => x.id !== segId) }, new Set([segId]))));
  }

  /**
   * A MARK GIVEN UP for its twin (a piece of another group on exactly the same words): what it held — its links, its note, its
   * fields, its stones — goes over to the twin, and it goes.
   */
  handOver(from: string, to: string): boolean {
    const g = this.seg(from);
    const h = this.seg(to);
    if (g === undefined || h === undefined || from === to) return false;
    const note = h.note !== '' ? h.note : g.note;
    const fields = g.fields === undefined && h.fields === undefined ? undefined : { ...(g.fields ?? {}), ...(h.fields ?? {}) };
    const segs = this.now.segs.filter((x) => x.id !== from).map((x) => (x.id === to ? { ...x, note, ...(fields === undefined ? {} : { fields }) } : x));
    return this.commit(this.tidy(this.redirect({ ...this.now, segs }, new Map([[from, to]]))));
  }

  /**
   * PUT A PIECE IN (new — id '' —, longer, shorter, or in another group): what may not lie under it is cut back (without `split`:
   * nothing happens), a piece of its own group that it overlaps becomes one with it. Gives the next state and the piece's id.
   * 2026-12-25 — `joinOwn` (a handle pulled, `resize`): ALSO IN A GROUP WHOSE PIECES MAY NOT OVERLAP, a piece pulled into a piece of
   * its own group becomes one with it (as a highlighter's handle does) instead of cutting it back. A new mark keeps the engine as it
   * was (the presets check: a kit without overlap behaves as before); two pieces side by side are joined by the sign between them.
   */
  private settle(s: TextState, piece: TextSeg, joinOwn = false): { readonly state: TextState; readonly id: string } | null {
    const rest = s.segs.filter((x) => x.id !== piece.id || piece.id === '');
    const touches = (x: TextSeg, y: TextSeg): boolean => x.t === y.t && x.a <= y.b && y.a <= x.b;
    const same = piece.cat !== null && (joinOwn || this.overlapOf(piece.cat)) ? rest.filter((x) => x.cat === piece.cat && touches(x, piece)) : [];
    const into = new Map<string, string>();
    let seg = piece;
    if (same.length > 0) {
      const base = same.reduce((p, x) => (x.a < p.a ? x : p));
      seg = joined(base, [...same.filter((x) => x !== base), piece]);
      for (const x of [...same, piece]) if (x.id !== base.id && x.id !== '') into.set(x.id, base.id);
    }
    const others = rest.filter((x) => !same.includes(x));
    const blocking = others.filter((x) => touches(x, seg) && !this.mayOverlap(seg.cat, x.cat));
    if (blocking.length > 0 && !this.world.kit.split) return null;
    const segs: TextSeg[] = [];
    let gone = new Set<string>();
    for (const g of others) {
      if (!blocking.includes(g)) { segs.push(g); continue; }
      const left = g.a < seg.a ? { ...g, b: seg.a - 1 } : null;
      const right = g.b > seg.b ? { ...g, id: left === null ? g.id : this.freshId('s', [...s.segs, ...segs]), a: seg.b + 1 } : null;
      if (left !== null) segs.push(left);
      if (right !== null) segs.push(right);
      if (left === null && right === null) gone = new Set([...gone, g.id]);
    }
    if (segs.length >= TEXT_LIMITS.segments) return null;
    const id = seg.id === '' ? this.freshId('s', segs) : seg.id;
    segs.push({ ...seg, id, cat: seg.cat ?? blocking.find((g) => g.a <= seg.a && seg.b <= g.b)?.cat ?? null });
    segs.sort((x, y) => (x.t === y.t ? x.a - y.a : this.order(x.t) - this.order(y.t)));
    return { state: this.tidy(this.drop(this.redirect({ ...s, segs }, into), gone), id), id };
  }

  /** Let go of what was only taken in hand: a segment without colour, link, stone or note goes away. */
  sweep(): void { this.commit(this.tidy(this.now)); }

  /** SPLIT a segment before word `w` (both halves keep the colour; links and stones stay with the first). */
  split(segId: string, w: number): boolean {
    const g = this.seg(segId);
    if (!this.world.kit.split || g === undefined || w <= g.a || w > g.b) return false;
    const id = this.freshId('s', this.now.segs);
    const segs = this.now.segs.flatMap((x) => (x.id === segId ? [{ ...x, b: w - 1 }, { ...x, id, a: w, note: '' }] : [x]));
    return this.commit({ ...this.now, segs });
  }

  /** JOIN two segments next to each other in one text (the first keeps its colour; the second's links and stones go over). */
  join(firstId: string, secondId: string): boolean {
    const a = this.seg(firstId); const b = this.seg(secondId);
    if (!this.world.kit.split || a === undefined || b === undefined || a.t !== b.t) return false;
    const [x, y] = a.a < b.a ? [a, b] : [b, a];
    if (this.now.segs.some((g) => g.t === x.t && g.id !== x.id && g.id !== y.id && g.a > x.b && g.b < y.a)) return false;
    const segs = this.now.segs.filter((g) => g.id !== y.id).map((g) => (g.id === x.id ? { ...g, b: y.b, note: [g.note, y.note].filter((n) => n !== '').join(' ').slice(0, TEXT_LIMITS.note) } : g));
    const links = this.now.links.map((l) => ({ ...l, a: l.a === y.id ? x.id : l.a, b: l.b === y.id ? x.id : l.b })).filter((l) => l.a !== l.b);
    const builds = Object.fromEntries(Object.entries(this.now.builds).map(([k, lv]) => [k, lv.map((l) => [...new Set(l.map((id) => (id === y.id ? x.id : id)))])]));
    return this.commit({ ...this.now, segs, links, builds });
  }

  /** LINK two segments (also across texts) with a kind — numbered; the same pair and kind only once. Gives the link's id. */
  link(a: string, b: string, kind: string): string | null {
    if (a === b || this.seg(a) === undefined || this.seg(b) === undefined || !this.world.kit.linkKinds.some((k) => k.id === kind) || (!this.batch && !this.offered('linkKinds', kind))) return null;
    const had = this.now.links.find((l) => l.kind === kind && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));
    if (had !== undefined) {
      /* 2026-12-26 — joined again the other way round, in one text: the link turns (what rested now carries) */
      if (had.a === b && this.seg(a)!.t === this.seg(b)!.t && this.carrier(had) !== null) this.commit({ ...this.now, links: this.now.links.map((l) => (l === had ? { ...l, a, b } : l)) });
      return had.id;
    }
    if (this.now.links.length >= TEXT_LIMITS.links) return null;
    let n = 1;
    while (this.now.links.some((l) => l.n === n)) n += 1;
    const id = this.freshId('l', this.now.links);
    this.commit({ ...this.now, links: [...this.now.links, { id, kind, a, b, n }] });
    return id;
  }

  /**
   * 2026-12-24 (SCREEN §10.2) — LINK TWO PLACES IN ONE STEP: each end a piece (its id) or words (`{ t, a, b }`: the piece of no group on
   * them, made for it). Both pieces and the link, or nothing at all — one entry of undo. Before, the first bare piece was tidied away
   * while the second was made (nothing held it yet), so two unmarked words could not be linked. Gives the link's id.
   */
  connect(x: string | { readonly t: string; readonly a: number; readonly b: number }, y: string | { readonly t: string; readonly a: number; readonly b: number }, kind: string): string | null {
    if (!this.world.kit.linkKinds.some((k) => k.id === kind) || !this.offered('linkKinds', kind) || this.batch) return null;
    const before = this.now;
    const end = (v: typeof x): string | null => (typeof v === 'string' ? (this.seg(v) === undefined ? null : v) : this.mark(v.t, v.a, v.b, null));
    let id: string | null = null;
    this.batch = true;
    this.keep = new Set();
    try {
      const a = end(x);
      if (a !== null) this.keep.add(a);
      const b = a === null ? null : end(y);
      if (b !== null) this.keep.add(b);
      /* the first piece may have been cut away by the second (pieces of no group that may not overlap) */
      id = a !== null && b !== null && this.seg(a) !== undefined ? this.link(a, b, kind) : null;
    } finally { this.batch = false; this.keep = null; }
    const after = this.now;
    this.now = before;
    if (id === null) return null;
    this.commit(this.tidy(after));
    return id;
  }

  unlink(linkId: string): boolean {
    return this.now.links.some((l) => l.id === linkId) && this.commit(this.tidy({ ...this.now, links: this.now.links.filter((l) => l.id !== linkId) }));
  }

  /**
   * STACK a segment into a structure: on level `level` (from the top, 0 = the top), or — without a level — where it fits
   * next: beside a lone stone below the top (its pair), else as a new level at the bottom.
   */
  stack(structure: string, segId: string, level?: number): boolean {
    const kind = this.world.kit.structures.find((s) => s.id === structure);
    if (kind === undefined || this.seg(segId) === undefined || (!this.batch && !this.offered('structures', structure))) return false;
    const levels = (this.now.builds[structure] ?? []).map((l) => l.filter((id) => id !== segId)).filter((l) => l.length > 0);
    const width = kind.type === 'concentric' ? 2 : 1;
    if (level === undefined) {
      const last = levels[levels.length - 1];
      if (kind.type === 'concentric' && last !== undefined && levels.length > 1 && last.length < width) last.push(segId);
      else if (levels.length >= TEXT_LIMITS.levels) return false;
      else levels.push([segId]);
    } else {
      const at = Math.max(0, Math.min(levels.length, Math.round(level)));
      if (at === levels.length) levels.push([segId]);
      else if (levels[at]!.length < width || (at === 0 && kind.type === 'concentric' && levels[0]!.length < 2)) levels[at]!.push(segId);
      else levels.splice(at, 0, [segId]);
    }
    return this.commit({ ...this.now, builds: { ...this.now.builds, [structure]: levels } });
  }

  /** A stone out of the structure. */
  unstack(structure: string, segId: string): boolean {
    const levels = this.now.builds[structure];
    if (levels === undefined || !levels.some((l) => l.includes(segId))) return false;
    return this.commit(this.tidy({ ...this.now, builds: { ...this.now.builds, [structure]: levels.map((l) => l.filter((id) => id !== segId)).filter((l) => l.length > 0) } }));
  }

  /** A whole level up or down (a stone dragged, or the buttons ▲ ▼). */
  moveLevel(structure: string, from: number, to: number): boolean {
    const levels = [...(this.now.builds[structure] ?? [])];
    if (from < 0 || from >= levels.length || to < 0 || to >= levels.length || from === to) return false;
    const [moved] = levels.splice(from, 1);
    levels.splice(to, 0, moved!);
    return this.commit({ ...this.now, builds: { ...this.now.builds, [structure]: levels } });
  }

  note(segId: string, text: string): boolean {
    const g = this.seg(segId);
    const note = text.trim().slice(0, TEXT_LIMITS.note);
    if (g === undefined || g.note === note) return false;
    return this.commit(this.tidy({ ...this.now, segs: this.now.segs.map((x) => (x.id === segId ? { ...x, note } : x)) }));
  }

  /** A rule layer on or off (it is part of the state: a teacher's step switches it for everyone). */
  layer(id: string, on: boolean): boolean {
    if (!this.world.kit.layers.some((l) => l.id === id) || this.now.layers.includes(id) === on || (!this.batch && !this.offered('layers', id))) return false;
    return this.commit({ ...this.now, layers: on ? [...this.now.layers, id] : this.now.layers.filter((x) => x !== id) });
  }

  /**
   * WHAT IS DONE AS DATA (`solved.text`, a teacher's `do.text`): segments by address (with `cat`, `note`), links between
   * segments named by their id, stones by level, layers on. Gives what could not be done.
   */
  apply(deeds: unknown): string[] {
    if (!isObj(deeds)) return [];
    const no: string[] = [];
    const names = new Map<string, string>();
    const before = this.now;
    this.batch = true;
    try {
    let s: TextState = this.now;
    const segs = [...s.segs];
    for (const [i, raw] of (Array.isArray(deeds.segments) ? deeds.segments : []).entries()) {
      const r = isObj(raw) ? raw : {};
      const text = this.world.texts.find((t) => t.id === str(r.text, 40)) ?? this.world.texts.find((t) => t.work !== '' && t.work === str(r.work, 80));
      const span = text === undefined ? null : wordsOfAddress(text, str(r.loc, 60), r.words);
      if (text === undefined || span === null) { no.push(`segments[${i}]`); continue; }
      const cat = str(r.cat, 40) || null;
      /* the same words: that piece takes the colour — unless pieces of both groups may lie there side by side */
      const exact = segs.find((g) => g.t === text.id && g.a === span[0] && g.b === span[1] && (cat === null || g.cat === null || g.cat === cat || !this.mayOverlap(g.cat, cat)));
      const note = str(r.note, TEXT_LIMITS.note);
      if (exact !== undefined) {
        segs[segs.indexOf(exact)] = { ...exact, ...(cat === null ? {} : { cat }), ...(note === '' ? {} : { note }) };
        if (str(r.id, 40) !== '') names.set(str(r.id, 40), exact.id);
        continue;
      }
      if (segs.some((g) => g.t === text.id && g.a <= span[1] && span[0] <= g.b && !this.mayOverlap(g.cat, cat))) { no.push(`segments[${i}]: overlap`); continue; }
      const id = str(r.id, 40) !== '' && !segs.some((g) => g.id === str(r.id, 40)) ? str(r.id, 40) : this.freshId('s', segs);
      segs.push({ id, t: text.id, a: span[0], b: span[1], cat, note });
      names.set(str(r.id, 40) || id, id);
    }
    s = { ...s, segs };
    this.now = s;
    const ref = (v: unknown): string => { const x = str(v, 40); return names.get(x) ?? x; };
    for (const [i, raw] of (Array.isArray(deeds.links) ? deeds.links : []).entries()) {
      const r = Array.isArray(raw) ? { a: raw[0], b: raw[1], kind: raw[2] } : isObj(raw) ? raw : {};
      if (this.link(ref(r.a), ref(r.b), str(r.kind, 40)) === null) no.push(`links[${i}]`);
    }
    if (isObj(deeds.builds)) for (const [k, levels] of Object.entries(deeds.builds)) {
      if (!Array.isArray(levels)) continue;
      levels.forEach((l, li) => { for (const id of Array.isArray(l) ? l : [l]) if (!this.stack(k, ref(id), li)) no.push(`builds.${k}[${li}]`); });
    }
    for (const id of Array.isArray(deeds.layers) ? deeds.layers : []) this.layer(str(id, 40), true);
    } finally { this.batch = false; }
    /* one step back undoes all of it */
    const after = this.clean(this.now);
    this.now = before;
    this.commit(after);
    return no;
  }

  /** A segment that is nothing anymore (no colour, link, stone, note — and not the author's) goes. */
  private tidy(s: TextState, taken = ''): TextState {
    const author = new Set(this.world.segments.map((g) => g.id));
    const used = new Set([...s.links.flatMap((l) => [l.a, l.b]), ...Object.values(s.builds).flat(2)]);
    const gone = new Set(s.segs.filter((g) => g.cat === null && g.note === '' && g.id !== taken && this.keep?.has(g.id) !== true && !author.has(g.id) && !used.has(g.id)).map((g) => g.id));
    return gone.size === 0 ? s : { ...s, segs: s.segs.filter((g) => !gone.has(g.id)) };
  }

  /** Segments gone: their links and stones with them. */
  private drop(s: TextState, gone: ReadonlySet<string>): TextState {
    if (gone.size === 0) return s;
    return { ...s, links: s.links.filter((l) => !gone.has(l.a) && !gone.has(l.b)), builds: Object.fromEntries(Object.entries(s.builds).map(([k, lv]) => [k, lv.map((l) => l.filter((id) => !gone.has(id))).filter((l) => l.length > 0)])) };
  }

  private order(t: string): number { return this.world.texts.findIndex((x) => x.id === t); }

  /* -- what follows from it -------------------------------------------------------------------------------------------------- */

  /** The word as it is compared: as written, or its headword in the dictionary (`forms`). */
  private key(word: string, by: TextLayer['by'] = 'word'): string {
    const form = wordForm(word);
    return by === 'form' ? form : this.world.kit.forms.get(form) ?? form;
  }

  /** The words of a segment, as they are compared. */
  private forms(g: TextSeg, by: TextLayer['by']): string[] {
    return this.keysOf(this.text(g.t)!, by).slice(g.a, g.b + 1);
  }

  /** Every word of a text as it is compared (the texts never change). */
  private readonly keys = new Map<string, readonly string[]>();
  private keysOf(text: TextSource, by: TextLayer['by']): readonly string[] {
    const id = `${by}:${text.id}`;
    let keys = this.keys.get(id);
    if (keys === undefined) { keys = text.verses.flatMap((v) => v.spans.map(([a, b]) => this.key(v.text.slice(a, b), by))); this.keys.set(id, keys); }
    return keys;
  }

  /** What the two sides of every link share, compared so: how many words, which ones, which of the target's not. */
  private across(by: TextLayer['by']): { readonly shared: Map<string, number>; readonly words: Map<string, WordHit[]>; readonly rest: Map<string, WordHit[]> } {
    const shared = new Map<string, number>();
    const words = new Map<string, WordHit[]>();
    const rest = new Map<string, WordHit[]>();
    for (const l of this.now.links) {
      const s = this.sides(l);
      if (s === null) continue;
      const [src, tgt] = s;
      const fa = this.forms(src, by); const fb = this.forms(tgt, by);
      const inA = new Set(fa); const inB = new Set(fb);
      const both = new Set([...inA].filter((f) => inB.has(f)));
      shared.set(l.id, both.size);
      const hits: WordHit[] = [];
      fa.forEach((f, i) => { if (both.has(f)) hits.push({ t: src.t, w: src.a + i }); });
      fb.forEach((f, i) => { if (both.has(f)) hits.push({ t: tgt.t, w: tgt.a + i }); });
      words.set(l.id, hits);
      rest.set(l.id, fb.flatMap((f, i) => (both.has(f) ? [] : [{ t: tgt.t, w: tgt.a + i }])));
    }
    return { shared, words, rest };
  }

  /** The side of a link that is its target: the one in the later text (in the same text: the later one). */
  private sides(l: TextLinkState): [TextSeg, TextSeg] | null {
    const a = this.seg(l.a); const b = this.seg(l.b);
    if (a === undefined || b === undefined) return null;
    const later = this.order(b.t) !== this.order(a.t) ? this.order(b.t) > this.order(a.t) : b.a > a.a;
    return later ? [a, b] : [b, a];
  }

  /**
   * 2026-12-26 — WHICH END OF A LINK CARRIES, the piece the other one rests on; null: the kind joins equals (`mutual`). Between two
   * texts it is the place in the text that is listed later (the side the rule layers call the target), whichever was touched first; in
   * one text the place touched second.
   */
  carrier(l: TextLinkState): string | null {
    if (this.world.kit.linkKinds.find((k) => k.id === l.kind)?.mutual === true) return null;
    const a = this.seg(l.a); const b = this.seg(l.b);
    if (a === undefined || b === undefined) return null;
    return a.t === b.t || this.order(b.t) > this.order(a.t) ? b.id : a.id;
  }

  private computed(): NonNullable<TextRun['memo']> {
    if (this.memo !== null && this.memo.state === this.now) return this.memo;
    const layers = new Map<string, WordHit[]>();
    const shared = this.across('word').shared;
    /* a rule layer: its expression over every word (`it`) — the presets of before are such expressions too */
    if (this.world.kit.layers.length > 0) {
      const records = this.wordRecords();
      for (const layer of this.world.kit.layers) {
        const rule = this.layerRule(layer);
        const hits: WordHit[] = [];
        if (rule !== null) {
          for (const text of this.world.texts) {
            (records.get(text.id) ?? []).forEach((it, w) => {
              const env = newEnv();
              env.it = it;
              if (truth(rule.run(env))) hits.push({ t: text.id, w });
            });
          }
        }
        layers.set(layer.id, hits);
      }
    }
    const flagged = new Set(this.now.links.filter((l) => (shared.get(l.id) ?? 0) === 0 && (this.world.kit.linkKinds.find((k) => k.id === l.kind)?.noShared ?? '') !== '').map((l) => l.id));
    this.memo = { state: this.now, layers, shared, flagged };
    return this.memo;
  }

  /** A layer's rule, compiled once (null: it does not compile — `textCheck.ts` says why; the layer then marks nothing). */
  private readonly rules = new Map<string, ReturnType<typeof compile>>();
  private layerRule(layer: TextLayer): { readonly run: (env: Env) => Val } | null {
    let e = this.rules.get(layer.id);
    if (e === undefined) { e = this.compileOver(layer.words); this.rules.set(layer.id, e); }
    return isExprError(e) ? null : e;
  }

  /** An expression over the words and pieces of these texts (`it`, `a`, the functions of the text lab). Never cached across runs. */
  compileOver(source: string): ReturnType<typeof compile> {
    return compile(source, { lists: true, known: () => true, functions: this.functions() });
  }

  /* -- the words as records --------------------------------------------------------------------------------------------------- */

  /** Every word of every text as the language sees it, for this state (per text, by word number). */
  wordRecords(): ReadonlyMap<string, readonly ValRecord[]> {
    if (this.wordMemo !== null && this.wordMemo.state === this.now) return this.wordMemo.records;
    const sides = this.linkSides();
    const groupsAt = new Map<string, string[]>();
    const marksAt = new Map<string, number>();
    for (const g of this.now.segs) for (let w = g.a; w <= g.b; w += 1) {
      const k = `${g.t}:${w}`;
      marksAt.set(k, (marksAt.get(k) ?? 0) + 1);
      if (g.cat !== null) { const l = groupsAt.get(k) ?? []; if (!l.includes(g.cat)) l.push(g.cat); groupsAt.set(k, l); }
    }
    const records = new Map<string, ValRecord[]>();
    for (const text of this.world.texts) {
      const lemmas = this.keysOf(text, 'word');
      const forms = this.keysOf(text, 'form');
      const count = (keys: readonly string[]): Map<string, number> => { const m = new Map<string, number>(); for (const f of keys) m.set(f, (m.get(f) ?? 0) + 1); return m; };
      const byLemma = count(lemmas);
      const byForm = count(forms);
      const out: ValRecord[] = [];
      text.verses.forEach((v) => v.spans.forEach(([x, y], i) => {
        const w = v.start + i;
        const k = `${text.id}:${w}`;
        const groups = groupsAt.get(k) ?? [];
        out.push(makeRecord({
          text: text.id, loc: v.loc, n: i + 1, w, word: v.text.slice(x, y), form: forms[w]!, lemma: lemmas[w]!,
          repeats: byLemma.get(lemmas[w]!) ?? 0, repeatsWritten: byForm.get(forms[w]!) ?? 0,
          groups, group: groups[0] ?? '', marks: marksAt.get(k) ?? 0, links: sides.get(k) ?? []
        }));
      }));
      records.set(text.id, out);
    }
    this.wordMemo = { state: this.now, records };
    return records;
  }

  /** Per word (`t:w`) the links its pieces belong to, from its side: does the other side have the word too (by headword, as written)? */
  private linkSides(): Map<string, ValRecord[]> {
    const out = new Map<string, ValRecord[]>();
    for (const l of this.now.links) {
      const s = this.sides(l);
      if (s === null) continue;
      const [src, tgt] = s;
      const keys = (g: TextSeg) => ({ word: this.forms(g, 'word'), form: this.forms(g, 'form') });
      const ka = keys(src); const kb = keys(tgt);
      const other = (k: { word: string[]; form: string[] }) => ({ word: new Set(k.word), form: new Set(k.form) });
      const oa = other(ka); const ob = other(kb);
      const put = (g: TextSeg, k: { word: string[]; form: string[] }, o: { word: Set<string>; form: Set<string> }, side: string) => {
        k.word.forEach((f, i) => {
          const key = `${g.t}:${g.a + i}`;
          const list = out.get(key) ?? [];
          list.push(makeRecord({ id: l.id, kind: l.kind, n: l.n, side, shared: o.word.has(f) ? 1 : 0, sharedWritten: o.form.has(k.form[i]!) ? 1 : 0 }));
          out.set(key, list);
        });
      };
      put(src, ka, ob, 'source');
      put(tgt, kb, oa, 'target');
    }
    return out;
  }

  /** The record of one word. */
  wordRecordAt(t: string, w: number): ValRecord | null { return this.wordRecords().get(t)?.[w] ?? null; }

  /** The words a rule layer marks (on or not — the switch only shows them). */
  layerWords(id: string): readonly WordHit[] { return this.computed().layers.get(id) ?? []; }
  sharedOf(linkId: string): number { return this.computed().shared.get(linkId) ?? 0; }
  /** A link that should share words and shares none — not wrong: asked to be explained (the kit's `noShared` words). */
  flagged(linkId: string): boolean { return this.computed().flagged.has(linkId); }

  /** Does a word lie in the range a structure is built over? */
  private bound(structure: string): { readonly t: string; readonly a: number; readonly b: number }[] {
    const bind = this.world.bindings.find((b) => b.id === structure);
    const texts = bind === undefined || bind.text === '' ? this.world.texts : this.world.texts.filter((t) => t.id === bind.text);
    return texts.flatMap((t) => { const r = wordsIn(t, bind?.range ?? ''); return r === null ? [] : [{ t: t.id, a: r[0], b: r[1] }]; });
  }

  /** A STRUCTURE'S VALUES: levels, stones, what is on top, whether it mirrors, how much of its range it covers. */
  structureValues(structure: string): Record<string, Val> {
    const kind = this.world.kit.structures.find((s) => s.id === structure);
    const levels = this.now.builds[structure] ?? [];
    const range = this.bound(structure);
    const inRange = range.reduce((n, r) => n + r.b - r.a + 1, 0);
    let covered = 0;
    for (const id of new Set(levels.flat())) {
      const g = this.seg(id);
      if (g === undefined) continue;
      for (const r of range) if (r.t === g.t) covered += Math.max(0, Math.min(g.b, r.b) - Math.max(g.a, r.a) + 1);
    }
    const top = levels[0] ?? [];
    const topTags = new Set<string>();
    for (const id of top) {
      const g = this.seg(id);
      if (g === undefined) continue;
      topTags.add(id);
      if (g.cat !== null) topTags.add(g.cat);
      for (const l of this.now.links) if (l.a === id || l.b === id) topTags.add(l.kind);
    }
    const mirrored = kind?.type === 'concentric' && levels.length >= 2 && this.mirrors(levels, kind.pairLink);
    const out: Record<string, Val> = {
      levels: levels.length, stones: levels.reduce((n, l) => n + l.length, 0), top: [...topTags], mirrored: mirrored ? 1 : 0,
      wordsCovered: covered, wordsInRange: inRange, pairs: levels.slice(1).filter((l) => l.length === 2).length
    };
    for (const r of this.world.kit.readouts.filter((x) => x.of === structure)) {
      const e = compile(r.value, { lists: true });
      const env: Env = Object.assign(newEnv(), out);
      out[r.id] = isExprError(e) ? NaN : toNum(e.run(env));
    }
    return out;
  }

  /**
   * DOES IT MIRROR (concentric): below the top every level is a pair, one stone before the top and one after it in the
   * text, each pair around the one above it, and — when the kit names a kind of link for pairs — the learner said so with
   * such a link.
   */
  private mirrors(levels: readonly (readonly string[])[], pairLink: string): boolean {
    const pos = (id: string): number | null => { const g = this.seg(id); return g === undefined ? null : this.order(g.t) * 1e6 + g.a; };
    const top = levels[0]!.map(pos).filter((p): p is number => p !== null);
    if (top.length === 0) return false;
    let lo = Math.min(...top); let hi = Math.max(...top);
    for (const l of levels.slice(1)) {
      if (l.length !== 2) return false;
      const [p, q] = l.map(pos) as [number | null, number | null];
      if (p === null || q === null) return false;
      const [x, y] = p < q ? [p, q] : [q, p];
      if (!(x < lo && y > hi)) return false;
      lo = x; hi = y;
      if (pairLink !== '' && !this.now.links.some((k) => k.kind === pairLink && ((k.a === l[0] && k.b === l[1]) || (k.a === l[1] && k.b === l[0])))) return false;
    }
    return true;
  }

  /* -- into the expression language ---------------------------------------------------------------------------------------- */

  /** The names a scene with these texts knows (texts, layers, structures). */
  names(): string[] {
    return [...this.world.texts.map((t) => t.id), ...this.world.kit.layers.map((l) => l.id), ...this.world.kit.structures.map((s) => s.id)];
  }

  private segRecord(g: TextSeg): ValRecord {
    const text = this.text(g.t)!;
    const links = this.now.links.filter((l) => l.a === g.id || l.b === g.id);
    const addr = segmentAddress(text, g.a, g.b);
    /* 2026-12-25 — `beside`: pieces of the same group right next to it, which a join makes one with it (kit `split: false`: none) */
    const beside = g.cat === null || !this.world.kit.split ? 0 : this.now.segs.filter((h) => h.id !== g.id && h.t === g.t && h.cat === g.cat && (h.a === g.b + 1 || h.b === g.a - 1)).length;
    return makeRecord({
      id: g.id, text: g.t, loc: addr.loc, cat: g.cat ?? '', group: g.cat ?? '', words: g.b - g.a + 1, note: g.note === '' ? 0 : 1, links: links.length, beside,
      kinds: [...new Set(links.map((l) => l.kind))], first: wordAt(text, g.a), last: wordAt(text, g.b), from: g.a, to: g.b, lemma: this.key(wordAt(text, g.a)),
      fields: makeRecord(g.fields ?? {})
    });
  }

  /** A mark as a record (a tool's `a`, a group's member). */
  markRecord(segId: string): ValRecord | null { const g = this.seg(segId); return g === undefined ? null : this.segRecord(g); }

  /** A link as a record. */
  linkRecord(linkId: string): ValRecord | null {
    const l = this.now.links.find((x) => x.id === linkId);
    return l === undefined ? null : makeRecord({ id: l.id, kind: l.kind, n: l.n, a: l.a, b: l.b, shared: this.sharedOf(l.id), flagged: this.flagged(l.id) ? 1 : 0, noted: (this.seg(l.a)?.note ?? '') !== '' || (this.seg(l.b)?.note ?? '') !== '' ? 1 : 0 });
  }

  /** Words `a`–`b` of a text as a record: the first word's record, with the whole piece (`from`, `to`, `words`, `phrase`, `loc`). */
  rangeRecord(t: string, a: number, b: number): ValRecord | null {
    const text = this.text(t);
    const first = this.wordRecordAt(t, a);
    if (text === undefined || first === null || b < a || b >= text.words) return null;
    if (a === b) return first;
    const words: string[] = [];
    for (let w = a; w <= b && words.length < 60; w += 1) words.push(wordAt(text, w));
    return makeRecord({ ...first.fields, from: a, to: b, words: b - a + 1, phrase: words.join(' '), loc: segmentAddress(text, a, b).loc });
  }

  private wordRecord(h: WordHit): ValRecord {
    const r = this.wordRecordAt(h.t, h.w);
    if (r !== null) return r;
    const text = this.text(h.t)!;
    const v = text.verses[verseOf(text, h.w)]!;
    const word = wordAt(text, h.w);
    return makeRecord({ text: h.t, loc: v.loc, n: h.w - v.start + 1, w: h.w, word, form: wordForm(word), lemma: this.key(word) });
  }

  /** The groups the language knows: the bench's (or the kit's categories), and any group a piece names. */
  groupsKnown(): TextGroupInfo[] {
    const own = this.groupInfo?.() ?? this.world.kit.categories.map((c) => ({ id: c.id, name: c.label, letter: c.letter, kind: '' }));
    const out = [...own];
    for (const g of this.now.segs) if (g.cat !== null && !out.some((x) => x.id === g.cat)) out.push({ id: g.cat, name: g.cat, letter: '', kind: '' });
    return out;
  }

  /** Put the values into a program's names (after every change). */
  publish(env: Env): void {
    for (const t of this.world.texts) env[t.id] = makeRecord({ id: t.id, label: t.label, words: t.words, verses: t.verses.length, segments: this.now.segs.filter((g) => g.t === t.id).length });
    for (const l of this.world.kit.layers) env[l.id] = this.layerWords(l.id).map((h) => this.wordRecord(h));
    for (const s of this.world.kit.structures) env[s.id] = makeRecord(this.structureValues(s.id));
  }

  /** The functions of a text lab: `segments`, `links`, `words`, `stones`, and for groups `members`, `groups`, `alike`. */
  /**
   * The functions of the text's lines. `hidden` (SCREEN §6, 2026-12-24): groups another task uses — `members` and `groups` do not see
   * them (a line "exactly two groups" holds while a third group stands there for another task); `segments` counts every mark in a place,
   * whoever's group it is (a task counting places must not lose a mark because another task's group holds it).
   */
  functions(hidden: ReadonlySet<string> = new Set()): Map<string, KitFunction> {
    const segs = (): readonly TextSeg[] => (hidden.size === 0 ? this.now.segs : this.now.segs.filter((g) => g.cat === null || !hidden.has(g.cat)));
    const textOf = (v: Val | undefined): TextSource | null => {
      const id = typeof v === 'string' ? v : v !== undefined && !isList(v) && typeof v === 'object' ? String((v as ValRecord).fields.id ?? '') : '';
      return this.text(id) ?? null;
    };
    const touching = (t: TextSource | null, range: Val | undefined): ((t: string, a: number, b: number) => boolean) => {
      if (t === null) return () => true;
      const r = typeof range === 'string' && range !== '' ? wordsIn(t, range) : [0, t.words - 1] as [number, number];
      return (id, a, b) => id === t.id && r !== null && a <= r[1] && r[0] <= b;
    };
    const idOf = (v: Val | undefined): string => (typeof v === 'string' ? v : v !== undefined && isRecord(v) ? String(v.fields.id ?? '') : '');
    return new Map<string, KitFunction>([
      ['segments', { min: 0, max: 2, live: true, run: ([t, range]) => { const text = textOf(t); const ok = touching(text, range); return this.now.segs.filter((g) => ok(g.t, g.a, g.b)).map((g) => this.segRecord(g)); } }],
      ['links', { min: 0, max: 1, live: true, run: ([kind]) => this.now.links.filter((l) => typeof kind !== 'string' || kind === '' || l.kind === kind).flatMap((l) => { const r = this.linkRecord(l.id); return r === null ? [] : [r]; }) }],
      ['words', { min: 1, max: 2, live: true, run: ([t, range]) => {
        const text = textOf(t);
        if (text === null) return [];
        const r = typeof range === 'string' && range !== '' ? wordsIn(text, range) : [0, text.words - 1] as [number, number];
        if (r === null) return [];
        const out: ValRecord[] = [];
        for (let w = r[0]; w <= r[1] && out.length < TEXT_LIMITS.words; w += 1) out.push(this.wordRecord({ t: text.id, w }));
        return out;
      } }],
      ['stones', { min: 1, max: 1, live: true, run: ([s]) => { const id = typeof s === 'string' ? s : ''; return (this.now.builds[id] ?? []).flat().flatMap((x) => { const g = this.seg(x); return g === undefined ? [] : [this.segRecord(g)]; }); } }],
      ['members', { min: 1, max: 1, live: true, run: ([g]) => { const id = idOf(g); return segs().filter((x) => x.cat !== null && x.cat === id).map((x) => this.segRecord(x)); } }],
      ['groups', { min: 0, max: 0, live: true, run: () => this.groupsKnown().filter((g) => !hidden.has(g.id)).map((g) => {
        const of = segs().filter((x) => x.cat === g.id);
        return makeRecord({ id: g.id, name: g.name, letter: g.letter, kind: g.kind, members: of.length, words: of.reduce((n, x) => n + x.b - x.a + 1, 0) });
      }) }],
      ['alike', { min: 1, max: 1, live: true, run: ([x]) => {
        if (x === undefined || !isRecord(x)) return [];
        const t = String(x.fields.text ?? '');
        const lemma = String(x.fields.lemma ?? '');
        return (this.wordRecords().get(t) ?? []).filter((r) => r.fields.lemma === lemma);
      } }]
    ]);
  }
}

/** Two pieces of one group made one: from the first word of all to the last; their notes and fields together. */
function joined(base: TextSeg, more: readonly TextSeg[]): TextSeg {
  const all = [base, ...more];
  const notes = all.map((g) => g.note).filter((n, i, xs) => n !== '' && xs.indexOf(n) === i);
  const fields = Object.assign({}, ...more.map((g) => g.fields ?? {}).reverse(), base.fields ?? {}) as Record<string, string>;
  const out: TextSeg = { ...base, a: Math.min(...all.map((g) => g.a)), b: Math.max(...all.map((g) => g.b)), note: notes.join(' ').slice(0, TEXT_LIMITS.note) };
  return Object.keys(fields).length === 0 ? out : { ...out, fields };
}

/** An address (place + words from 1) → the words in the whole text. */
function wordsOfAddress(text: TextSource, loc: string, words: unknown): [number, number] | null {
  const r = wordsIn(text, loc);
  if (r === null) return null;
  if (!Array.isArray(words) || words.length !== 2 || !words.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 1)) return r;
  const [x, y] = words as [number, number];
  const v1 = text.verses[verseOf(text, r[0])]!;
  const v2 = text.verses[verseOf(text, r[1])]!;
  const a = v1.start + x - 1; const b = v2.start + y - 1;
  return x > v1.spans.length || y > v2.spans.length || b < a ? null : [a, b];
}
