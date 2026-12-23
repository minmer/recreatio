/**
 * 2026-12-18 — THE SCENE OF A WORLD, RUNNING (`model.ts` says what is in it; the world (`liveWorld.ts`) holds the things;
 * the drawing (`liveBuild.tsx`, `LiveDrawing.tsx`) shows it).
 *
 * Elements are the world's things, connections are things of a `link` kind with two ends. What this file adds:
 * <code>
 *   ports        where every element docks (its own `ports`, or the element itself as one port)
 *   connect      may a connection of this kind join these two ports? (pairs per kit, max per port, permissions)
 *   place        the space: `layout.ts` puts every element that is not pinned and lies in no place, routes the connections;
 *                x, y (and x2, y2 of a connection) are written into the things
 *   compute      what the kits say (2026-12-20): the rules between whole elements (`rules.ts`), the equations of all parts as
 *                one system (`unit.ts`) — still, or one step of time (`advance`) —, the events of the parts and the words for
 *                their states (hot, burnt …); results are written into every thing: its own names and for every kit the same
 *                through, across (= drop a→b), reading, level (potential at end a), power, state (a word)
 *   order        in a ring, a grid or layers the learner orders the elements (the order of the world's things)
 *   learner      the tapped part, cards on blank callouts, history of values — for tasks (`task.ts`) and the panel
 * </code>
 * Nothing is computed twice: the equations are solved again only when they no longer hold exactly as they did.
 */

import { toNum, truth, type Env, type Expr } from '../expr';
import type { World } from '../liveWorld';
import type { Thing } from '../liveThings';
import type { WorldSpec } from '../liveModel';
import { appLang, tIn } from '../../../core/i18n';
import { layoutScene, type LayoutEdge, type LayoutNode, type LayoutResult, type Placed, type SpaceSpec } from './layout';
import { run as runRules, type Rules, type RuleState } from './rules';
import { SceneMarks } from './marks';
import { textWidth } from '../axesLayout';
import { corners, type Box, type Point } from './wires';
import { layoutWords, middleOf, sameWords, type Worded, type Words } from './wordLayout';
import { numberText } from './visual';
import { Unit, type UnitIssue, type UnitPart, type UnitStep } from './unit';
import type { KindScene, LookMap, WorldScene } from './model';
import type { StateWordSpec, Tone } from './unitModel';
import { wordsAt, type ThingLook, type ZoomLevel } from './sceneLook';

/** A port where it stands now (drawing or world units, like the element's x, y). */
export interface PortAt {
  /** "id.port" — or "id" for an element without ports. */
  readonly ref: string;
  readonly id: string;
  readonly name: string;
  readonly sort: string;
  readonly max: number;
  readonly x: number;
  readonly y: number;
}

/** A state of the scene that is not an error of the author: a short circuit, an open branch, a floating part. */
export type SceneIssue = UnitIssue;

/** The last seconds of the values a `scope` shows. */
export interface ScopeData { readonly t: number[]; readonly v: number[][] }

/**
 * 2026-12-21 (A3) — A VALUE THE LEARNER PUT ON A SCOPE: one readout of one part (`key`: "r0" … the kit's readouts, "through",
 * "across"). View state — never written into the content; one scope per unit, beside the author's.
 */
export interface MineTrace { readonly thing: string; readonly key: string; readonly label: string }
export interface MineScope { readonly unit: string; readonly window: number; readonly traces: MineTrace[]; readonly data: ScopeData }
/** At most so many scopes of the learner, so many traces each. */
export const MINE_LIMITS = { scopes: 3, traces: 6 } as const;

/** Why a connection cannot be made — a key of `scene.json` (`connect.*`). */
export type ConnectRefusal = 'noKind' | 'notAllowed' | 'samePort' | 'unknownPort' | 'pair' | 'full' | 'twice' | 'locked';

/** Names of words (`data`) of the things and of what the rule kernel makes — they become names of every thing. */
export function sceneDataNames(spec: WorldSpec): string[] {
  const out = new Set<string>();
  /* 2026-12-20 — what the kits' parts bring: their own quantities, the words for their states, their fields. */
  for (const k of spec.kinds) {
    for (const b of k.scene?.model?.branches ?? []) { out.add(b.through); out.add(b.across); }
    for (const u of k.scene?.model?.unknowns ?? []) out.add(u.name);
    for (const s of k.scene?.states ?? []) out.add(s.name);
    for (const f of k.scene?.fields ?? []) out.add(f.name);
  }
  for (const t of spec.things) for (const k of Object.keys(t.data)) out.add(k);
  for (const p of spec.scene?.parts ?? []) for (const k of Object.keys(p.data)) out.add(k);
  const rules = spec.scene?.unit?.rules;
  const scan = (list: readonly Record<string, unknown>[] | undefined, keys: readonly string[]) => {
    for (const r of list ?? []) {
      for (const holder of keys.flatMap((k) => (Array.isArray(r[k]) ? r[k] as unknown[] : [r[k]]))) {
        if (typeof holder !== 'object' || holder === null) continue;
        const h = holder as Record<string, unknown>;
        for (const part of ['props', 'set', 'dates']) {
          const o = h[part];
          if (typeof o === 'object' && o !== null) for (const k of Object.keys(o)) if (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(k) && k !== 'kind') out.add(k);
        }
      }
    }
  };
  scan(rules?.transforms, ['make', 'change']);
  return [...out].slice(0, 400);
}

const ORDERED = new Set(['ring', 'grid', 'layers']);
const TONE_WEIGHT: Readonly<Record<Tone, number>> = { muted: 0, info: 1, ok: 1, warn: 2, danger: 3 };
/** How much a state of a part says: damage before danger before a warning; what is quiet only when nothing else is to say. */
const weightOf = (s: StateWordSpec): number => (s.quiet ? -10 : 0) + (s.damage ? 4 : TONE_WEIGHT[s.tone]);

export type LookKey = 'flow' | 'color' | 'width' | 'number';
/** How many rounds a change may go through the parts (a fuse that burns changes what flows, which lets a lamp go out …). */
const ROUNDS = 24;

/**
 * 2026-12-23 — WORDS INTO A BOX: the largest size up to `max` at which the words, broken into lines, fit `w` × `h`; below `min`
 * the last line that fits ends with "…".
 */
export function fitWords(all: string, w: number, h: number, max: number, min: number): { readonly lines: readonly string[]; readonly size: number } {
  const words = all.split(/\s+/).filter((x) => x !== '');
  if (words.length === 0) return { lines: [], size: max };
  const wrap = (size: number): string[] => {
    const out: string[] = [];
    let line = '';
    for (const word of words) {
      const longer = line === '' ? word : `${line} ${word}`;
      if (line !== '' && textWidth(longer, size, 600) > w) { out.push(line); line = word; } else line = longer;
    }
    if (line !== '') out.push(line);
    return out;
  };
  const fits = (lines: readonly string[], size: number) => lines.length * size * 1.12 <= h + 1e-6 && lines.every((l) => textWidth(l, size, 600) <= w + 1e-6);
  for (let size = max; size >= min; size *= 0.92) {
    const lines = wrap(size);
    if (fits(lines, size)) return { lines, size };
  }
  const lines = wrap(min);
  const room = Math.max(1, Math.floor(h / (min * 1.12)));
  if (lines.length <= room) return { lines, size: min };
  const kept = lines.slice(0, room);
  kept[room - 1] = `${kept[room - 1]!.replace(/\s*\S*$/, '')}…`;
  return { lines: kept, size: min };
}

