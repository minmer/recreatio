/**
 * 2026-10-18 — DIE DINGE EINER WELT UND IHRE ARTEN, ÜBERSETZT (die Welt
 * selbst: `liveWorld.ts`): wie ein Ding gespeichert und als Antwort
 * abgegeben wird, wie eine Art übersetzt wird, was von der Zeit abhängt, und
 * in welcher Reihenfolge die Rechnungen aller Dinge laufen.
 *
 * <b>Die Reihenfolge folgt aus dem, was jede Rechnung liest</b>
 * (`Expr.links`): die ganze Masse einer Belke braucht die ganze Masse jedes
 * Kindes, die Lage eines Gewichts die Lage der Belke, an der es hängt. Nach
 * jeder Änderung des Baus werden die Rechnungen aller Dinge einmal
 * topologisch sortiert — danach läuft jede genau einmal, nach allem, was sie
 * braucht. Niemand muss eine Reihenfolge angeben; ein Kreis wird gemeldet.
 */

import { appLang, tIn } from '../../core/i18n';
import type { Env, Expr } from './expr';
import { RELATIONS, SCENE_RELATIONS, SCENE_SETS, SETS, type KindSpec, type Mood, type PropSpec } from './liveModel';
import type { ModelRun } from './scene/unit';
import type { StateWordSpec } from './scene/unitModel';
import { SCENE_RESULTS } from './scene/model';

/** Ein Ding, wie es gespeichert, rückgängig gemacht und als Antwort abgegeben wird. */
export interface ThingShot {
  readonly id: string;
  readonly kind: string;
  readonly parent: string | null;
  readonly props: Readonly<Record<string, number>>;
  /** 2026-12-18 — a connection of a scene: its two ends (`id.port` or `id`). */
  readonly ends?: readonly [string, string];
  /** 2026-12-18 — the thing's words (scene elements made or changed by the rule kernel). */
  readonly data?: Readonly<Record<string, string>>;
  /** 2026-12-20 — a scene: the place it lies in; `tray`: it still lies in the box; `part`: which entry of the box of parts it came from. */
  readonly place?: string;
  readonly tray?: true;
  readonly part?: number;
  /** 2026-12-20 — what the learner wrote into its fields. */
  readonly fields?: Readonly<Record<string, string>>;
  /** Only to take back what cannot be undone otherwise (poured together): its states. */
  readonly state?: Readonly<Record<string, number>>;
}

/** 2026-12-20 — something done with parts that changes them for good (poured, heated …): which action, on what, how much, when. */
export interface ActShot {
  readonly name: string;
  readonly a: string;
  readonly b?: string;
  readonly value?: number;
  /** Before the beginning of the run: below 0. */
  readonly t: number;
  /** What the amounts it changed were before ("a.V", "b.V"). */
  readonly was?: Readonly<Record<string, number>>;
}

export interface WorldShot {
  readonly things: readonly ThingShot[];
  readonly acts?: readonly ActShot[];
  /** 2026-12-21 — a text lab: what was coloured, linked and built (`text/textRun.ts`, read by `readTextState`). */
  readonly text?: unknown;
}

/**
 * Ein Bau aus fremden Daten (eine Antwort, ein eingefügter Text) — nur, was
 * wie Dinge aussieht; der Rest fällt weg. Ob die Dinge erlaubt sind, sagt
 * erst die Welt, wenn sie ihn nachspielt.
 */
