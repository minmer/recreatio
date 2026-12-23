/**
 * THE BOARD'S HOST, COMPUTED (2026-12-23) — what `TaflaView.tsx` does with a sermon's data, pure (checked by
 * `scripts/app-sermon-board-check.mjs`): the notes „Do poprawki" turned into plan changes (and back), pins, the portrait layout of
 * a phone, the step that follows the recording, the Cogita entries of a point.
 *
 * <code>
 *   "Done" with a plan change (one click, undo takes back only that note and its own change — `undoNote`):
 *     add      with a sentence    a new point after its point (one level deeper, after the points already under it) with the
 *                                 sentence; it joins its point's group
 *     unsaid   always             a new point with the sentence (else the note's words): after `after` on its level, or under
 *                                 its point like `add`
 *     unclear  with a sentence    the sentence appended to the point's words (a point of a building block: a new point instead,
 *                                 the block is never changed from a sermon)
 *     image    with a sentence    the point's words replaced by the sentence (not for a point of a building block)
 *     order    with `after`       the point (with the points under it) moved after `after` (and its points), on `after`'s level;
 *                                 in the groups it moves to `after`'s group
 *     slip     never              one delivery went wrong; the plan is right
 *   Without what a change needs, "done" only marks the note. Acting on a note checks it (`proposed` goes).
 *
 *   pins      stored in the units of the landscape board (1600 × 1000); a phone draws the board square (1000 × 1000) and
 *             takes the pins at the same place relative to the board; pins are moved only on the landscape board
 * </code>
 */

import { entryTitle, itemsOf, num, str, type EntryData, type LibEntry, type Lookup } from '../../../library/libraryKinds';
import { parseMarkup, walkBlocks } from '../../../library/libraryMarkup';
import { mergeBoard, notesOf, readBoard, type ImproveNote } from '../boardData';
import { pointAt, stretchesOf, type Stretch } from '../stretch';
import { drawingOf, type Drawing } from '../../../pages/motion/drawing';
import { wayOf, type BoardScene } from './boardScene';

type Raw = Record<string, unknown>;
type Pins = Readonly<Record<string, { readonly x: number; readonly y: number }>>;

/* -- Notes → plan changes ------------------------------------------------------------------------------------------------ */

export type NoteChange = 'point' | 'append' | 'replace' | 'move';
export type NoteState = 'open' | 'done' | 'dropped';

const depthOfItem = (item: Raw): number => Math.max(0, Math.min(2, Math.round(num(item, 'depth') ?? 0)));
const idOfItem = (item: Raw): string => str(item, 'id').trim();
/** The point of the sermon's own plan a point id stands on: `z5/t3` → `z5` (the include point). */
export const ownAnchor = (point: string): string => point.split('/')[0] ?? point;
const inBlock = (point: string): boolean => point.includes('/');

/** The index after the last point under the one at `i` (exclusive). */
function subtreeEnd(plan: readonly Raw[], i: number): number {
  const d = depthOfItem(plan[i]!);
  let j = i + 1;
  while (j < plan.length && depthOfItem(plan[j]!) > d) j += 1;
  return j;
}

/** What "done" changes in the plan for this note, or `null` (only the note is marked). */
export function noteChangeOf(note: ImproveNote, data: EntryData): NoteChange | null {
  const plan = itemsOf(data, 'plan');
  const has = (id: string): boolean => id !== '' && plan.some((p) => idOfItem(p) === id);
  if (!has(ownAnchor(note.point))) return null;
  const sentence = note.sentence.trim();
  switch (note.kind) {
    case 'add': return sentence === '' ? null : 'point';
    case 'unsaid': return sentence === '' && note.text.trim() === '' ? null : 'point';
    case 'unclear': return sentence === '' ? null : inBlock(note.point) ? 'point' : 'append';
    case 'image': return sentence === '' || inBlock(note.point) ? null : 'replace';
    case 'order': {
      if (inBlock(note.point) || note.after === '' || note.after === note.point || !has(ownAnchor(note.after))) return null;
      const i = plan.findIndex((p) => idOfItem(p) === note.point);
      const end = subtreeEnd(plan, i);
      const target = plan.findIndex((p) => idOfItem(p) === ownAnchor(note.after));
      return target >= i && target < end ? null : 'move';
    }
    default: return null;
  }
}

