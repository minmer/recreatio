/**
 * THE SCENE OF A SERMON, GENERATED (2026-12-23) — the board (Tafla) is never stored as a drawing: it is made from the plan
 * (`blocks.ts` `flatPlan`, building blocks opened) and what the author said about it (`boardData.ts` `readBoard`: core, groups,
 * links, pins, own ways) every time it is shown. Pure — no React, no store.
 *
 * <code>
 *   core      in the middle (`board.core`, else the summary, else the title)
 *   groups    islands on the first ring (`board.groups`; a point in none goes to „Inne"; no board: every point of depth 0 is
 *             an island and the points under it lie on it)
 *   points    on the second ring, by their kind (thought, quote, example, question, application, block); far away an icon, at
 *             the middle level their `short` words, near the whole point; a quotation's reference („Oz 6,6") as the second line
 *   links     `board.links` by their kind (returns, leads, contrasts, answers, illustrates); every card names its home (`data.home`: group, point, core) — the rings, without connections
 *   ways      the plan, each delivery in spoken order (its minutes at the stations; what it left out faded, what it said briefly
 *             at half strength), the article (order of the `{point=…}` markers in the body), own ways (`board.ways`)
 *   pins      `board.pins`, and over them the host's own (`opts.pins`, not saved yet) — by point id, group id or `core`
 * </code>
 *
 * HOW TO USE (a board, e.g. `TaflaView.tsx`):
 * <code>
 *   const scene = useMemo(() => sermonScene(text, look, { author, pins }), [text, look, author, pins]);
 *   <LiveDrawing drawing={scene.drawing} identity={scene.identity} roam bare locked={!author}
 *     ways={[scene.ways[0].id, scene.ways[1].id]}            // at most two: A and B (compare)
 *     play={playing}  step={step}  onStep={setStep}             // a way as steps: the camera flies station to station
 *     tones={tonesFor(scene, { z5: 'chosen', z6: 'dim' })}      // classes is-tone-<word> per POINT id
 *     onThing={(id) => onPoint(id === null ? null : scene.pointOf[id] ?? null)}
 *     onPin={(id, at) => keepPin(scene.pointOf[id], at)}        // store under board.pins[<point id>]
 *     onStation={(way, i) => …} />
 * </code>
 * Thing ids are not point ids (`z5/t3` is no id of a scene): always translate with `thingOf` / `pointOf`. The scene's units
 * are those of `opts.size` (default 1600 × 1000); a pin is kept in them.
 *
 * `structureScene` does the same for a structure (retreat, roraty, series): its nodes as islands, its sermons on them.
 */

import { t } from '../../../core/i18n';
import { str, type LibEntry, type Lookup } from '../../../library/libraryKinds';
import { plainText } from '../../../library/libraryMarkup';
import { drawingOf, type Drawing } from '../../../pages/motion/drawing';
import { layoutScene, type LayoutEdge, type LayoutNode } from '../../../pages/motion/scene/layout';
import sermonKit from '../../../pages/motion/scene/kits/sermon.json';
import { LIVE_LIMITS } from '../../../pages/motion/liveModel';
import { timeText } from '../../sermon';
import { allNodes, type WorkModel, type WorkNode } from '../../work/workModel';
import { flatPlan, type FlatPoint } from '../blocks';
import { notesOf, readBoard } from '../boardData';
import { articleChunks } from '../page/pageModel';
import { sermonDeliveries } from '../sermonModel';
import { stretchesOf } from '../stretch';

/** The kit every generated board stands on (`pages/motion/scene/kits/sermon.json`). */
export const BOARD_KIT = 'sermon';

export interface BoardSceneOpts {
  /** The author may move things (pins); readers only look and tap. Default `false`. */
  readonly author?: boolean;
  /** Pins not saved yet, over `board.pins` — by point id, group id or `core`. */
  readonly pins?: Readonly<Record<string, { readonly x: number; readonly y: number }>> | null;
  /** The author's own view: private notes too, also where moving cards is off (a phone). Default: `author`. */
  readonly ownNotes?: boolean;
  /** The notes „Do poprawki" as things beside their points: none (default), only open ones, all — of those only the public ones unless `ownNotes` / `author`. */
  readonly notes?: 'none' | 'open' | 'all';
  /** Its deliveries (default: `sermonDeliveries(text, look)`, in that order). */
  readonly deliveries?: readonly LibEntry[];
  /** The scene's size in its units (default 1600 × 1000). */
  readonly size?: readonly [number, number];
  /** A picture behind the whole board, faded. */
  readonly background?: { readonly src: string; readonly opacity?: number } | null;
  /** The ways drawn when the host chooses none (way ids). Default: none. */
  readonly on?: readonly string[];
}