export function readShot(value: unknown): WorldShot | null {
  const text = typeof value === 'object' && value !== null && !Array.isArray(value) && typeof (value as { text?: unknown }).text === 'object' && (value as { text?: unknown }).text !== null ? (value as { text: unknown }).text : undefined;
  const list = Array.isArray(value) ? value : typeof value === 'object' && value !== null ? (value as { things?: unknown }).things ?? (text === undefined ? null : []) : null;
  if (!Array.isArray(list)) return null;
  const things = list.slice(0, 200).flatMap((raw): ThingShot[] => {
    if (typeof raw !== 'object' || raw === null) return [];
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.kind !== 'string') return [];
    const props: Record<string, number> = {};
    for (const [k, v] of Object.entries(typeof r.props === 'object' && r.props !== null ? r.props as Record<string, unknown> : {}).slice(0, 40)) {
      if (typeof v === 'number' && Number.isFinite(v)) props[k] = v;
    }
    const ends = Array.isArray(r.ends) && r.ends.length === 2 && r.ends.every((e) => typeof e === 'string' && e.length <= 70) ? [r.ends[0] as string, r.ends[1] as string] as const : null;
    return [{ id: r.id.slice(0, 32), kind: r.kind.slice(0, 32), parent: typeof r.parent === 'string' ? r.parent.slice(0, 32) : null, props, ...(ends === null ? {} : { ends }), ...dataOf(r.data), ...lyingOf(r) }];
  });
  const acts = (Array.isArray(value) ? [] : listOf((value as { acts?: unknown }).acts)).slice(0, 200).flatMap((raw): ActShot[] => {
    if (typeof raw !== 'object' || raw === null) return [];
    const r = raw as Record<string, unknown>;
    if (typeof r.name !== 'string' || typeof r.a !== 'string') return [];
    const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    return [{ name: r.name.slice(0, 32), a: r.a.slice(0, 32), ...(typeof r.b === 'string' ? { b: r.b.slice(0, 32) } : {}), ...(num(r.value) === null ? {} : { value: num(r.value)! }), t: Math.max(-1, num(r.t) ?? 0), ...(typeof r.was === 'object' && r.was !== null ? { was: Object.fromEntries(Object.entries(r.was).slice(0, 48).filter((e): e is [string, number] => num(e[1]) !== null)) } : {}) }];
  });
  return things.length === 0 && text === undefined ? null : { things, ...(acts.length === 0 ? {} : { acts }), ...(text === undefined ? {} : { text }) };
}

const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

const lyingOf = (r: Record<string, unknown>): Pick<ThingShot, 'place' | 'tray' | 'part' | 'fields'> => {
  const fields: Record<string, string> = {};
  if (typeof r.fields === 'object' && r.fields !== null && !Array.isArray(r.fields)) for (const [k, x] of Object.entries(r.fields).slice(0, 12)) if (typeof x === 'string' && k.length <= 32) fields[k] = x.slice(0, 120);
  return {
    ...(typeof r.place === 'string' ? { place: r.place.slice(0, 32) } : {}),
    ...(r.tray === true ? { tray: true as const } : {}),
    ...(typeof r.part === 'number' && Number.isInteger(r.part) && r.part >= 0 ? { part: r.part } : {}),
    ...(Object.keys(fields).length === 0 ? {} : { fields })
  };
};

const dataOf = (v: unknown): { data?: Record<string, string> } => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return {};
  const data: Record<string, string> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 12)) if (typeof x === 'string' && k.length <= 32) data[k] = x.slice(0, 120);
  return Object.keys(data).length === 0 ? {} : { data };
};

/** Was eine Welt melden kann — wie die Fehler des Programms. */
export interface WorldProblem {
  readonly where: string;
  readonly error: string;
  readonly source: string;
  readonly at: number;
}

export interface Assign {
  readonly name: string;
  readonly expr: Expr;
}

interface PropRun {
  readonly spec: PropSpec;
  readonly min: Expr | null;
  readonly max: Expr | null;
  readonly made: Expr | null;
  readonly when: Expr | null;
}

/** Eine Rechnung einer Art: ob sie von der Zeit abhängt, und ob die Raten sie brauchen (dann läuft sie in jedem Zwischenschritt). */
interface LetRun {
  readonly name: string;
  readonly expr: Expr;
  dynamic: boolean;
  stage: boolean;
}