/** A new point id next to its anchor, as the owner names them: `z4` → `z4b` when `z4a` is taken; beside `z3a` → `z3b`. */
export function nextPointId(anchor: string, taken: (id: string) => boolean): string {
  const base = ownAnchor(anchor).replace(/[^\p{L}\p{N}_-]/gu, '').replace(/(\d)[a-z]$/, '$1') || 'p';
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') if (!taken(`${base}${letter}`)) return `${base}${letter}`;
  for (let n = 2; n < 1000; n += 1) if (!taken(`${base}_${n}`)) return `${base}_${n}`;
  return `${base}_${Date.now().toString(36)}`;
}

const withDepth = (item: Raw, depth: number): Raw => {
  const { depth: _old, ...rest } = item;
  return depth > 0 ? { ...rest, depth } : rest;
};

/**
 * The groups of a board with `ids` taken out of every group and put after the first of `prefer` that stands in a group (the
 * point just before them in the plan, else their anchor) — or kept out when no group has any.
 */
function regroup(board: unknown, ids: readonly string[], prefer: readonly string[]): Raw | undefined {
  if (typeof board !== 'object' || board === null || Array.isArray(board)) return undefined;
  const groups = itemsOf(board as Raw, 'groups');
  if (groups.length === 0) return undefined;
  const moving = new Set(ids);
  const inGroup = (id: string) => groups.findIndex((g) => Array.isArray(g.points) && g.points.includes(id));
  const anchor = prefer.find((id) => id !== '' && !moving.has(id) && inGroup(id) >= 0);
  if (anchor === undefined) return undefined;
  const home = inGroup(anchor);
  const next = groups.map((g, gi) => {
    const points = (Array.isArray(g.points) ? g.points : []).filter((p): p is string => typeof p === 'string' && !moving.has(p));
    if (gi !== home) return { ...g, points };
    const at = points.indexOf(anchor);
    return { ...g, points: [...points.slice(0, at + 1), ...ids, ...points.slice(at + 1)] };
  });
  return { ...(board as Raw), groups: next };
}

export interface NoteResult {
  readonly data: EntryData;
  /** The plan change made (`null`: only the note's state). */
  readonly change: NoteChange | null;
  /** A new point's id (`point`). */
  readonly added: string | null;
}

/**
 * A NOTE ACTED ON: its new state (and checked — `proposed` goes); with `plan` and state `done`, the plan change of its kind
 * (see the top of this file). Returns the whole new data of the text.
 */
export function applyNote(data: EntryData, noteId: string, state: NoteState, plan = true): NoteResult {
  const notes = itemsOf(data, 'improve');
  const raw = notes.find((n, i) => (str(n, 'id') || `i${i + 1}`) === noteId);
  const note = notesOf(data).find((n) => n.id === noteId);
  if (raw === undefined || note === undefined) return { data, change: null, added: null };
  const improve = notes.map((n) => {
    if (n !== raw) return n;
    const { proposed: _p, ...rest } = n;
    return { ...rest, state };
  });
  const out: Raw = { ...data, improve };
  const change = plan && state === 'done' ? noteChangeOf(note, data) : null;
  if (change === null) return { data: out, change: null, added: null };
  const items = itemsOf(data, 'plan').map((p) => ({ ...p }));
  const indexOf = (id: string): number => items.findIndex((p) => idOfItem(p) === id);
  const anchor = ownAnchor(note.point);
  const at = indexOf(anchor);
  let added: string | null = null;
  if (change === 'point') {
    const sibling = note.kind === 'unsaid' && note.after !== '' && indexOf(ownAnchor(note.after)) >= 0;
    const where = sibling ? indexOf(ownAnchor(note.after)) : at;
    const depth = sibling ? depthOfItem(items[where]!) : Math.min(2, depthOfItem(items[where]!) + 1);
    const taken = new Set(items.map(idOfItem));
    added = nextPointId(sibling ? note.after : note.point, (id) => taken.has(id));
    const words = (note.sentence.trim() || note.text.trim()).replace(/\s+/g, ' ');
    const insertAt = subtreeEnd(items, where);
    const prev = idOfItem(items[insertAt - 1]!);
    items.splice(insertAt, 0, withDepth({ id: added, text: words }, depth));
    out.plan = items;
    const grouped = regroup(data.board, [added], [prev, sibling ? note.after : note.point, sibling ? ownAnchor(note.after) : anchor]);
    if (grouped !== undefined) out.board = grouped;
  } else if (change === 'append') {
    items[at] = { ...items[at]!, text: `${str(items[at]!, 'text').trimEnd()} ${note.sentence.trim()}`.trim() };
    out.plan = items;
  } else if (change === 'replace') {
    items[at] = { ...items[at]!, text: note.sentence.trim() };
    out.plan = items;
  } else {
    const end = subtreeEnd(items, at);
    const moving = items.splice(at, end - at);
    const target = indexOf(ownAnchor(note.after));
    const shift = depthOfItem(items[target]!) - depthOfItem(moving[0]!);
    const insertAt = subtreeEnd(items, target);
    const prev = idOfItem(items[insertAt - 1]!);
    items.splice(insertAt, 0, ...moving.map((p) => withDepth(p, Math.max(0, Math.min(2, depthOfItem(p) + shift)))));
    out.plan = items;
    const grouped = regroup(data.board, moving.map(idOfItem), [prev, note.after, ownAnchor(note.after)]);
    if (grouped !== undefined) out.board = grouped;
  }
  return { data: out, change, added };
}