export class SceneRun {
  /** Elements that stand where the author or the learner put them (the layout goes around them). */
  readonly pinned = new Set<string>();
  /** The space's box when the document gives none: the drawing (set by the builder). */
  frameBox: { x: number; y: number; w: number; h: number } = { x: 0, y: 0, w: 360, h: 240 };
  /** Drawing units per CSS pixel at 330 px width (texts stay ≥ 11 px): `drawing width / 330`. */
  px = 1;
  layout: LayoutResult | null = null;
  /** 2026-12-20 — the equations of all parts as one system (`null`: the parts changed, or there is nothing to compute). */
  unit: Unit | null = null;
  /** Do the parts here have a behaviour (equations of their kits)? */
  readonly computes: boolean;
  /** Does anything here change with time (a state, an input of time, a word that needs its time)? */
  readonly moves: boolean;
  /** No time runs here: what needs time to happen ("burnt after 0.1 s") is as if enough of it had passed. */
  timeless = true;
  issues: readonly SceneIssue[] = [];
  /** Right, wrong, not yet — per place, field, part, connection (`marks.ts`). */
  readonly marks: SceneMarks;
  /** The last seconds of the traces of every `scope`. */
  readonly scopes: ScopeData[];
  /** What the rule kernel fired last, and its problems. */
  fired: readonly string[] = [];
  problems: readonly string[] = [];
  /** The last tapped part (a point / find-the-error task). */
  tapped: string | null = null;
  /** Cards on blank callouts: callout id → card id. */
  readonly cards = new Map<string, string>();
  /** The kind of connection the learner draws next (several may be drawable: + and − arrows). */
  drawKind: string | null = null;
  /** History of the values in `history` (time or change number, value). */
  readonly history: { at: number; v: number }[][];
  /** 2026-12-21 (A3) — the learner's own scopes (`addMine`), sampled with the author's. */
  readonly mine: MineScope[] = [];
  private readonly historyExprs: readonly (Expr | null)[];
  private readonly scopeExprs: readonly (readonly (Expr | null)[])[];
  private readonly lookExprs: Readonly<Record<LookKey, readonly (Expr | null)[]>>;
  private readonly calloutShows: readonly (Expr | null)[];
  /** The names the equations read: a word for a state that is not among them changes nothing. */
  private readonly heard = new Set<string>();
  private readonly hasRules: boolean;
  private signature = '';
  /** Connections at right angles: their ways, as long as every part stands where it stood. */
  private readonly ways = new Map<string, [number, number][]>();
  private boxes: readonly Box[] = [];
  private stand = '';
  private dirty = true;
  /** 2026-12-21 — nobody sees it (the worker that solves ahead): nothing is placed, no connection gets its way. */
  blind = false;
  /** 2026-12-23 — the zoom level the camera shows now (`world.zoom`; the drawing sets it) — `null`: no levels, every text as written. */
  level: ZoomLevel | null = null;
  private changes = 0;

  constructor(
    readonly world: World,
    readonly spec: WorldScene,
    compile: (source: string, where: string, back?: () => readonly Env[]) => Expr | null,
    private readonly global: Env
  ) {
    const look = (key: LookKey): (Expr | null)[] => spec.look[key].map((m: LookMap, i) => compile(m.value, `world.look.${key}[${i}].value`));
    this.lookExprs = { flow: look('flow'), color: look('color'), width: look('width'), number: look('number') };
    this.scopeExprs = spec.scopes.map((s, i) => s.traces.map((x, k) => compile(x.value, `world.scopes[${i}].traces[${k}].value`)));
    this.scopes = spec.scopes.map((s) => ({ t: [], v: s.traces.map(() => []) }));
    this.hasRules = spec.unit !== null && spec.unit.rules.transitions.length + spec.unit.rules.transforms.length > 0;
    this.computes = world.spec.kinds.some((k) => k.scene?.model != null);
    /* Only what stands here or can come here: a kit may bring capacitors into a scene that has none. */
    const here = new Set([...world.spec.things.map((t) => t.kind), ...spec.parts.map((p) => p.kind), ...world.spec.allow.roots, ...world.spec.kinds.flatMap((k) => k.add)]);
    if (spec.connect) for (const k of world.spec.kinds) if (k.scene?.link != null && k.scene.connect) here.add(k.name);
    let moves = false;
    for (const [name, k] of world.kinds) {
      const read = [...(k.model?.equations ?? []).flatMap((e) => [e.left, e.right]), ...(k.model?.branches ?? []).flatMap((b) => (b.closes === null ? [] : [b.closes])), ...k.lets.map((l) => l.expr), ...k.state.map((s) => s.rate)];
      for (const e of read) for (const r of e.reads) this.heard.add(r);
      if (here.has(name) && (k.state.length > 0 || k.words.some((w) => w.spec.for > 0) || read.some((e) => e.reads.includes('t')))) moves = true;
    }
    this.moves = moves;
    this.marks = new SceneMarks(this, compile);
    this.historyExprs = spec.history.map((h, i) => compile(h.value, `world.history[${i}].value`));
    this.history = spec.history.map(() => []);
    this.calloutShows = spec.callouts.map((c, i) => (c.show === null ? null : compile(c.show, `world.callouts[${i}].show`)));
    for (const t of world.spec.things) if (t.ends === null && t.scene?.place == null && t.scene?.tray !== true && 'x' in t.props && 'y' in t.props) this.pinned.add(t.id);
    const drawable = this.drawKinds();
    this.drawKind = drawable[0] ?? null;
  }

  /** What the document says about a thing (`undefined`: the learner made it). */
  specOf(id: string): WorldSpec['things'][number] | undefined {
    return this.world.spec.things.find((t) => t.id === id);
  }

  /** 2026-12-23 — what a thing says about its look (words per level, a second line, a picture) — `null`: nothing. */
  lookOf(t: Thing): ThingLook | null {
    return this.specOf(t.id)?.scene?.look ?? null;
  }

  /** 2026-12-23 — the faded picture behind the whole scene: not laid out, not touched. */
  isBackdrop(t: Thing): boolean {
    return t.ends === null && this.sceneOf(t)?.picture != null && this.lookOf(t)?.background === true;
  }

  /** 2026-12-23 — the words of a thing at the zoom level shown now. */
  levelText(t: Thing): string {
    return wordsAt(this.lookOf(t), this.level, this.textOf(t));
  }

  /* -- what is what ------------------------------------------------------------------------------------------------ */

  sceneOf(t: Thing): KindScene | null {
    return t.kind.spec.scene;
  }

  isLink(t: Thing): boolean {
    return t.ends !== null;
  }

  /** The elements that are there (not those still in the box). */
  elements(): Thing[] {
    return this.world.ordered().filter((t) => t.ends === null && !t.tray);
  }