export interface KindRun {
  readonly spec: KindSpec;
  readonly props: ReadonlyMap<string, PropRun>;
  readonly lets: readonly LetRun[];
  readonly state: readonly { readonly name: string; readonly init: Expr; readonly rate: Expr; readonly scale: number }[];
  readonly events: readonly { readonly when: Expr; readonly set: readonly Assign[]; readonly say: Expr | null; readonly mood: Mood }[];
  readonly drag: readonly Assign[];
  readonly tap: readonly Assign[];
  readonly readouts: readonly (Expr | null)[];
  /** Wann jede Anzeige zu sehen ist (`null`: immer). */
  readonly readoutShows: readonly (Expr | null)[];
  /** 2026-10-18 — wie ein Ding in der Bedienung heisst (`null`: nur die Art). */
  readonly brief: Expr | null;
  /** 2026-12-20 — a part of a scene: its equations, the words for its states, what is right, what stands under it. */
  readonly model: ModelRun | null;
  readonly words: readonly { readonly spec: StateWordSpec; readonly when: Expr | null; readonly say: Expr | null }[];
  readonly check: Expr | null;
  readonly fieldChecks: readonly (Expr | null)[];
  readonly caption: Expr | null;
}

export interface Thing {
  readonly id: string;
  readonly kind: KindRun;
  parent: Thing | null;
  children: Thing[];
  readonly env: Env;
  lock: true | ReadonlySet<string>;
  /** Je Ereignis der Art: scharf (wartet darauf, wahr zu werden)? */
  armed: boolean[];
  /** 2026-12-18 — a connection of a scene: its two ends (`id.port` or `id`) — `null`: an element. */
  ends: readonly [string, string] | null;
  /** 2026-12-18 — the thing's words (`data`), also in its env under their names. */
  data: Record<string, string>;
  /* 2026-12-20 — a scene: where it lies, what lies in it, the connections at it; the box it came from; what is written in it. */
  place: Thing | null;
  contents: Thing[];
  linked: Thing[];
  from: Thing | null;
  to: Thing | null;
  tray: boolean;
  part: number | null;
  written: Record<string, string>;
  /** The words for its states: which hold now, and for how long their condition has been true. */
  words: boolean[];
  wordFor: number[];
}

/** A new thing — it stands nowhere yet and hangs on nothing. */
export const newThing = (id: string, kind: KindRun, env: Env): Thing => ({
  id, kind, parent: null, children: [], env, lock: new Set(), armed: kind.events.map(() => true), ends: null, data: {},
  place: null, contents: [], linked: [], from: null, to: null, tray: false, part: null, written: {}, words: kind.words.map(() => false), wordFor: kind.words.map(() => 0)
});

/** Eine Rechnung eines Dings, an ihrer Stelle in der Reihenfolge. */
export interface Step {
  readonly t: Thing;
  readonly l: LetRun;
}

export const ZERO: Expr = { source: '0', run: () => 0, reads: [], constant: true, links: [] };

/** Womit eine Art übersetzt wird — die Namen eines Dings, und wohin ein Fehler geht. */
interface Compiler {
  /** `back`: a check or a display — its words may look back over time (`max(i)`). */
  readonly compile: (source: string, where: string, back?: boolean) => Expr | null;
  readonly compileText: (source: string, where: string, back?: boolean) => Expr | null;
  readonly report: (problem: WorldProblem) => void;
  readonly kindNames: ReadonlySet<string>;
}

/** Zuweisungen einer Art (Ziehen, Antippen, Ereignis) — nur an ihre eigenen Eigenschaften und Grössen. */
function assigns(c: Compiler, set: Readonly<Record<string, string>>, kind: KindSpec, where: string): Assign[] {
  const own = new Set([...kind.props.map((p) => p.name), ...kind.state.map((s) => s.name)]);
  const out: Assign[] = [];
  for (const [name, source] of Object.entries(set)) {
    if (!own.has(name)) { c.report({ where, error: tIn(appLang(), 'pageMotion.things.notOwn', { name, kind: kind.name }), source: name, at: 0 }); continue; }
    const expr = c.compile(source, `${where} „${name}"`);
    if (expr !== null) out.push({ name, expr });
  }
  return out;
}