const isBoard = (x: unknown): x is Raw => typeof x === 'object' && x !== null && !Array.isArray(x);
const noteKey = (n: Raw, i: number): string => str(n, 'id') || `i${i + 1}`;
const groupsOf = (data: EntryData): unknown => (isBoard(data.board) ? data.board.groups : undefined);
const same = (x: unknown, y: unknown): boolean => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);

/**
 * UNDO of ONE note acted on (`done` = what `applyNote` gave, `before` = the data it was applied to), on the data as it is NOW:
 * only that note goes back to what it was, and only its plan change is taken back — a new point is taken out (plan and groups),
 * appended / replaced words go back while the point still says what the change made it say, a move goes back while plan and
 * groups are still as the move left them. Everything done since stays. `null`: the change cannot be taken back any more (the
 * point was edited since, or the plan moved on after a move).
 */
export function undoNote(current: EntryData, before: EntryData, done: NoteResult, noteId: string): EntryData | null {
  const out: Raw = { ...current };
  const was = itemsOf(before, 'improve').find((n, i) => noteKey(n, i) === noteId);
  if (was !== undefined) {
    const now = itemsOf(current, 'improve');
    out.improve = now.some((n, i) => noteKey(n, i) === noteId) ? now.map((n, i) => (noteKey(n, i) === noteId ? was : n)) : [...now, was];
  }
  if (done.change === null) return out;
  const plan = itemsOf(current, 'plan');
  if (done.change === 'point') {
    const added = done.added;
    if (added === null) return out;
    out.plan = plan.filter((p) => idOfItem(p) !== added);
    if (isBoard(current.board) && Array.isArray(current.board.groups)) {
      out.board = { ...current.board, groups: itemsOf(current.board, 'groups').map((g) => ({ ...g, points: (Array.isArray(g.points) ? g.points : []).filter((p) => p !== added) })) };
    }
    return out;
  }
  if (done.change === 'append' || done.change === 'replace') {
    const note = notesOf(before).find((n) => n.id === noteId);
    if (note === undefined) return null;
    const id = ownAnchor(note.point);
    const made = itemsOf(done.data, 'plan').find((p) => idOfItem(p) === id);
    const old = itemsOf(before, 'plan').find((p) => idOfItem(p) === id);
    const at = plan.findIndex((p) => idOfItem(p) === id);
    if (made === undefined || old === undefined || at < 0 || str(plan[at]!, 'text') !== str(made, 'text')) return null;
    out.plan = plan.map((p, i) => (i === at ? { ...p, text: str(old, 'text') } : p));
    return out;
  }
  /* a move: only while nothing in the plan or the groups changed since */
  if (!same(current.plan, done.data.plan) || !same(groupsOf(current), groupsOf(done.data))) return null;
  if (before.plan === undefined) delete out.plan; else out.plan = before.plan;
  if (isBoard(current.board)) {
    const board: Raw = { ...current.board };
    const groups = groupsOf(before);
    if (groups === undefined) delete board.groups; else board.groups = groups;
    out.board = board;
  }
  return out;
}