export type BoardWayKind = 'plan' | 'delivery' | 'article' | 'own' | 'order';

export interface BoardSceneWay {
  /** The way's id in the scene (`world.ways`): give it to LiveDrawing `ways` / `play`. */
  readonly id: string;
  readonly name: string;
  readonly kind: BoardWayKind;
  /** A delivery's entry id (kind `delivery`), an own way's id (kind `own`). */
  readonly of: string | null;
  /** The stations as point ids (a delivery: spoken order). */
  readonly points: readonly string[];
}

export interface BoardScene {
  /** The drawing as a document (`size`, `elements`, `world` with `kits: ["sermon"]`) — what a page or a check takes. */
  readonly doc: Record<string, unknown>;
  /** The same, read: give it to LiveDrawing. */
  readonly drawing: Drawing;
  /** Changes when the scene changes (LiveDrawing `identity`). */
  readonly identity: string;
  /** Point id (or group id, `core`) → thing id. */
  readonly thingOf: Readonly<Record<string, string>>;
  /** Thing id → point id (or group id, `core`). */
  readonly pointOf: Readonly<Record<string, string>>;
  readonly ways: readonly BoardSceneWay[];
  /** The ids of the groups' things, in order. */
  readonly groups: readonly string[];
}

/* -- small pieces ------------------------------------------------------------------------------------------------------- */

const ID = /^[\p{L}_][\p{L}\p{N}_-]{0,31}$/u;
const KINDS_OF_POINT: ReadonlySet<string> = new Set(['thought', 'quote', 'example', 'question', 'application', 'block']);
const LINK_KINDS: ReadonlySet<string> = new Set(['returns', 'leads', 'contrasts', 'answers', 'illustrates']);
/* things: the world's own limit (cards and connections together, the backdrop too) */
const LIMIT = { things: LIVE_LIMITS.things, text: 120, level: 400, sub: 60, label: 40, say: 300, ways: 12 } as const;

/** Ids of a scene from any words: unique, at most 32 characters, starting with a letter or `_`. */
function idMaker(): (want: string, prefix: string) => string {
  const used = new Set<string>();
  return (want, prefix) => {
    let base = want.normalize('NFC').replace(/[^\p{L}\p{N}_-]/gu, '_');
    if (!/^[\p{L}_]/u.test(base)) base = `${prefix}${base}`;
    base = base.slice(0, 28) || prefix;
    let id = base;
    for (let n = 2; used.has(id) || !ID.test(id); n += 1) id = `${base.slice(0, 26)}_${n}`;
    used.add(id);
    return id;
  };
}

const cut = (words: string, max: number): string => {
  const one = words.replace(/\s+/g, ' ').trim();
  return one.length <= max ? one : `${one.slice(0, max - 1).trimEnd()}…`;
};
const firstWords = (words: string, n: number): string => {
  const all = words.replace(/\s+/g, ' ').trim().split(' ').filter((w) => w !== '');
  return all.length <= n ? all.join(' ') : `${all.slice(0, n).join(' ')}…`;
};
const plain = (markup: string): string => plainText(markup, false).replace(/\s+/g, ' ').trim();

/** A quotation's reference at its end, in brackets with a number in it: „Miłości chcę (Oz 6,6)" → [„Miłości chcę", „Oz 6,6"]. */
export function quoteRef(words: string): readonly [string, string] {
  const m = /\s*\(([^()]*\d[^()]*)\)\s*$/.exec(words);
  return m === null ? [words, ''] : [words.slice(0, m.index).trim(), m[1]!.trim()];
}

/** FNV-1a of a text (a short identity). */
function hashOf(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
}

type KitKind = { readonly name: string; readonly look?: { readonly em?: readonly number[] } };
const EM: ReadonlyMap<string, readonly [number, number]> = new Map(
  ((sermonKit as { kinds: readonly KitKind[] }).kinds).flatMap((k) => (Array.isArray(k.look?.em) && k.look!.em!.length === 2 ? [[k.name, [k.look!.em![0]!, k.look!.em![1]!] as const]] : []))
);