/** Eine Art übersetzen — einmal, wenn das Bild gebaut wird. */
export function compileKind(k: KindSpec, c: Compiler): KindRun {
  const where = `world.kinds „${k.name}"`;
  const props = new Map<string, PropRun>(k.props.map((p) => [p.name, {
    spec: p,
    min: p.min === null ? null : c.compile(p.min, `${where}.props „${p.name}".min`),
    max: p.max === null ? null : c.compile(p.max, `${where}.props „${p.name}".max`),
    made: p.new === null ? null : c.compile(p.new, `${where}.props „${p.name}".new`),
    when: p.when === null ? null : c.compile(p.when, `${where}.props „${p.name}".when`)
  }]));
  for (const name of [...k.edit, ...Object.keys(k.drag ?? {})]) {
    if (!props.has(name) && !k.state.some((s) => s.name === name)) c.report({ where, error: tIn(appLang(), 'pageMotion.things.notProp', { name }), source: name, at: 0 });
  }
  if (k.scene !== null) for (const x of [...k.props, ...k.lets, ...k.state]) if (SCENE_RESULTS.has(x.name)) c.report({ where, error: tIn(appLang(), 'pageMotion.things.sceneName', { name: x.name }), source: x.name, at: 0 });
  for (const name of k.add) if (!c.kindNames.has(name)) c.report({ where: `${where}.can.add`, error: tIn(appLang(), 'pageMotion.things.noKind', { name }), source: name, at: 0 });
  return {
    spec: k,
    props,
    lets: k.lets.map((l) => ({ name: l.name, expr: c.compile(l.value, `${where}.let „${l.name}"`) ?? ZERO, dynamic: false, stage: false })),
    state: k.state.map((s) => ({ name: s.name, init: c.compile(s.value, `${where}.state „${s.name}".value`) ?? ZERO, rate: c.compile(s.rate, `${where}.state „${s.name}".rate`) ?? ZERO, scale: s.scale })),
    events: k.events.map((e, i) => ({
      when: c.compile(e.when, `${where}.events[${i}].when`) ?? ZERO,
      set: assigns(c, e.set, k, `${where}.events[${i}].set`),
      say: e.say === '' ? null : c.compileText(e.say, `${where}.events[${i}].say`),
      mood: e.mood
    })),
    drag: k.drag === null ? [] : assigns(c, k.drag, k, `${where}.drag`),
    tap: k.tap === null ? [] : assigns(c, k.tap.set, k, `${where}.tap`),
    readouts: k.readouts.map((r, i) => c.compile(r.value, `${where}.readouts[${i}]`, true)),
    readoutShows: k.readouts.map((r, i) => (r.show === null ? null : c.compile(r.show, `${where}.readouts[${i}].show`))),
    brief: k.brief === '' ? null : c.compileText(k.brief, `${where}.brief`),
    model: modelRun(k, c, where),
    words: (k.scene?.states ?? []).map((s) => ({
      spec: s,
      when: s.when === null ? null : c.compile(s.when, `${where}.states „${s.name}".when`),
      say: s.say === '' ? null : c.compileText(s.say, `${where}.states „${s.name}".say`)
    })),
    check: k.scene?.check == null ? null : c.compile(k.scene.check, `${where}.check`, true),
    fieldChecks: (k.scene?.fields ?? []).map((f) => (f.check === null ? null : c.compile(f.check, `${where}.fields „${f.name}".check`, true))),
    caption: k.scene === null || k.scene.caption === '' ? null : c.compileText(k.scene.caption, `${where}.caption`)
  };
}