  /** What lies in the box of the scene: things of its own (`tray`), to be laid somewhere. */
  trayed(): Thing[] {
    return this.world.ordered().filter((t) => t.tray);
  }

  links(): Thing[] {
    return this.world.ordered().filter((t) => t.ends !== null);
  }

  /** Is the order of the elements meaningful (ring, grid, layers — the learner orders them)? */
  ordered(): boolean {
    return ORDERED.has(this.spec.space?.kind ?? 'free');
  }

  /** The words of an element or a connection: its `text`, else its kind's label. */
  textOf(t: Thing): string {
    const own = t.data.text ?? '';
    if (own !== '') return own;
    const spec = this.world.spec.things.find((s) => s.id === t.id);
    return spec?.text || t.kind.spec.label;
  }

  /** The words under an element (`caption` of its kind: "{R} Ω") and how far down they stand. */
  captionOf(t: Thing): string {
    return t.kind.caption === null ? '' : String(t.kind.caption.run(t.env)).trim();
  }

  /** The caption in lines: where the kit breaks it ("\n"), and before it grows much wider than its element. */
  captionLines(t: Thing, fs = this.words?.size ?? this.fontSize()): string[] {
    const all = this.captionOf(t);
    if (all === '') return [];
    const room = Math.max((this.sceneOf(t)?.box?.[0] ?? 0) * 1.5, fs * 8);
    const out: string[] = [];
    for (const part of all.split('\n')) {
      let line = '';
      for (const word of part.split(' ').filter((w) => w !== '')) {
        const longer = line === '' ? word : `${line} ${word}`;
        if (line !== '' && textWidth(longer, fs) > room) { out.push(line); line = word; } else line = longer;
      }
      if (line !== '') out.push(line);
    }
    return out;
  }

  /** … beside a part that stands upright (its connections leave above and below). */
  captionAt(t: Thing): { readonly x: number; readonly y: number; readonly beside: boolean } {
    const [w, h] = this.sizeOf(t);
    const x = toNum(t.env.x);
    const y = toNum(t.env.y);
    const beside = t.kind.spec.shapes.length > 0 && this.quarters(t) % 2 === 1;
    return beside ? { x: x + w / 2 + this.fontSize() * 0.2, y, beside } : { x, y: y + h / 2 + this.fontSize() * 0.7, beside };
  }

  /** 2026-12-21 — on a bench: the words outside the parts at a size of their own, each at a free place (`wordLayout.ts`); `null`: as the drawing has them. */
  words: { readonly size: number; readonly far: boolean; readonly at: ReadonlyMap<string, Words> } | null = null;

  /**
   * Lay the words out anew for this size (scene units). `false`: nothing moved — the parts need not be drawn again.
   */
  layWords(size: number, far: boolean, chosen: string | null): boolean {
    const pill = (words: string) => words.length * size * 0.58 + size * 0.9;
    const things: Worded[] = [];
    for (const t of this.world.ordered()) {
      if (t.tray || (t.ends === null && t.kind.spec.scene === null)) continue;
      const link = t.ends !== null;
      const path = link ? this.route(t) : null;
      if (path !== null && path.length < 2) continue;
      const caption = link ? [this.linkWords(t)].filter((x) => x !== '') : this.captionLines(t, size);
      const n = this.lookValue('number', t);
      const nm = this.spec.look.number[this.lookAt('number', t)] ?? null;
      const own = typeof t.env.state === 'string' && t.env.state !== '' ? this.stateWord(t.env.state, t) : null;
      const said = own === null || own.quiet === true ? '' : own.label;
      const [w, h] = link ? [0, 0] as const : this.sizeOf(t);
      const m = path === null ? null : middleOf(path);
      const on: string[] = [];
      for (let p = t.place; p !== null; p = p.place) on.push(p.id);
      things.push({
        id: t.id, x: m?.[0] ?? toNum(t.env.x), y: m?.[1] ?? toNum(t.env.y), w, h, path, caption,
        captionWidth: Math.max(0, ...caption.map((line) => textWidth(line, size))), num: n === null || nm === null ? 0 : pill(numberText(n, nm.digits, nm.unit)), state: said === '' ? 0 : pill(said),
        upright: !link && t.kind.spec.shapes.length > 0 && this.quarters(t) % 2 === 1, chosen: t.id === chosen, on
      });
    }
    const at = layoutWords({ size, frame: this.frameBox, things, far }, this.words?.at ?? null);
    const same = this.words !== null && this.words.size === size && this.words.far === far && sameWords(this.words.at, at, size * 0.02);
    if (!same) this.words = { size, far, at };
    return !same;
  }

  /** Where the word of its state stands (the middle of the pill): under it and its caption — beside a part that stands upright. */
  stateAt(t: Thing, words: string): { readonly x: number; readonly y: number } {
    const fs = this.fontSize();
    const lines = this.captionLines(t, fs).length;
    const [w, h] = this.sizeOf(t);
    const x = toNum(t.env.x);
    const y = toNum(t.env.y);
    if (!this.captionAt(t).beside) return { x, y: y + h / 2 + fs * (lines === 0 ? 0.95 : 1.05 + 1.15 * lines) };
    const half = (words.length * fs * 0.58 + fs * 0.9) / 2;
    const right = x + w / 2 + fs * 0.3 + half;
    const frame = this.frameBox;
    return { x: right + half > frame.x + frame.w ? x - w / 2 - fs * 0.3 - half : right, y: lines === 0 ? y : y + fs * (0.85 + 0.6 * lines) };
  }

  /** The fields of an element as they stand: where (the middle), how large, what is written there. */
  fieldsOf(t: Thing): { readonly name: string; readonly label: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly said: string; readonly open: boolean }[] {
    const fields = this.sceneOf(t)?.fields ?? [];
    const fs = this.fontSize();
    const [, h] = this.sizeOf(t);
    const high = Math.max(fs * 1.7, 18);
    return fields.map((f, i) => {
      const at = f.at ?? [0, h / 2 + high * (0.75 + i * 1.2)];
      const said = t.written[f.name] ?? '';
      return { name: f.name, label: f.label || f.name, x: toNum(t.env.x) + at[0], y: toNum(t.env.y) + at[1], w: f.width, h: high, said: said === '' || f.unit === '' ? said : `${said} ${f.unit}`, open: this.world.canWrite(t, f.name) };
    });
  }

  /** The words at a connection: its own (a sign and a wire have none of their own). */
  linkWords(l: Thing): string {
    const own = String(l.env.text ?? '').trim();
    const sort = this.sceneOf(l)?.link?.sort ?? 'wire';
    return own !== '' && (sort === 'relation' || sort === 'arrow' || sort === 'pipe') ? own : '';
  }

  /** The font size of scene words (drawing units): at least 11 px at 330 px drawing width. */
  fontSize(): number {
    return Math.max(11.5 * this.px * (this.spec.zoom?.words ?? 1), 1);
  }