/** A new note of the author at a point (private, open). */
export function addNote(data: EntryData, note: { readonly kind: string; readonly point: string; readonly text: string; readonly sentence?: string }): EntryData {
  const notes = itemsOf(data, 'improve');
  const taken = new Set(notesOf(data).map((n) => n.id));
  let n = notes.length + 1;
  while (taken.has(`i${n}`)) n += 1;
  const item: Raw = { id: `i${n}`, kind: note.kind, point: note.point, text: note.text.trim(), state: 'open', public: 'no' };
  if ((note.sentence ?? '').trim() !== '') item.sentence = note.sentence!.trim();
  return { ...data, improve: [...notes, item] };
}

/** A note shown to readers or kept private. */
export function notePublic(data: EntryData, noteId: string, shown: boolean): EntryData {
  return { ...data, improve: itemsOf(data, 'improve').map((n, i) => ((str(n, 'id') || `i${i + 1}`) === noteId ? { ...n, public: shown ? 'yes' : 'no' } : n)) };
}

/* -- Pins ------------------------------------------------------------------------------------------------------------------ */

export const LANDSCAPE: readonly [number, number] = [1600, 1000];
export const PHONE: readonly [number, number] = [1000, 1000];

/** The data with these pins over the board's (`null`: every pin taken away — the generated layout again). */
export function withPins(data: EntryData, pins: Pins | null): EntryData {
  const board = mergeBoard(data.board, { pins: pins === null ? null : { ...pins } });
  const out: Raw = { ...data };
  if (board === undefined) delete out.board; else out.board = board;
  return out;
}

/** Pins of the landscape board placed on a board of another size, at the same place relative to the board. */
export function pinsIn(size: readonly [number, number], pins: Pins): Record<string, { x: number; y: number }> {
  const out: Record<string, { x: number; y: number }> = {};
  for (const [id, p] of Object.entries(pins)) out[id] = { x: Math.round((p.x * size[0]) / LANDSCAPE[0] * 10) / 10, y: Math.round((p.y * size[1]) / LANDSCAPE[1] * 10) / 10 };
  return out;
}

/** The scene's identity without the places of things: a dragged card does not rebuild the board (`gen` does, on purpose). */
export function placeFreeIdentity(scene: BoardScene, gen: number): string {
  const world = (scene.doc.world ?? {}) as Raw;
  const things = Array.isArray(world.things) ? (world.things as Raw[]).map(({ x: _x, y: _y, ...rest }) => rest) : [];
  const words = JSON.stringify({ ...scene.doc, world: { ...world, things } });
  let h = 2166136261;
  for (let i = 0; i < words.length; i += 1) h = Math.imul(h ^ words.charCodeAt(i), 16777619) >>> 0;
  return `tafla:${h.toString(36)}:${gen}`;
}

/* -- Own ways -------------------------------------------------------------------------------------------------------------- */

/** The data with a new own way (`board.ways`); returns its id too. */
export function addWay(data: EntryData, name: string, points: readonly string[]): { readonly data: EntryData; readonly id: string } {
  const ways = readBoard(data).ways;
  let n = ways.length + 1;
  while (ways.some((w) => w.id === `w${n}`)) n += 1;
  const id = `w${n}`;
  const board = mergeBoard(data.board, { ways: [{ id, name: name.trim(), points: [...points] }] });
  return { data: { ...data, board }, id };
}

/** The stored record of an own way (to put it back after a delete), or `null`. */
export function wayItem(data: EntryData, id: string): Raw | null {
  return isBoard(data.board) ? itemsOf(data.board, 'ways').find((w) => str(w, 'id') === id) ?? null : null;
}

/** An own way put back (an undo of its delete); the other ways as they are now. */
export function restoreWay(data: EntryData, way: Raw): EntryData {
  const board: Raw = isBoard(data.board) ? data.board : {};
  const ways = itemsOf(board, 'ways').filter((w) => str(w, 'id') !== str(way, 'id'));
  return { ...data, board: { ...board, ways: [...ways, way] } };
}

export function removeWay(data: EntryData, id: string): EntryData {
  const board = data.board;
  if (typeof board !== 'object' || board === null || Array.isArray(board)) return data;
  return { ...data, board: { ...(board as Raw), ways: itemsOf(board as Raw, 'ways').filter((w) => str(w, 'id') !== id) } };
}