/** 2026-12-20 — the equations of a part, ready for the unit (`scene/unit.ts`). */
function modelRun(k: KindSpec, c: Compiler, where: string): ModelRun | null {
  const m = k.scene?.model ?? null;
  if (m === null) return null;
  return {
    spec: m,
    branches: m.branches.map((b, i) => ({ from: b.from, to: b.to, through: b.through, across: b.across, closes: b.closes === null ? null : c.compile(b.closes, `${where}.model.branches[${i}].closes`) })),
    unknowns: m.unknowns.map((u) => ({ name: u.name, start: c.compile(u.start, `${where}.model.unknowns „${u.name}".start`) ?? ZERO, scale: u.scale })),
    equations: m.equations.map((e, i) => ({ left: c.compile(e.left, `${where}.model.equations[${i}]`) ?? ZERO, right: c.compile(e.right, `${where}.model.equations[${i}]`) ?? ZERO })),
    reading: m.reading === null ? null : c.compile(m.reading, `${where}.model.reading`)
  };
}

/**
 * WAS VON DER ZEIT ABHÄNGT (einer Grösse der Simulation — eines Dings oder
 * des Bildes —, durch die Rechnungen hindurch) und was davon die Raten
 * brauchen: nur das läuft in den Zwischenschritten von Runge-Kutta.
 */
export function classify(kinds: readonly KindRun[], globalDynamic: ReadonlySet<string>): void {
  const dynamic = new Set<string>([...globalDynamic, 't']);
  for (const k of kinds) for (const s of k.state) dynamic.add(s.name);
  let grew = true;
  while (grew) {
    grew = false;
    for (const k of kinds) {
      for (const l of k.lets) {
        if (!l.dynamic && l.expr.reads.some((r) => dynamic.has(r))) { l.dynamic = true; grew = true; }
        if (l.dynamic && !dynamic.has(l.name)) { dynamic.add(l.name); grew = true; }
      }
    }
  }
  const byName = new Map<string, LetRun[]>();
  for (const k of kinds) for (const l of k.lets) byName.set(l.name, [...(byName.get(l.name) ?? []), l]);
  const needed = new Set<string>();
  const queue = kinds.flatMap((k) => k.state.flatMap((s) => s.rate.reads));
  while (queue.length > 0) {
    const name = queue.pop()!;
    if (needed.has(name)) continue;
    needed.add(name);
    for (const l of byName.get(name) ?? []) queue.push(...l.expr.reads);
  }
  for (const k of kinds) for (const l of k.lets) l.stage = l.dynamic && needed.has(l.name);
}

const SET_STEPS: ReadonlySet<string> = new Set<string>([...SETS, ...SCENE_SETS]);
const RELATION_STEPS: ReadonlySet<string> = new Set<string>([...RELATIONS, ...SCENE_RELATIONS]);

/** Der Bau, über den ein Weg geht: alle Dinge (Eltern vor Kindern), die obersten, je Kennung. */
export interface Tree {
  readonly preorder: readonly Thing[];
  readonly roots: readonly Thing[];
  readonly byId: ReadonlyMap<string, Thing>;
}

function below(t: Thing): Thing[] {
  const out: Thing[] = [];
  const walk = (x: Thing) => { for (const c of x.children) { out.push(c); walk(c); } };
  walk(t);
  return out;
}