  /** The box of an element (its card, or its kind's `box`). */
  sizeOf(t: Thing): readonly [number, number] {
    const sc = this.sceneOf(t);
    const box = sc?.box ?? [96, 30];
    const placed = this.layout?.at[t.id];
    if (placed?.rect !== undefined) return [placed.rect.w, placed.rect.h];
    if (t.kind.spec.shapes.length > 0) return this.quarters(t) % 2 === 1 ? [box[1], box[0]] : box;
    const fs = this.fontSize();
    /* 2026-12-23 — a box measured in words: the same at every zoom level, whatever it says there */
    const em = sc?.look?.em ?? null;
    if (em !== null) return [em[0] * fs, em[1] * fs];
    /* A place with ports turned upright stands upright, as the part in it will. */
    if (sc?.slot != null && this.quarters(t) % 2 === 1) return [box[1], box[0]];
    const w = Math.max(box[0], this.textOf(t).length * fs * 0.56 + fs * 1.4);
    /* What lies in a place is never wider than the place. */
    const place = t.place;
    const room = place === null || place.kind.spec.shapes.length > 0 ? Infinity
      : this.sizeOf(place)[0] - ((this.sceneOf(place)?.fields.length ?? 0) > 0 ? fs * 1.1 : fs * 0.35);
    return [Math.min(w, Math.max(room, fs * 2)), Math.max(box[1], fs * 2.2)];
  }

  /** The words of a card as they fit on it: on one line, else on two, else smaller. */
  cardWords(t: Thing): { readonly lines: readonly string[]; readonly size: number } {
    const fs = this.fontSize();
    /* 2026-12-23 — a kind with a look: its words of this level, wrapped into its box (a line of `sub` keeps its room) */
    const look = this.sceneOf(t)?.look ?? null;
    if (look !== null) {
      const [w, h] = this.sizeOf(t);
      const sub = this.lookOf(t)?.sub ?? '';
      const icon = look.icon === '' ? 0 : fs * 0.9;
      return fitWords(this.levelText(t), w - fs * 0.7 - icon, h - fs * (sub === '' ? 0.5 : 1.45), fs * look.words, fs * 0.3);
    }
    const all = this.textOf(t);
    const [w, h] = this.sizeOf(t);
    const room = w - fs * 0.5;
    const share = (lines: readonly string[]) => Math.min(1, room / Math.max(...lines.map((l) => textWidth(l, fs, 600)), 1));
    const one = share([all]);
    if (one >= 0.92 || !all.includes(' ') || h < fs * 2.1) return { lines: [all], size: fs * Math.max(0.6, one) };
    const parts = all.split(' ');
    let best: readonly string[] = [all];
    for (let i = 1; i < parts.length; i += 1) {
      const lines = [parts.slice(0, i).join(' '), parts.slice(i).join(' ')];
      if (share(lines) > share(best)) best = lines;
    }
    return { lines: best, size: fs * Math.max(0.6, Math.min(share(best), best.length > 1 ? 0.95 : 1)) };
  }

  /** The ports of an element where they stand now. */
  portsOf(t: Thing): PortAt[] {
    if (t.ends !== null) return [];
    const x = toNum(t.env.x);
    const y = toNum(t.env.y);
    const sc = this.sceneOf(t);
    if (sc === null || sc.ports.length === 0) return [{ ref: t.id, id: t.id, name: '', sort: sc?.port ?? 'node', max: 0, x, y }];
    const quarter = this.quarters(t);
    return sc.ports.map((p) => {
      const [dx, dy] = quarter === 1 ? [-p.y, p.x] : quarter === 2 ? [-p.x, -p.y] : quarter === 3 ? [p.y, -p.x] : [p.x, p.y];
      return { ref: `${t.id}.${p.name}`, id: t.id, name: p.name, sort: p.sort, max: p.max, x: x + dx, y: y + dy };
    });
  }

  /** By how many quarters a part is turned (0–3) — its ports and its picture. */
  quarters(t: Thing): number {
    return this.sceneOf(t)?.turn === true ? (((Math.round(toNum(t.env.turn) / 90) % 4) + 4) % 4) : 0;
  }

  port(ref: string): PortAt | null {
    const id = ref.split('.')[0];
    const t = this.world.get(id);
    if (t === undefined || t.tray) return null;
    return this.portsOf(t).find((p) => p.ref === ref) ?? null;
  }

  /** How many connections a port has now. */
  used(ref: string): number {
    return this.links().filter((l) => l.ends!.includes(ref)).length;
  }

  /* -- connecting ------------------------------------------------------------------------------------------------- */

  /** The connection kinds the learner may draw (kind `can.connect` and the world's `allow.connect`). */
  drawKinds(): string[] {
    if (!this.spec.connect) return [];
    return this.world.spec.kinds.filter((k) => k.scene?.link != null && k.scene.connect).map((k) => k.name);
  }

  /** May the learner dock new connections at this element? */
  connectable(t: Thing): boolean {
    return t.ends === null && (t.lock !== true || this.specOf(t.id)?.scene?.connect === true) && (this.sceneOf(t)?.connect ?? false) && this.drawKinds().length > 0;
  }

  /** Why a connection of kind `kindName` from `a` to `b` cannot be made — `null`: it can. */
  cannotConnect(kindName: string, a: string, b: string, via: 'hand' | 'rule'): ConnectRefusal | null {
    const kind = this.world.spec.kinds.find((k) => k.name === kindName);
    const link = kind?.scene?.link ?? null;
    if (kind === undefined || link === null) return 'noKind';
    if (a === b || a.split('.')[0] === b.split('.')[0]) return 'samePort';
    const pa = this.port(a);
    const pb = this.port(b);
    if (pa === null || pb === null) return 'unknownPort';
    if (via === 'hand') {
      if (!this.drawKinds().includes(kindName)) return 'notAllowed';
      const ta = this.world.get(pa.id)!;
      const tb = this.world.get(pb.id)!;
      if (!this.connectable(ta) || !this.connectable(tb)) return 'locked';
    }
    if (link.pairs.length > 0 && !link.pairs.some(([x, y]) => (x === pa.sort && y === pb.sort) || (x === pb.sort && y === pa.sort))) return 'pair';
    if ((pa.max > 0 && this.used(a) >= pa.max) || (pb.max > 0 && this.used(b) >= pb.max)) return 'full';
    if (this.links().some((l) => l.kind.spec.name === kindName && ((l.ends![0] === a && l.ends![1] === b) || (l.ends![0] === b && l.ends![1] === a)))) return 'twice';
    return null;
  }

  /* -- place ------------------------------------------------------------------------------------------------------ */

  /** The structure changed (a thing more or less, another order): place everything again. */
  relinked(): void {
    this.dirty = true;
    this.unit = null;
    this.marks.stale = true;
    this.place();
  }

  /** The drawing's box and scale (from the builder) — a new box places again. */
  frame(box: { x: number; y: number; w: number; h: number }, px: number): void {
    const same = box.x === this.frameBox.x && box.y === this.frameBox.y && box.w === this.frameBox.w && box.h === this.frameBox.h && px === this.px;
    if (same) return;
    this.frameBox = box;
    this.px = px;
    this.layout = null;
    this.place();
  }