/** A thing of the board before it becomes JSON. */
interface Item {
  readonly id: string;
  readonly kind: string;
  readonly text: string;
  readonly levels?: Readonly<Partial<Record<'far' | 'middle' | 'near', string>>>;
  readonly sub?: string;
  readonly data?: Readonly<Record<string, string>>;
  readonly pin?: { readonly x: number; readonly y: number };
  readonly a?: string;
  readonly b?: string;
}

interface Built {
  readonly items: Item[];
  readonly ways: { readonly spec: Record<string, unknown>; readonly way: BoardSceneWay }[];
  readonly thingOf: Record<string, string>;
  readonly alt: string;
  readonly background: BoardSceneOpts['background'];
  readonly author: boolean;
  readonly size: readonly [number, number];
}

/**
 * The words of the scene at the whole view and the gap between its boxes: the radial layout is measured once at full size, and
 * the scene's words made small enough that everything stands inside its frame (the layout scales with them).
 */
function fitScale(items: readonly Item[], size: readonly [number, number]): { readonly words: number; readonly gap: number } {
  const [W, H] = size;
  const fs = 11.5 * (W / 330);
  const els = items.filter((it) => it.a === undefined);
  const nodes: LayoutNode[] = els.map((it, i) => {
    const em = EM.get(it.kind) ?? [12, 3.8];
    const node: LayoutNode = { id: it.id, w: em[0] * fs, h: em[1] * fs, order: i };
    if (it.data?.role === 'centre') node.role = 'centre';
    return node;
  });
  const ids = new Set(els.map((it) => it.id));
  const edges: LayoutEdge[] = items.filter((it) => it.a !== undefined && it.b !== undefined).map((it) => ({ id: it.id, a: it.a!, b: it.b! }));
  /* `data.home`: the unseen connection to what a thing stands beside (as `run.ts` places it) */
  for (const it of els) { const home = it.data?.home; if (home !== undefined && home !== it.id && ids.has(home)) edges.push({ id: `~home:${it.id}`, a: home, b: it.id }); }
  const gap = fs * 0.7;
  const box = { x: 0, y: 0, w: W, h: H };
  const laid = layoutScene({ kind: 'radial', box, gap }, nodes, edges);
  let ex = 1;
  let ey = 1;
  for (const n of nodes) {
    const p = laid.at[n.id];
    if (p === undefined) continue;
    ex = Math.max(ex, Math.abs(p.x - W / 2) + (n.w ?? 0) / 2);
    ey = Math.max(ey, Math.abs(p.y - H / 2) + (n.h ?? 0) / 2);
  }
  const pad = 16 * (W / 330);
  const words = Math.max(0.03, Math.min(1, (W / 2 - pad) / ex, (H / 2 - pad) / ey));
  return { words: Math.floor(words * 1000) / 1000, gap: gap * words };
}

/**
 * The zoom levels for words of this size. The zoom counts as on a screen where the whole board is 330 px wide (the app
 * multiplies by the shown width / 330): the short words from about 8 px of card text (a desktop shows them at the whole view), the whole points from about 12.5 px.
 */
const zoomFor = (words: number) => {
  const middle = Math.max(1.25, Math.min(20, 0.7 / words));
  const near = Math.max(middle * 1.3, Math.min(40, 1.1 / words));
  return { middle: Math.round(middle * 100) / 100, near: Math.round(near * 100) / 100, words };
};

/** Every card with a home gets it as `data.home` (in place). */
function homed(items: Item[], homes: ReadonlyMap<string, string>): void {
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i]!;
    const home = homes.get(it.id);
    if (home !== undefined && it.a === undefined) items[i] = { ...it, data: { ...(it.data ?? {}), home } };
  }
}