/** Die Dinge, die ein Weg (`children>parent`) von einem Ding aus erreicht — `outer` ist, wer die innerste Menge gefragt hat. */
export function walk(tree: Tree, t: Thing, path: readonly string[]): readonly Thing[] {
  let set: readonly Thing[] = [t];
  const askers: (readonly Thing[])[] = [];
  for (const step of path) {
    const before = set;
    if (step === 'self') continue;
    if (step === 'parent') set = set.flatMap((x) => (x.parent === null ? [] : [x.parent]));
    else if (step === 'root') set = set.map((x) => { let r = x; while (r.parent !== null) r = r.parent; return r; });
    else if (step === 'outer') set = askers.length === 0 ? [] : askers[askers.length - 1];
    else if (step === 'children') set = set.flatMap((x) => x.children);
    else if (step === 'descendants') set = set.flatMap((x) => below(x));
    else if (step === 'siblings') set = set.flatMap((x) => (x.parent?.children ?? tree.roots).filter((y) => y !== x));
    else if (step === 'others') set = set.flatMap((x) => tree.preorder.filter((y) => y !== x && y.kind === x.kind));
    else if (step === 'things') set = tree.preorder;
    /* 2026-12-20 — a scene: what lies here, the connections here; where it lies, the ends of a connection (else a thing of that name). */
    else if (step === 'contents') set = set.flatMap((x) => x.contents);
    else if (step === 'linked') set = set.flatMap((x) => x.linked);
    else if (step === 'incoming') set = set.flatMap((x) => x.linked.filter((l) => l.to === x));
    else if (step === 'outgoing') set = set.flatMap((x) => x.linked.filter((l) => l.from === x));
    else if (step === 'content' || step === 'place' || step === 'from' || step === 'to') {
      const named = tree.byId.get(step);
      set = set.flatMap((x) => { const y = (step === 'content' ? x.contents[0] : step === 'place' ? x.place : step === 'from' ? x.from : x.to) ?? named; return y === undefined ? [] : [y]; });
    }
    else if (step.startsWith('@')) { const u = tree.byId.get(step.slice(1)); set = u === undefined ? [] : [u]; }
    else set = tree.preorder.filter((x) => x.kind.spec.name === step);
    if (SET_STEPS.has(step) || (!RELATION_STEPS.has(step) && !step.startsWith('@'))) askers.push(before);
    if (set.length > 1) set = [...new Set(set)];
  }
  return set;
}

/**
 * DIE REIHENFOLGE DER RECHNUNGEN: jede Rechnung jedes Dings nach allem, was
 * sie liest (die eigenen, die der Kinder, des Elternteils, eines Dings beim
 * Namen). Ein Kreis (zwei Rechnungen, die einander brauchen) wird gemeldet
 * und in der Reihenfolge der Liste gerechnet.
 */
export function sortLets(tree: Tree, report: (problem: WorldProblem) => void): { order: Step[]; dynOrder: Step[]; stageOrder: Step[] } {
  const steps: Step[] = [];
  const at = new Map<Thing, Map<string, number>>();
  for (const t of tree.preorder) {
    const own = new Map<string, number>();
    for (const l of t.kind.lets) { own.set(l.name, steps.length); steps.push({ t, l }); }
    at.set(t, own);
  }
  const next: number[][] = steps.map(() => []);
  const need = steps.map(() => 0);
  steps.forEach(({ t, l }, i) => {
    for (const link of l.expr.links) {
      const path = link.split('>');
      const name = path.pop()!;
      for (const u of walk(tree, t, path)) {
        const j = at.get(u)?.get(name);
        if (j === undefined || j === i) continue;
        next[j].push(i);
        need[i] += 1;
      }
    }
  });
  const order: number[] = [];
  need.forEach((n, i) => { if (n === 0) order.push(i); });
  for (let q = 0; q < order.length; q += 1) {
    for (const k of next[order[q]]) { need[k] -= 1; if (need[k] === 0) order.push(k); }
  }
  if (order.length < steps.length) {
    const done = new Set(order);
    const stuck = steps.find((_, i) => !done.has(i))!;
    report({ where: `world.kinds „${stuck.t.kind.spec.name}".let „${stuck.l.name}"`, error: tIn(appLang(), 'pageMotion.things.cycle'), source: stuck.l.name, at: 0 });
    steps.forEach((_, i) => { if (!done.has(i)) order.push(i); });
  }
  const sorted = order.map((i) => steps[i]);
  return { order: sorted, dynOrder: sorted.filter((s) => s.l.dynamic), stageOrder: sorted.filter((s) => s.l.stage) };
}