  /** An element was moved by hand and let go: in an ordered space it takes the nearest place in the order. */
  dropped(t: Thing): boolean {
    if (!this.ordered() || t.ends !== null || t.place !== null) { this.place(); return false; }
    const els = this.elements().filter((e) => e.parent === null && e.place === null);
    const x = toNum(t.env.x);
    const y = toNum(t.env.y);
    let best = els.indexOf(t);
    let dist = Infinity;
    els.forEach((e, i) => {
      const p = this.layout?.at[e.id];
      if (p === undefined) return;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < dist) { dist = d; best = i; }
    });
    this.pinned.delete(t.id);
    const moved = this.world.moveTo(t, best);
    if (!moved) this.place();
    return moved;
  }

  private space(): SpaceSpec {
    const s = this.spec.space;
    const b = s?.box ?? null;
    const f = this.frameBox;
    const pad = 8 * this.px;
    const box = b !== null ? { x: b[0], y: b[1], w: b[2], h: b[3] } : { x: f.x + pad, y: f.y + pad, w: Math.max(10, f.w - 2 * pad), h: Math.max(10, f.h - 2 * pad) };
    return { ...(s?.options ?? {}), kind: s?.kind ?? 'free', box } as SpaceSpec;
  }

  /** Where every element stands (layout) and where every connection runs — written into the things. */
  place(): void {
    if (this.blind) { this.dirty = false; return; }
    const els = this.elements().filter((t) => t.place === null && !this.isBackdrop(t));
    const ordered = this.ordered();
    const nodes: LayoutNode[] = els.map((t, i) => {
      const [w, h] = this.sizeOf(t);
      const node: LayoutNode = { id: t.id, w, h };
      if (this.pinned.has(t.id)) node.pin = { x: toNum(t.env.x), y: toNum(t.env.y) };
      if (t.parent !== null) node.parent = t.parent.id;
      node.order = !ordered && t.kind.props.has('order') ? toNum(t.env.order) : i;
      for (const key of ['value', 'from', 'to', 'row', 'col'] as const) if (t.kind.props.has(key)) node[key] = toNum(t.env[key]);
      const role = t.data.role;
      if (role === 'station' || role === 'input' || role === 'output' || role === 'centre') node.role = role;
      return node;
    });
    const free = new Set(els.map((t) => t.id));
    const edges: LayoutEdge[] = this.links().filter((l) => l.ends!.every((e) => free.has(e.split('.')[0]))).map((l) => ({ id: l.id, a: l.ends![0].split('.')[0], b: l.ends![1].split('.')[0] }));
    /* 2026-12-23 — `data.home`: the id of the thing it stands beside — an unseen connection for the layout only (a ring of a radial board) */
    for (const t of els) {
      const home = t.data.home;
      if (typeof home === 'string' && home !== t.id && free.has(home)) edges.push({ id: `~home:${t.id}`, a: home, b: t.id });
    }
    let result: LayoutResult;
    try {
      result = layoutScene(this.space(), nodes, edges, this.layout ?? undefined);
    } catch {
      result = { at: {}, edges: {}, issues: [] };
    }
    this.layout = result;
    for (const t of els) {
      const p = result.at[t.id];
      if (p === undefined || this.pinned.has(t.id)) continue;
      t.env.x = p.x;
      t.env.y = p.y;
    }
    this.dirty = false;
    this.geometry();
    this.world.touchAll();
  }

  /** The placed result of an element (section rect, ring angle …) — `undefined`: none. */
  placed(id: string): Placed | undefined {
    return this.layout?.at[id];
  }

  /** The route of a connection: its points (first and last on its ports or element borders). */
  route(l: Thing): [number, number][] {
    if (l.ends === null) return [];
    const pa = this.port(l.ends[0]);
    const pb = this.port(l.ends[1]);
    if (pa === null || pb === null) return [];
    const named = pa.name !== '' || pb.name !== '';
    const routed = this.layout?.edges[l.id]?.points;
    if (!named && routed !== undefined && routed.length >= 2 && !this.moved(l)) return routed.map((p) => [p[0], p[1]] as [number, number]);
    const a: [number, number] = [pa.x, pa.y];
    const b: [number, number] = [pb.x, pb.y];
    if (this.sceneOf(l)?.link?.corners === true) return this.cornered(l.id, pa, pb);
    return [pa.name === '' ? this.border(pa.id, a, b) : a, pb.name === '' ? this.border(pb.id, b, a) : b];
  }

  /** 2026-12-20 — a connection at right angles (`wires.ts`) — worked out again when something stands elsewhere. */
  private cornered(id: string, pa: PortAt, pb: PortAt): [number, number][] {
    const had = this.ways.get(id);
    if (had !== undefined) return had;
    const out = (p: PortAt): Point => {
      const t = this.world.get(p.id)!;
      const dx = p.x - toNum(t.env.x);
      const dy = p.y - toNum(t.env.y);
      return Math.abs(dx) < 1 && Math.abs(dy) < 1 ? [0, 0] : Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    };
    const way = corners([pa.x, pa.y], out(pa), [pb.x, pb.y], out(pb), this.boxes).map((p) => [p[0], p[1]] as [number, number]);
    this.ways.set(id, way);
    return way;
  }

  /** Has an end of this connection left the place the layout routed it from (dragged)? */
  private moved(l: Thing): boolean {
    return l.ends!.some((e) => {
      const t = this.world.get(e.split('.')[0]);
      const p = this.layout?.at[e.split('.')[0]];
      return t === undefined || p === undefined || Math.abs(p.x - toNum(t.env.x)) > 0.01 || Math.abs(p.y - toNum(t.env.y)) > 0.01;
    });
  }

  /** Where the line from `from` towards `to` leaves the box of element `id`. */
  private border(id: string, from: [number, number], to: [number, number]): [number, number] {
    const t = this.world.get(id);
    if (t === undefined) return from;
    const [w, h] = this.sizeOf(t);
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    if (dx === 0 && dy === 0) return from;
    const k = Math.min(dx === 0 ? Infinity : (w / 2 + 2) / Math.abs(dx), dy === 0 ? Infinity : (h / 2 + 2) / Math.abs(dy));
    return k >= 1 ? from : [from[0] + dx * k, from[1] + dy * k];
  }

  /** The ends of every connection into its env (x, y → x2, y2) — cheap, after every move. */
  geometry(): void {
    if (this.blind) return;
    if (this.dirty) { this.place(); return; }
    this.inPlaces();
    const stand = this.elements().map((t) => `${t.id}${toNum(t.env.x)},${toNum(t.env.y)},${this.quarters(t)}`).join('|') + this.links().map((l) => l.ends!.join('>')).join('|');
    if (stand !== this.stand) {
      this.stand = stand;
      this.ways.clear();
      this.boxes = this.elements().filter((t) => t.place === null).map((t) => { const [w, h] = this.sizeOf(t); return { x: toNum(t.env.x) - w / 2, y: toNum(t.env.y) - h / 2, w, h }; });
    }
    for (const l of this.links()) {
      const pts = this.route(l);
      if (pts.length < 2) continue;
      const [x, y] = pts[0];
      const [x2, y2] = pts[pts.length - 1];
      if (l.env.x !== x || l.env.y !== y || l.env.x2 !== x2 || l.env.y2 !== y2) {
        l.env.x = x; l.env.y = y; l.env.x2 = x2; l.env.y2 = y2;
        for (const n of ['x', 'y', 'x2', 'y2']) this.world.touch(n);
      }
    }
  }

  /** What lies in a place stands where the place stands — several side by side (below each other in a narrow one). */
  private inPlaces(): void {
    for (const p of this.elements()) {
      if (p.contents.length === 0) continue;
      const [w, h] = this.sizeOf(p);
      const n = p.contents.length;
      const sizes = p.contents.map((c) => this.sizeOf(c));
      const across = sizes.reduce((s, [cw]) => s + cw, 0) <= w * 1.05 || w >= h * 1.6;
      const length = across ? w : h;
      const step = n < 2 ? 0 : Math.min(length / n, Math.max(...sizes.map(([cw, ch]) => (across ? cw : ch))) * 1.08);
      p.contents.forEach((c, i) => {
        const off = (i - (n - 1) / 2) * step;
        const at = this.sceneOf(p)?.slot?.at ?? [0, 0];
        const x = toNum(p.env.x) + at[0] + (across ? off : 0);
        const y = toNum(p.env.y) + at[1] + (across ? 0 : off);
        if (c.env.x === x && c.env.y === y && ((this.sceneOf(p)?.ports.length ?? 0) === 0 || !c.kind.props.has('turn') || c.env.turn === p.env.turn)) return;
        c.env.x = x;
        c.env.y = y;
        /* In a place with ports the part lies as the place does: its ends are the ends of the place. */
        if ((this.sceneOf(p)?.ports.length ?? 0) > 0 && c.kind.props.has('turn')) { c.env.turn = toNum(p.env.turn); this.world.touch('turn'); }
        this.world.touch('x');
        this.world.touch('y');
      });
    }
  }

  /* -- what the kits say ------------------------------------------------------------------------------------------- */

  /**
   * COMPUTE, AGAIN — after every change (the program's settle). Gives whether any value changed (then the lets of the
   * things run again). Without kits: only the places of the connections.
   */
  compute(): boolean {
    this.geometry();
    let changed = this.hasRules && this.computeRules();
    if (this.computes) { if (changed) this.world.evalLets('all'); if (this.settleUnit()) changed = true; }
    if (changed) this.sample();
    return changed;
  }

  private write(t: Thing, name: string, value: number | string): boolean {
    if (t.env[name] === value) return false;
    t.env[name] = value;
    this.world.touch(name);
    return true;
  }

  /** The port a connection (or a part in a place) really stands at: what lies in a place docks where the place docks. */
  private jointOf(ref: string): string {
    const at = this.port(ref);
    const t = at === null ? undefined : this.world.get(at.id);
    const holder = t?.place ?? null;
    if (at === null || t === undefined || holder === null || (this.sceneOf(holder)?.ports.length ?? 0) === 0) return ref;
    const there = this.portsOf(holder);
    const index = this.portsOf(t).findIndex((p) => p.ref === ref);
    return (there.find((p) => p.name === at.name) ?? there[index])?.ref ?? ref;
  }

  /** The parts and connections as the unit sees them (`unit.ts`). */
  private build(): Unit {
    const { world } = this;
    const parts = world.ordered().filter((t) => !t.tray).map((t): UnitPart => ({
      id: t.id, env: t.env, link: t.ends !== null,
      ports: t.ends === null
        ? this.portsOf(t).map((p) => ({ name: p.name === '' ? 'port' : p.name, ref: this.jointOf(p.ref), sort: p.sort }))
        : t.ends.map((e, i) => ({ name: i === 0 ? 'a' : 'b', ref: this.jointOf(e), sort: this.port(e)?.sort ?? '' })),
      model: t.kind.model, states: t.kind.state
    }));
    return new Unit(parts, {
      domains: this.spec.unit?.domains ?? [], clock: this.global,
      lets: world.steps().map(({ t, l }) => ({ env: t.env, name: l.name, expr: l.expr })),
      reach: (env, path) => world.reach(env, path),
      refresh: () => world.refresh(),
      report: (part, what, numbers) => world.tell({
        where: part === '' ? 'world' : `world.things „${part}"`,
        error: tIn(appLang(), `pageMotion.unit.${what}`, { part, ...numbers }), source: '', at: 0
      })
    });
  }

  /**
   * THE EQUATIONS NOW — with the states as they are; then the events of the parts and the words for their states, which may
   * change the equations (a fuse that burns), until nothing changes any more.
   */
  private settleUnit(): boolean {
    let any = false;
    for (let round = 0; round < ROUNDS; round += 1) {
      if (this.unit === null) { this.unit = this.build(); any = true; }
      if (this.unit.still()) { any = true; this.touchUnit(); }
      const told = this.world.events();
      const word = this.wordsAt(0);
      if (!told && word === 0) break;
      any = true;
      if (!told && word === 1) break;
      this.world.evalLets('all');
      this.unit?.restart();
    }
    if (any) this.results();
    return any;
  }

  /** ONE STEP OF TIME for all parts. `false`: nothing was found at this moment (the clock stands where it got to). */
  advance(dt: number, passed?: () => void, solved: UnitStep | null = null): boolean {
    if (this.unit === null) this.settleUnit();
    const unit = this.unit!;
    const ok = solved === null ? unit.advance(dt, passed) : unit.play(solved, passed);
    this.touchUnit();
    const told = this.world.events();
    const word = this.wordsAt(dt);
    const ruled = this.hasRules && this.computeRules();
    if (told || ruled || word === 2 || this.unit === null) {
      this.world.evalLets('all');
      this.unit?.restart();
      this.settleUnit();
    } else if (word === 1 || this.issues !== unit.issues) this.results();
    return ok;
  }

  private touchUnit(): void {
    if (this.unit !== null) for (const name of this.unit.names) this.world.touch(name);
  }

  /**
   * THE WORDS FOR THE STATES of every part: `when` holds (for so long) — `dt` later than the last time. 0: nothing changed;
   * 1: a word did, but no equation reads it; 2: the equations are others now.
   */
  private wordsAt(dt: number): 0 | 1 | 2 {
    let out: 0 | 1 | 2 = 0;
    for (const t of this.world.ordered()) {
      if (t.tray) continue;
      t.kind.words.forEach((w, i) => {
        const was = t.words[i];
        if (w.when === null || (was && w.spec.stays)) return;
        const holds = truth(w.when.run(t.env));
        t.wordFor[i] = holds ? t.wordFor[i] + dt : 0;
        const now = holds && (w.spec.for <= 0 || this.timeless || t.wordFor[i] >= w.spec.for - 1e-9);
        if (now === was) return;
        t.words[i] = now;
        this.write(t, w.spec.name, now ? 1 : 0);
        if (this.heard.has(w.spec.name)) out = 2; else if (out === 0) out = 1;
        if (now && w.say !== null) this.world.said = { text: String(w.say.run(t.env)), mood: w.spec.tone === 'ok' ? 'ok' : w.spec.damage || w.spec.tone === 'danger' ? 'miss' : 'info' };
      });
    }
    return out;
  }

  /** Is some word waiting for its time (hot for 0.4 of 1 s)? Then the scene does not rest. */
  waiting(): boolean {
    return this.world.ordered().some((t) => !t.tray && t.kind.words.some((w, i) => !t.words[i] && t.wordFor[i] > 0 && w.spec.for > 0));
  }

  /** The state of every part as one word, how many are damaged, how many are in each state — and the state of the whole. */
  private results(): void {
    this.issues = this.unit?.issues ?? [];
    const said = new Map<string, string>();
    for (const kind of ['short', 'open', 'floating'] as const) for (const issue of this.issues) if (issue.kind === kind) for (const id of issue.ids) if (!said.has(id)) said.set(id, kind);
    const counts = new Map<string, number>();
    let damaged = 0;
    for (const t of this.world.ordered()) {
      let best: StateWordSpec | null = null;
      let broken = 0;
      t.kind.words.forEach((w, i) => {
        if (!counts.has(w.spec.name)) counts.set(w.spec.name, 0);
        if (!t.words[i]) return;
        counts.set(w.spec.name, counts.get(w.spec.name)! + 1);
        if (w.spec.damage) broken = 1;
        if (best === null || weightOf(w.spec) > weightOf(best)) best = w.spec;
      });
      damaged += broken;
      const own = best as StateWordSpec | null;
      const issue = said.get(t.id) ?? '';
      this.write(t, 'damaged', broken);
      this.write(t, 'state', own !== null && (!own.quiet || issue === '') ? own.name : issue);
    }
    for (const [name, n] of counts) if (this.global[name] !== n) { this.global[name] = n; this.world.touch(name); }
    if (this.global.damaged !== damaged) { this.global.damaged = damaged; this.world.touch('damaged'); }
    if (this.hasRules && this.spec.unit!.rules.transitions.length > 0) return;
    /* "Open — nothing flows" of the whole only when really nothing flows: one loose branch beside a working one says nothing. */
    const overall = (['short', 'singular', 'floating', 'open'] as const).find((kind) => this.issues.some((i) => i.kind === kind) && (kind !== 'open' || !this.flows())) ?? '';
    if (this.global.state !== overall) { this.global.state = overall; this.world.touch('state'); }
  }

  /** Does anything flow anywhere (more than the rounding of the computation)? */
  private flows(): boolean {
    const least = new Map((this.spec.unit?.domains ?? []).flatMap((d) => (d.through === null ? [] : [[d.through.name, d.through.scale] as const])));
    return this.world.ordered().some((t) => !t.tray && (t.kind.model?.branches ?? []).some((b) => Math.abs(toNum(t.env[b.through])) > 1e-4 * (least.get(b.through) ?? 1)));
  }

  /** What a part has from computing (its quantities, the words for its states) back to the beginning: a part as good as new. */
  private renewed(t: Thing): void {
    t.words = t.words.map(() => false);
    t.wordFor = t.wordFor.map(() => 0);
    for (const w of t.kind.words) this.write(t, w.spec.name, 0);
    for (const b of t.kind.model?.branches ?? []) { t.env[b.through] = 0; t.env[b.across] = 0; }
    for (const u of t.kind.model?.unknowns ?? []) t.env[u.name] = 0;
    if (t.kind.model !== null) for (const key of Object.keys(t.env)) if (key.includes('.')) t.env[key] = 0;
    this.write(t, 'damaged', 0);
    this.write(t, 'state', '');
  }

  /** One part as good as new (the learner puts in another one). */
  renew(t: Thing): void {
    this.world.revision += 1;
    this.renewed(t);
    this.world.initState(t);
    this.unit = null;
  }

  /** The beginning of the run: every part as good as new, nothing remembered. */
  fresh(): void {
    this.world.revision += 1;
    for (const t of this.world.ordered()) this.renewed(t);
    this.unit = null;
    this.issues = [];
    for (const s of [...this.scopes, ...this.mine.map((m) => m.data)]) { s.t.length = 0; for (const v of s.v) v.length = 0; }
    if (this.moves) for (const h of this.history) h.length = 0;
  }

  /* -- 2026-12-21 (A3): what one measures by hand ---------------------------------------------------------------------- */

  /** A readout of a part now (`key` as in `MineTrace`) — NaN: none, or the part is gone. */
  readValue(thing: string, key: string): number {
    const t = this.world.get(thing);
    if (t === undefined) return NaN;
    if (key === 'through' || key === 'across') return toNum(t.env[key]);
    const i = /^r(\d+)$/.exec(key);
    return i === null ? NaN : toNum(this.world.readout(t, Number(i[1])));
  }

  /** Is this readout on a scope of the learner? */
  hasMine(thing: string, key: string): boolean {
    return this.mine.some((m) => m.traces.some((x) => x.thing === thing && x.key === key));
  }

  /** Put a readout on the learner's scope of its unit (a new one when there is none) — `false`: no room (3 scopes × 6 traces). */
  addMine(trace: MineTrace, unit: string): boolean {
    if (this.hasMine(trace.thing, trace.key)) return true;
    let scope = this.mine.find((m) => m.unit === unit);
    if (scope === undefined) {
      if (this.mine.length >= MINE_LIMITS.scopes) return false;
      const window = Math.max(0, ...this.spec.scopes.map((s) => s.window));
      scope = { unit, window: window > 0 ? window : 5, traces: [], data: { t: [], v: [] } };
      this.mine.push(scope);
    }
    if (scope.traces.length >= MINE_LIMITS.traces) return false;
    scope.traces.push(trace);
    /* A new line begins now; what the others showed stays. */
    scope.data.v.push(scope.data.t.map(() => NaN));
    return true;
  }

  /** Take a readout off the learner's scope (an empty scope goes). */
  dropMine(thing: string, key: string): void {
    this.mine.forEach((m, i) => {
      const at = m.traces.findIndex((x) => x.thing === thing && x.key === key);
      if (at < 0) return;
      m.traces.splice(at, 1);
      m.data.v.splice(at, 1);
      if (m.traces.length === 0) this.mine.splice(i, 1);
    });
  }

  /** Is anything traced over time (the author's scopes, the learner's)? */
  get tracing(): boolean {
    return this.spec.scopes.length > 0 || this.mine.length > 0;
  }

  /** What flows into the part at this port ("id.port"): its branches that begin (+) or end (−) there — `undefined`: nothing computed. */
  flowAt(ref: string): number | undefined {
    const [id, name] = ref.split('.');
    const t = this.world.get(id ?? '');
    const branches = t?.kind.model?.branches ?? [];
    if (t === undefined || this.unit === null) return undefined;
    if (t.ends !== null) return toNum(t.env.through) * (t.ends[0] === ref ? 1 : -1);
    let sum = 0;
    let any = false;
    for (const b of branches) {
      if (b.from === name) { sum += toNum(t.env[b.through]); any = true; } else if (b.to === name) { sum -= toNum(t.env[b.through]); any = true; }
    }
    return any ? sum : undefined;
  }

  /** The value at a port ("id.port"), for the inspector — `undefined`: nothing is computed there. */
  levelAt(ref: string): number | undefined {
    return this.unit?.levelAt(this.jointOf(ref));
  }

  /** The rule kernel's state of the scene: the elements as records (kind, text, props, words) and the state. */
  ruleState(): RuleState {
    const elements: Record<string, Record<string, unknown>> = {};
    for (const t of this.elements()) {
      const props: Record<string, unknown> = { kind: t.kind.spec.name, text: this.textOf(t) };
      for (const p of t.kind.spec.props) if (p.name !== 'x' && p.name !== 'y') props[p.name] = toNum(t.env[p.name]);
      /* 2026-12-20 — what the part is computed to be, its states and their words, what is written in it, where it lies. */
      for (const n of [...t.kind.state, ...(t.kind.model?.unknowns ?? []), ...t.kind.lets, ...t.kind.words.map((w) => w.spec)]) props[n.name] = t.env[n.name];
      for (const f of this.sceneOf(t)?.fields ?? []) props[f.name] = t.env[f.name];
      if (t.place !== null) props.place = t.place.id;
      if (t.contents.length > 0) props.contents = t.contents.map((c) => c.id);
      Object.assign(props, t.data);
      elements[t.id] = props;
    }
    const state = typeof this.global.state === 'string' ? this.global.state : '';
    return { elements, ...(state === '' ? {} : { state }) };
  }

  private computeRules(): boolean {
    const before = this.ruleState();
    const sig = JSON.stringify(before);
    if (sig === this.signature) return false;
    const rules = this.spec.unit!.rules as unknown as Rules;
    let out: ReturnType<typeof runRules>;
    try { out = runRules(before, rules, undefined, 40); } catch { this.signature = sig; return false; }
    this.fired = out.fired;
    this.problems = out.problems;
    let changed = false;
    /* Removed, changed, made — in that order (a made element may take the place of one that went). */
    for (const t of this.elements()) if (!(t.id in out.state.elements)) { this.world.drop(t); changed = true; }
    for (const [id, props] of Object.entries(out.state.elements)) {
      const t = this.world.get(id);
      const nums: Record<string, number> = {};
      const words: Record<string, string> = {};
      for (const [k, v] of Object.entries(props)) {
        if (k === 'kind' || k === 'text' || k === 'place') continue;
        if (typeof v === 'number' && Number.isFinite(v)) nums[k] = v;
        else if (typeof v === 'string') words[k] = v;
      }
      if (typeof props.text === 'string' && props.text !== (t === undefined ? '' : this.textOf(t))) words.text = props.text;
      if (t === undefined) {
        const kind = typeof props.kind === 'string' ? props.kind : '';
        if (this.world.spawn(id, kind, nums, words, typeof props.place === 'string' ? props.place : null) !== null) changed = true;
        continue;
      }
      for (const [k, v] of Object.entries(nums)) if ((t.kind.props.has(k) || t.kind.state.some((s) => s.name === k)) && t.env[k] !== v) { t.env[k] = v; this.world.touch(k); changed = true; }
      const newWords = Object.entries(words).filter(([k, v]) => t.data[k] !== v && (k in t.data || t.env[k] !== v));
      if (newWords.length > 0) { this.world.setData(t, Object.fromEntries(newWords)); changed = true; }
    }
    const state = out.state.state ?? '';
    if (this.global.state !== state) { this.global.state = state; this.world.touch('state'); changed = true; }
    this.signature = JSON.stringify(this.ruleState());
    if (changed) this.sample();
    return changed;
  }

  /* -- the look ---------------------------------------------------------------------------------------------------- */

  /** Does a look mapping apply to this thing (`on`: links, elements, all, or kind names)? */
  applies(on: readonly string[], t: Thing): boolean {
    return on.some((o) => o === 'all' || (o === 'links' && t.ends !== null) || (o === 'elements' && t.ends === null) || o === t.kind.spec.name);
  }

  /** The value a look mapping shows at a thing — `null`: the mapping is absent or does not apply. */
  lookValue(key: LookKey, t: Thing): number | null {
    const i = this.lookAt(key, t);
    const e = i < 0 ? null : this.lookExprs[key][i] ?? null;
    if (e === null) return null;
    const v = toNum(e.run(t.env));
    return Number.isFinite(v) ? v : null;
  }

  /** Which of the mappings of a form counts for this thing: the first that applies (−1: none). */
  lookAt(key: LookKey, t: Thing): number {
    return this.spec.look[key].findIndex((m: LookMap) => this.applies(m.on, t));
  }

  /** The state of the whole scene (the worst issue of the circuit, or the state the rules give) — '' when none. */
  overall(): string {
    const all = typeof this.global.state === 'string' ? this.global.state : '';
    /* Where one builds from a box of parts, loose ends are no news. */
    return this.spec.parts.length > 0 && (all === 'open' || all === 'floating') ? '' : all;
  }

  /** The word and tone of a state: what the part's kind says, else what the kits and the world say — `null`: only the app has a word. */
  stateWord(value: string, t: Thing | null): { readonly label: string; readonly tone: Tone; readonly quiet?: boolean } | null {
    return t?.kind.spec.scene?.states.find((s) => s.name === value) ?? this.spec.unit?.states[value] ?? null;
  }

  calloutShown(i: number): boolean {
    const e = this.calloutShows[i];
    return e === null || e === undefined || truth(e.run(this.global));
  }

  /** The traces of the scopes, after a step of time (as close together as the screen can show). */
  trace(): void {
    const t = toNum(this.global.t);
    this.spec.scopes.forEach((s, i) => {
      const data = this.scopes[i];
      const last = data.t[data.t.length - 1];
      if (last !== undefined && t < last) { data.t.length = 0; for (const v of data.v) v.length = 0; } else if (last !== undefined && t - last < s.window / 600) return;
      data.t.push(t);
      this.scopeExprs[i].forEach((e, k) => { const v = e === null ? NaN : toNum(e.run(this.global)); data.v[k].push(Number.isFinite(v) ? v : NaN); });
      let gone = 0;
      while (gone < data.t.length - 2 && data.t[gone + 1] < t - s.window) gone += 1;
      if (gone > 200) { data.t.splice(0, gone); for (const v of data.v) v.splice(0, gone); }
    });
    for (const s of this.mine) {
      const data = s.data;
      const last = data.t[data.t.length - 1];
      if (last !== undefined && t < last) { data.t.length = 0; for (const v of data.v) v.length = 0; } else if (last !== undefined && t - last < s.window / 600) continue;
      data.t.push(t);
      s.traces.forEach((x, k) => { const v = this.readValue(x.thing, x.key); data.v[k]!.push(Number.isFinite(v) ? v : NaN); });
      let gone = 0;
      while (gone < data.t.length - 2 && data.t[gone + 1]! < t - s.window) gone += 1;
      if (gone > 200) { data.t.splice(0, gone); for (const v of data.v) v.splice(0, gone); }
    }
  }

  /* -- history ----------------------------------------------------------------------------------------------------- */

  /** Remember the history values now (after a change of the kernel, or a step of the simulation). */
  sample(): void {
    if (this.historyExprs.length === 0) return;
    this.changes += 1;
    const t = toNum(this.global.t);
    const at = t > 0 ? t : this.changes;
    this.historyExprs.forEach((e, i) => {
      if (e === null) return;
      const v = toNum(e.run(this.global));
      if (!Number.isFinite(v)) return;
      const list = this.history[i];
      const last = list[list.length - 1];
      if (last !== undefined && last.v === v && last.at === at) return;
      list.push({ at, v });
      if (list.length > 80) list.splice(0, list.length - 80);
    });
  }
}