/** The built board as a drawing. */
function sceneOf(b: Built, on: readonly string[]): BoardScene {
  /*
   * The world holds at most LIMIT.things things, connections included: first the cards (core, groups, points, notes — in that
   * order), then the connections between cards that are kept. A thing stands beside its home through `data.home`, which costs nothing.
   */
  const backdrop = b.background != null && b.background.src.trim() !== '';
  const room = LIMIT.things - (backdrop ? 1 : 0);
  const cards = b.items.filter((it) => it.a === undefined).slice(0, room);
  const cardIds = new Set(cards.map((it) => it.id));
  const links = b.items.filter((it) => it.a !== undefined && cardIds.has(it.a) && cardIds.has(it.b ?? '')).slice(0, room - cards.length);
  const chosen = [...cards, ...links];
  const { words, gap } = fitScale(chosen, b.size);
  const things = chosen.map((it) => {
    const one: Record<string, unknown> = { id: it.id, kind: it.kind, text: cut(it.text, LIMIT.text) };
    if (it.a !== undefined) { one.a = it.a; one.b = it.b; }
    if (it.levels !== undefined) one.levels = it.levels;
    if (it.sub !== undefined && it.sub !== '') one.sub = cut(it.sub, LIMIT.sub);
    if (it.data !== undefined) one.data = it.data;
    if (it.pin !== undefined) { one.x = Math.round(it.pin.x * 10) / 10; one.y = Math.round(it.pin.y * 10) / 10; }
    return one;
  });
  if (backdrop) {
    things.unshift({ id: '_backdrop', kind: 'picture', text: '', src: b.background!.src.trim(), background: true, opacity: Math.max(0, Math.min(1, b.background!.opacity ?? 0.18)) });
  }
  const kept = new Set(things.map((x) => String(x.id)));
  const zoom = zoomFor(words);
  /* a way played stops near enough to read the whole point */
  const wayZoom = Math.round(Math.min(40, Math.max(3, zoom.near * 1.1)) * 100) / 100;
  /* a way's stations: only kept things — the host's way (point ids) and the drawn one (thing ids) stay the same length, step for step */
  const keptPoint = (p: string): boolean => kept.has(b.thingOf[p] ?? '');
  const hostWays = b.ways.slice(0, LIMIT.ways).map((w) => ({ ...w.way, points: w.way.points.filter(keptPoint) })).filter((w) => w.points.length > 0);
  const ways = hostWays.map((w): Record<string, unknown> => ({
    ...b.ways.find((x) => x.way.id === w.id)!.spec, zoom: wayZoom, points: w.points.map((p) => b.thingOf[p]!), on: on.includes(w.id)
  }));
  const doc: Record<string, unknown> = {
    size: [b.size[0], b.size[1]],
    alt: b.alt,
    elements: [{ type: 'world' }],
    world: {
      kits: [BOARD_KIT],
      space: { kind: 'radial', gap: Math.round(gap * 10) / 10 },
      zoom,
      roam: true,
      allow: { add: false, remove: false, copy: false, edit: false, drag: b.author, connect: false },
      ways,
      things
    }
  };
  const thingOf: Record<string, string> = {};
  const pointOf: Record<string, string> = {};
  for (const [point, id] of Object.entries(b.thingOf)) if (kept.has(id)) { thingOf[point] = id; pointOf[id] = point; }
  return {
    doc,
    drawing: drawingOf(doc),
    identity: `board:${hashOf(JSON.stringify(doc))}`,
    thingOf,
    pointOf,
    ways: hostWays,
    groups: b.items.filter((it) => it.kind === 'group' && kept.has(it.id)).map((it) => it.id)
  };
}

/* -- a sermon ---------------------------------------------------------------------------------------------------------- */

/** The thing of one point: its kind, words per zoom level, a quotation's reference under it. */
function pointItem(p: FlatPoint, id: string, pin: { x: number; y: number } | undefined): Item {
  const words = plain(p.text);
  const [said, ref] = p.kind === 'quote' ? quoteRef(words) : [words, ''];
  const short = p.short.trim() !== '' ? p.short.trim() : firstWords(said, 4);
  return {
    id, kind: KINDS_OF_POINT.has(p.kind) ? p.kind : 'thought', text: cut(short || said, LIMIT.text),
    levels: { far: '', middle: cut(short, LIMIT.level), near: cut(said, LIMIT.level) },
    ...(ref === '' ? {} : { sub: ref }),
    data: { point: cut(p.id, 120) },
    ...(pin === undefined ? {} : { pin })
  };
}

/**
 * THE BOARD OF A SERMON as a drawing for `LiveDrawing` (see the top of this file). A sermon without a board gets one from its
 * plan: the points of depth 0 as islands, the deeper ones on them.
 */