/* -- The text the scene is drawn from ------------------------------------------------------------------------------------- */

/** The own way the open notes make (a click on a note flies there): `board.ways` id, never stored. */
export const NOTES_WAY = '_notes';

/**
 * The text as the board draws it now: the notes of the chosen kinds only (and closed ones only with `closed`), and with
 * `notesWay` a way through them (stations: the note things `note:<id>`).
 */
export function sceneText(text: LibEntry, opts: { readonly kinds: ReadonlySet<string> | null; readonly closed: boolean; readonly notesWay: string | null }): LibEntry {
  const notes = notesOf(text.data);
  const keep = new Set(notes.filter((n) => (opts.kinds === null || opts.kinds.has(n.kind)) && (opts.closed || n.state === 'open')).map((n) => n.id));
  const improve = itemsOf(text.data, 'improve').filter((n, i) => keep.has(str(n, 'id') || `i${i + 1}`));
  const data: Raw = { ...text.data, improve };
  if (opts.notesWay !== null) {
    const ids = notes.filter((n) => keep.has(n.id)).map((n) => `note:${n.id}`);
    if (ids.length > 0) data.board = mergeBoard(text.data.board, { ways: [{ id: NOTES_WAY, name: opts.notesWay, points: ids }] });
  }
  return { ...text, data };
}

/**
 * The drawing with the notes seen from the whole view on (their sign; their words from the middle level as the kit says): the
 * layer „Do poprawki" is switched on to be seen. Uses only the scene format's `appear` of a thing.
 */
export function notesSeen(scene: BoardScene): Drawing {
  const world = (scene.doc.world ?? {}) as Raw;
  const things = Array.isArray(world.things) ? (world.things as Raw[]) : [];
  if (!things.some((th) => th.kind === 'note')) return scene.drawing;
  return drawingOf({ ...scene.doc, world: { ...world, things: things.map((th) => (th.kind === 'note' ? { ...th, appear: 'far' } : th)) } });
}

/* -- Following the recording ------------------------------------------------------------------------------------------------ */

/** The stations of a delivery's way on this board: its stretches in spoken order whose point stands on the board. */
export const stationsOf = (scene: BoardScene, delivery: LibEntry): Stretch[] =>
  stretchesOf(delivery.data).filter((s) => scene.thingOf[s.point] !== undefined);

/** Where the board stands while a delivery's recording is at `seconds`: its way, the point spoken, the station's index. */
export function followAt(scene: BoardScene, delivery: LibEntry, seconds: number): { readonly way: string; readonly point: string; readonly index: number } | null {
  const way = wayOf(scene, 'delivery', delivery.id);
  if (way === undefined) return null;
  const stations = stationsOf(scene, delivery);
  const now = pointAt(stations, seconds);
  if (now === null) return null;
  return { way: way.id, point: now.point, index: stations.indexOf(now) };
}

/* -- What a point links to ----------------------------------------------------------------------------------------------- */

export interface PointEntry {
  /** The token as written (an id, `@key`, or `@@base:@key`). */
  readonly key: string;
  readonly entry: LibEntry | null;
  readonly title: string;
}

/** The entries a point's words link to with `[[words|@entry]]` (Cogita entries, mostly), each once, in order. */
export function pointEntries(markup: string, look: Lookup): PointEntry[] {
  const keys: { key: string; words: string }[] = [];
  const wordsOf = (c: readonly unknown[]): string => c.map((x) => (typeof x === 'object' && x !== null && (x as Raw).t === 'text' ? String((x as Raw).v) : '')).join('').trim();
  walkBlocks(parseMarkup(markup), () => undefined, (i) => { if (i.t === 'ref' && !keys.some((k) => k.key === i.key)) keys.push({ key: i.key, words: wordsOf(i.c) }); });
  return keys.map(({ key, words }) => {
    const bare = key.replace(/^@/, '');
    const entry = key.startsWith('@@') ? undefined : look.get(bare) ?? look.byKey(bare);
    return { key, entry: entry ?? null, title: entry === undefined ? words || bare : look.title?.(entry) ?? entryTitle(entry, look) };
  });
}