export function sermonScene(text: LibEntry, look: Lookup, opts: BoardSceneOpts = {}): BoardScene {
  const board = readBoard(text.data);
  const pins = { ...board.pins, ...(opts.pins ?? {}) };
  const points = flatPlan(text, look);
  const known = new Map(points.map((p) => [p.id, p]));
  const make = idMaker();
  const thingOf: Record<string, string> = {};
  const items: Item[] = [];
  const title = str(text.data, 'title').trim();
  /* the core */
  const coreWords = board.core || str(text.data, 'summary').trim() || title || t('sceneBoard.core');
  const core = make('core', 'c_');
  thingOf.core = core;
  items.push({ id: core, kind: 'core', text: cut(coreWords, LIMIT.text), levels: { far: cut(coreWords, LIMIT.level), middle: cut(coreWords, LIMIT.level), near: cut(coreWords, LIMIT.level) }, data: { role: 'centre' }, ...(pins.core === undefined ? {} : { pin: pins.core }) });
  /* the groups: the author's, else the points of depth 0 */
  const groupOf = new Map<string, string>();
  const groupItems: Item[] = [];
  const pointItems: Item[] = [];
  const addGroup = (key: string, words: string): string => {
    const id = make(`grp_${key}`, 'grp_');
    thingOf[key] = id;
    const label = cut(words, LIMIT.level);
    groupItems.push({ id, kind: 'group', text: cut(words, LIMIT.text), levels: { far: label, middle: label, near: label }, data: { group: cut(key, 120) }, ...(pins[key] === undefined ? {} : { pin: pins[key] }) });
    return id;
  };
  const hasBoard = board.groups.length > 0;
  const deep = points.some((p) => p.depth > 0);
  if (hasBoard) {
    for (const g of board.groups) {
      const mine = g.points.filter((id) => known.has(id) && !groupOf.has(id));
      if (mine.length === 0 && g.title === '') continue;
      const id = addGroup(g.id, g.title || g.id);
      for (const p of mine) groupOf.set(p, id);
    }
    if (points.some((p) => !groupOf.has(p.id))) {
      const other = addGroup('_other', t('sceneBoard.other'));
      for (const p of points) if (!groupOf.has(p.id)) groupOf.set(p.id, other);
    }
  }
  /* the points (no board, a plan with depths: a point of depth 0 is the island of the points under it) */
  let island: string | null = null;
  for (const p of points) {
    if (!hasBoard && deep && p.depth === 0) {
      const id = make(p.id, 'p_');
      thingOf[p.id] = id;
      const words = plain(p.text);
      const label = cut(p.short.trim() || firstWords(words, 6), LIMIT.level);
      groupItems.push({ id, kind: 'group', text: cut(label, LIMIT.text), levels: { far: label, middle: label, near: cut(words, LIMIT.level) }, data: { point: cut(p.id, 120) }, ...(pins[p.id] === undefined ? {} : { pin: pins[p.id] }) });
      island = id;
      continue;
    }
    const id = make(p.id, 'p_');
    thingOf[p.id] = id;
    pointItems.push(pointItem(p, id, pins[p.id]));
    const home = hasBoard ? groupOf.get(p.id) ?? core : !deep ? core : island ?? core;
    groupOf.set(p.id, home);
  }
  items.push(...groupItems, ...pointItems);
  /* the notes „Do poprawki" beside their points */
  const noteItems: Item[] = [];
  if (opts.notes === 'open' || opts.notes === 'all') {
    for (const n of notesOf(text.data)) {
      if (opts.notes === 'open' && n.state !== 'open') continue;
      /* a note is private unless it is public: only the author sees the others */
      if ((opts.ownNotes ?? opts.author) !== true && !n.public) continue;
      const id = make(`note_${n.id}`, 'note_');
      thingOf[`note:${n.id}`] = id;
      const words = plain(n.text);
      noteItems.push({ id, kind: n.kind === 'unsaid' ? 'unsaid' : 'note', text: cut(words, LIMIT.text), levels: { far: '', middle: firstWords(words, 5), near: cut(words, LIMIT.level) }, sub: n.at, data: { note: cut(n.id, 120) } });
      groupOf.set(`note:${n.id}`, thingOf[n.point] ?? core);
    }
  }
  items.push(...noteItems);
  /* the links: the author's by their kind, then the unseen ones that hold the rings together */
  for (const l of board.links) {
    const a = thingOf[l.from];
    const b = thingOf[l.to];
    if (a === undefined || b === undefined || a === b) continue;
    items.push({ id: make(`lk_${l.id}`, 'lk_'), kind: LINK_KINDS.has(l.kind) ? l.kind : 'leads', text: '', a, b, data: { link: cut(l.id, 120) } });
  }
  /* where each card stands: groups beside the core, points beside their group, notes beside their point (`data.home`) */
  const homeOf = new Map<string, string>();
  for (const g of groupItems) homeOf.set(g.id, core);
  for (const [key, home] of groupOf) {
    const id = thingOf[key];
    if (id !== undefined && id !== home) homeOf.set(id, home);
  }
  homed(items, homeOf);
  /* the ways */
  const ways: Built['ways'] = [];
  const planIds = points.map((p) => thingOf[p.id]).filter((x): x is string => x !== undefined);
  const labelOf = (point: string): string => { const p = known.get(point); return p === undefined ? point : cut(p.short.trim() || firstWords(plain(p.text), 4), LIMIT.say); };
  ways.push({ spec: { id: 'plan', name: t('sceneBoard.way.plan'), points: planIds, zoom: 3.2 }, way: { id: 'plan', name: t('sceneBoard.way.plan'), kind: 'plan', of: null, points: points.map((p) => p.id) } });
  const deliveries = opts.deliveries ?? sermonDeliveries(text, look);
  deliveries.slice(0, LIMIT.ways - 2).forEach((d, i) => {
    const said = stretchesOf(d.data).filter((s) => thingOf[s.point] !== undefined);
    if (said.length === 0) return;
    const id = `d${i + 1}`;
    const name = cut(str(d.data, 'occasion').trim() || str(d.data, 'date').trim() || t('sceneBoard.way.delivery', { n: i + 1 }), 80);
    const labels: Record<string, string> = {};
    const says: Record<string, string> = {};
    for (const s of said) {
      const thing = thingOf[s.point]!;
      if (labels[thing] === undefined) labels[thing] = timeText(s.from);
      if (says[thing] === undefined) says[thing] = cut(t('sceneBoard.way.say', { at: timeText(s.from), what: labelOf(s.point) }), LIMIT.say);
    }
    const spoken = new Set(said.map((s) => s.point));
    const faded = points.filter((p) => !spoken.has(p.id)).map((p) => thingOf[p.id]).filter((x): x is string => x !== undefined);
    const half = said.filter((s) => s.state === 'short').map((s) => thingOf[s.point]!);
    ways.push({
      spec: { id, name, points: said.map((s) => thingOf[s.point]!), labels, says, faded, half, zoom: 3.2 },
      way: { id, name, kind: 'delivery', of: d.id, points: said.map((s) => s.point) }
    });
  });
  const article: string[] = [];
  for (const c of articleChunks(str(text.data, 'body'))) if (c.point !== null && known.has(c.point) && !article.includes(c.point)) article.push(c.point);
  if (article.length > 0) {
    ways.push({ spec: { id: 'article', name: t('sceneBoard.way.article'), points: article.map((p) => thingOf[p]!).filter((x) => x !== undefined), zoom: 3.2 }, way: { id: 'article', name: t('sceneBoard.way.article'), kind: 'article', of: null, points: article } });
  }
  const wayId = idMaker();
  for (const id of ['plan', 'article', ...ways.map((w) => w.way.id)]) wayId(id, 'w_');
  for (const w of board.ways) {
    const stations = w.points.filter((p) => thingOf[p] !== undefined);
    if (stations.length === 0) continue;
    const id = wayId(`own_${w.id}`, 'own_');
    const name = cut(w.name || w.id, 80);
    ways.push({ spec: { id, name, points: stations.map((p) => thingOf[p]!), zoom: 3.2 }, way: { id, name, kind: 'own', of: w.id, points: stations } });
  }
  return sceneOf({
    items, ways, thingOf, alt: t('sceneBoard.alt', { title: title || coreWords }), background: opts.background ?? null, author: opts.author === true,
    size: opts.size ?? [1600, 1000]
  }, opts.on ?? []);
}

/* -- a structure ------------------------------------------------------------------------------------------------------- */

export interface StructureSceneOpts {
  readonly author?: boolean;
  /** Pins by node id (or `core`). */
  readonly pins?: Readonly<Record<string, { readonly x: number; readonly y: number }>> | null;
  readonly size?: readonly [number, number];
}

/**
 * THE BOARD OF A STRUCTURE (retreat, roraty, series): the project in the middle, its top nodes (days, parts) as islands, the
 * sermons under them as points; one way in the order of the tree. Ids: node id → thing (`thingOf`), `core` for the project.
 */
export function structureScene(model: WorkModel, look: Lookup, opts: StructureSceneOpts = {}): BoardScene {
  const pins = opts.pins ?? {};
  const make = idMaker();
  const thingOf: Record<string, string> = {};
  const items: Item[] = [];
  const title = str(model.project.data, 'title').trim() || t('sceneBoard.core');
  const core = make('core', 'c_');
  thingOf.core = core;
  const label = cut(title, LIMIT.level);
  items.push({ id: core, kind: 'core', text: cut(title, LIMIT.text), levels: { far: label, middle: label, near: label }, data: { role: 'centre' }, ...(pins.core === undefined ? {} : { pin: pins.core }) });
  const wordsOf = (n: WorkNode): string => {
    const own = n.text === null ? undefined : look.get(n.text);
    return (n.title.trim() || (own === undefined ? '' : str(own.data, 'title').trim()) || n.id);
  };
  const homes = new Map<string, string>();
  const order: string[] = [];
  for (const top of model.roots) {
    const g = make(`grp_${top.id}`, 'grp_');
    thingOf[top.id] = g;
    const words = cut(wordsOf(top), LIMIT.level);
    items.push({ id: g, kind: 'group', text: cut(words, LIMIT.text), levels: { far: words, middle: words, near: words }, data: { node: cut(top.id, 120) }, ...(pins[top.id] === undefined ? {} : { pin: pins[top.id] }) });
    homes.set(g, core);
    if (top.text !== null) order.push(g);
    const below = allNodes({ ...model, roots: top.children });
    for (const n of below) {
      if (n.text === null && n.children.length > 0) continue;
      const id = make(`n_${n.id}`, 'n_');
      thingOf[n.id] = id;
      const words = wordsOf(n);
      const own = n.text === null ? undefined : look.get(n.text);
      const short = firstWords(words, 4);
      items.push({
        id, kind: n.text === null ? 'unsaid' : 'thought', text: cut(words, LIMIT.text),
        levels: { far: '', middle: cut(short, LIMIT.level), near: cut(words, LIMIT.level) },
        ...(own === undefined || str(own.data, 'date') === '' ? {} : { sub: str(own.data, 'date') }),
        data: { node: cut(n.id, 120), ...(n.text === null ? {} : { text: cut(n.text, 120) }) },
        ...(pins[n.id] === undefined ? {} : { pin: pins[n.id] })
      });
      homes.set(id, g);
      if (n.text !== null) order.push(id);
    }
  }
  homed(items, homes);
  const pointOf = Object.fromEntries(Object.entries(thingOf).map(([k, v]) => [v, k]));
  const ways: Built['ways'] = order.length < 2 ? [] : [{
    spec: { id: 'order', name: t('sceneBoard.way.order'), points: order, zoom: 3 },
    way: { id: 'order', name: t('sceneBoard.way.order'), kind: 'order', of: null, points: order.map((id) => pointOf[id] ?? id) }
  }];
  return sceneOf({ items, ways, thingOf, alt: t('sceneBoard.structureAlt', { title }), background: null, author: opts.author === true, size: opts.size ?? [1600, 1000] }, []);
}

/* -- for the host ------------------------------------------------------------------------------------------------------ */

/** The host's words per POINT id (`{ z5: 'chosen', z6: 'dim half' }`) as LiveDrawing `tones` (per thing). */
export function tonesFor(scene: BoardScene, byPoint: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [point, words] of Object.entries(byPoint)) { const id = scene.thingOf[point]; if (id !== undefined && words.trim() !== '') out[id] = words.trim(); }
  return out;
}

/** A way of the scene by what it is: the plan, a delivery (its entry id), the article, an own way (its id). */
export const wayOf = (scene: BoardScene, kind: BoardWayKind, of: string | null = null): BoardSceneWay | undefined =>
  scene.ways.find((w) => w.kind === kind && (of === null || w.of === of));
