/**
 * 2026-10-18 — DIE WELT, GERECHNET (`liveModel.ts` sagt, was darin ist; das
 * Programm (`liveRun.ts`) lässt die Zeit laufen; `LiveDrawing.tsx` zeichnet).
 *
 * <b>Jedes Ding hat seine eigene Umgebung</b>: seine Eigenschaften, seine
 * Rechnungen, seine Grössen der Simulation und was es von sich weiss (`isroot`,
 * `depth`, `index`, `selected`, `nchildren`). Ihr Prototyp ist die Umgebung des
 * ganzen Bildes — `g` oder `tol` findet jedes Ding dort. Dazu, unter Schlüsseln
 * mit `$`, die kein Ausdruck nennen kann: sein Elternteil, seine Kinder, seine
 * Wurzel, seine Art (`expr.ts` geht darüber für `parent.x` und `sum(children, …)`).
 *
 * <b>In welcher Reihenfolge gerechnet wird</b>, folgt aus dem, was jede
 * Rechnung liest (`liveThings.ts`). Was nur von Eigenschaften abhängt, wird
 * nicht in jedem Schritt der Simulation neu gerechnet, sondern nur, wenn sich
 * etwas geändert hat; in den Zwischenschritten nur, was die Raten brauchen.
 *
 * <b>Jede Änderung geht durch die Regeln der Welt</b>: darf man das hier
 * (Art, Welt, Sperre, `when`), liegt der Wert in seinen Grenzen (die
 * Rechnungen sein dürfen), bleibt Abstand zu den Geschwistern (`apart`), gibt
 * es zu viele Dinge oder zu tiefe Bäume. So prüft dieselbe Welt eine Antwort
 * in Cogita: die Änderungen des Lernenden werden noch einmal durch genau diese
 * Regeln geschickt — eine gesperrte Masse bleibt gesperrt, auch wenn jemand
 * sie in die Antwort schreibt.
 *
 * <b>2026-10-18 — was gegeben ist und was man ändert</b>: jedes Ding weiss es
 * (`can`, je Eigenschaft `can.pos`), damit seine Art es zeigen kann (ein
 * gesperrtes Gewicht grau, ein verschiebbares mit Pfeilen); die Bedienung
 * nennt die Dinge so, wie ihre Art sagt (`brief`: „Ciężarek 2 kg").
 */

import { clamp } from './motion';
import { compile, compileText, isExprError, toNum, truth, type CompileOptions, type Env, type Expr, type KitFunction, type Val, type WorldLinks } from './expr';
import { THING_BUILTINS, type KindSpec, type Mood, type PropSpec, type WorldSpec } from './liveModel';
import { classify, compileKind, newThing, sortLets, walk as walkTree, type ActShot, type KindRun, type Step, type Thing, type ThingShot, type WorldProblem, type WorldShot } from './liveThings';
import { SCENE_NAMES } from './scene/model';
import { readNumber } from './scene/marks';
import { MEASURES, type Measures } from './scene/measure';
import { SceneActions } from './scene/actions';
import { SceneRun, sceneDataNames } from './scene/run';

const UNDO_DEPTH = 60;

/** Ohne Rundungsreste — ein kleiner Wert (47 µF in Farad) behält seine Stellen. */
const tidy = (v: number, steps: number): number => (Math.abs(v) < 1e-3 ? Number(v.toPrecision(9)) : Math.round(v * steps) / steps);

/** The ports whose quantities a kind may name (`plus.v`): its own, the two ends of a connection, or „port". */
function portsOfKind(k: KindSpec): ReadonlySet<string> | undefined {
  const sc = k.scene;
  if (sc === null || sc.model === null) return undefined;
  return new Set(sc.link !== null ? ['a', 'b'] : sc.ports.length === 0 ? ['port'] : sc.ports.map((p) => p.name));
}

/** 2026-12-20 — which ports and which quantities at them there are in a scene (`t1.c.i` in a goal, on the oscilloscope). */
export function jointsOf(spec: WorldSpec | null): CompileOptions['joints'] {
  const domains = spec?.scene?.unit?.domains ?? [];
  if (spec === null || domains.length === 0) return undefined;
  return { ports: new Set(spec.kinds.flatMap((k) => [...(portsOfKind(k) ?? [])])), quantities: new Set(domains.flatMap((d) => [d.across.name, ...(d.through === null ? [] : [d.through.name])])) };
}

/** What a compiled expression may use besides the names: the ports of its part, and whose history its words look back on. */
interface Within {
  readonly ports?: ReadonlySet<string>;
  readonly back?: () => readonly Env[];
}

const links = (env: Env): { -readonly [K in keyof WorldLinks]: WorldLinks[K] } => env as unknown as { -readonly [K in keyof WorldLinks]: WorldLinks[K] };

export class World {
  readonly kinds = new Map<string, KindRun>();
  things: Thing[] = [];
  /** Eltern vor Kindern — so wird gezeichnet. */
  private preorder: Thing[] = [];
  private roots: Thing[] = [];
  private readonly byId = new Map<string, Thing>();
  private readonly index: { all: Env[]; roots: Env[]; byKind: Map<string, Env[]>; byId: Map<string, Env>; outer: Env[] } =
    { all: [], roots: [], byKind: new Map(), byId: new Map(), outer: [] };
  /** Die Rechnungen aller Dinge in ihrer Reihenfolge — alle, die von der Zeit abhängen, die die Raten brauchen. */
  private order: Step[] = [];
  private dynOrder: Step[] = [];
  private stageOrder: Step[] = [];
  /** Zählt, wann sich der Bau geändert hat (andere Dinge, andere Eltern) — dann wird neu gezeichnet. */
  version = 0;
  /** 2026-12-21 — counts every change of the parts and their values that is not time passing (who solves ahead begins anew then). */
  revision = 0;
  private shape = '';
  selected: string | null = null;
  /**
   * WAS SICH SEIT DEM LETZTEN BILD GEÄNDERT HAT: die Namen — nur die Teile, die
   * sie lesen, werden neu geschrieben (ein Zahnrad dreht seine Gruppe, die
   * Zähne darin bleiben, wie sie sind) —, oder, nach einem neuen Stand, alles.
   */
  private readonly touched = new Set<string>();
  private everything = true;
  /** Die Namen der Grössen der Simulation aller Arten — nach jedem Schritt geändert. */
  private readonly stateNames: ReadonlySet<string>;
  private readonly undoStack: WorldShot[] = [];
  private readonly redoStack: WorldShot[] = [];
  /** „Ponów", solange eine Änderung noch zurückgenommen werden kann (eine verletzte Regel). */
  private parked: WorldShot[] = [];
  /** Der Anfang dieser Aufgabe — dorthin führt „Od nowa" (eine neue Aufgabe zieht einen neuen). */
  private initial: WorldShot = { things: [] };
  private readonly locks = new Map<string, true | ReadonlySet<string>>();
  /** 2026-10-18 — Eigenschaften der Dinge als Rechnung aus den Werten des Bildes (je Kennung). */
  private readonly exprs = new Map<string, Map<string, Expr>>();
  /** Die Grössen der Simulation aller Dinge, der Reihe nach — für Runge-Kutta. */
  slots: { readonly thing: Thing; readonly name: string; readonly rate: Expr }[] = [];
  /** Was ein Ereignis eines Dings gesagt hat (das Programm zeigt es). */
  said: { text: string; mood: Mood } | null = null;
  /** Die Namen, die in einem Ding gelten (für das Übersetzen von Teilen einer Art). */
  readonly thingNames: ReadonlySet<string>;
  /** Die Namen, die ein Ding SELBST hat (alle Arten zusammen) — sie verdecken einen gleichnamigen Wert des Bildes. */
  private readonly ownNames: ReadonlySet<string>;
  readonly kindNames: ReadonlySet<string>;
  /** 2026-12-18 — the scene of this world (ports, connections, space, kernel — `scene/run.ts`); `null`: a world as before. */
  readonly scene: SceneRun | null = null;
  /** 2026-12-20 — what can be done with parts (pour, heat, replace), and what was done. */
  readonly actions: SceneActions | null = null;
  acts: ActShot[] = [];
  /** Before the things compute for another moment of time: the values of the drawing that depend on it (set by the program). */
  before: (() => void) | null = null;
  private readonly functions: ReadonlyMap<string, KitFunction> | undefined;
  private readonly measures: Measures | null;
  private readonly joints: CompileOptions['joints'];
  /** 2026-12-20 — where a thing's own quantities begin when it says so itself (a capacitor already charged). */
  private readonly starts = new Map<string, Readonly<Record<string, number>>>();

  constructor(
    readonly spec: WorldSpec,
    private readonly global: Env,
    globalNames: ReadonlySet<string>,
    private readonly report: (problem: WorldProblem) => void,
    options: {
      readonly fixed?: Readonly<Record<string, number>>; readonly random?: () => number; readonly dynamic?: ReadonlySet<string>;
      readonly functions?: ReadonlyMap<string, KitFunction>; readonly measures?: Measures | null;
    } = {}
  ) {
    this.functions = options.functions;
    this.measures = options.measures ?? null;
    this.kindNames = new Set(spec.kinds.map((k) => k.name));
    this.joints = jointsOf(spec);
    const own = new Set<string>([...THING_BUILTINS, 'px', 'py']);
    for (const k of spec.kinds) {
      for (const p of k.props) own.add(p.name);
      for (const l of k.lets) own.add(l.name);
      for (const s of k.state) own.add(s.name);
    }
    /* 2026-12-18 — a scene writes kernel results and places into every thing; elements carry words (`data`). */
    if (spec.scene !== null) for (const name of [...SCENE_NAMES, ...sceneDataNames(spec)]) own.add(name);
    this.ownNames = own;
    this.thingNames = new Set([...globalNames, ...own]);
    this.stateNames = new Set(spec.kinds.flatMap((k) => k.state.map((x) => x.name)));
    links(global).$world = this.index;

    for (const k of spec.kinds) {
      const ports = portsOfKind(k);
      const within = (back?: boolean): Within => ({ ports, back: back === true ? () => this.things.filter((t) => t.kind.spec.name === k.name).map((t) => t.env) : undefined });
      this.kinds.set(k.name, compileKind(k, {
        compile: (source, where, back) => this.compile(source, where, [], within(back)),
        compileText: (source, where, back) => this.compileText(source, where, [], within(back)),
        report, kindNames: this.kindNames
      }));
    }
    classify([...this.kinds.values()], options.dynamic ?? new Set());

    /* Eigenschaften als Rechnung (`"m": "=a"`): aus den Werten des Bildes — nicht aus anderen Dingen, die es dann noch nicht gibt. */
    const drawingOnly: CompileOptions = { known: (name) => globalNames.has(name), kinds: this.kindNames };
    for (const t of spec.things) {
      if (Object.keys(t.start).length > 0) this.starts.set(t.id, t.start);
      this.locks.set(t.id, t.lock === true ? true : new Set(t.lock));
      for (const [name, source] of Object.entries(t.exprs)) {
        const made = compile(source, drawingOnly);
        if (isExprError(made)) { report({ where: `world.things „${t.id}".${name}`, error: made.error, source: made.source, at: made.at }); continue; }
        const own = this.exprs.get(t.id) ?? new Map<string, Expr>();
        own.set(name, made);
        this.exprs.set(t.id, own);
      }
    }
    if (spec.scene !== null) {
      this.scene = new SceneRun(this, spec.scene, (source, where, back) => this.compile(source, where, [], { back }), global);
      if ((spec.scene.unit?.actions.length ?? 0) > 0) this.actions = new SceneActions(this, spec.scene.unit!.actions);
    }
    this.startWith(options.random ?? Math.random, options.fixed ?? {});
  }

  /**
   * DIE DINGE EINER AUFGABE, wie das Dokument sie sagt: Zahlen, Zufall (auf
   * den Schritt der Eigenschaft gerastet), Rechnungen aus den Werten des
   * Bildes — was feststeht (in Cogita: der Zufall dieses Versuchs), gewinnt.
   * Danach in ihren Grenzen; das ist der Anfang, zu dem „Od nowa" führt, und
   * was vorher geändert wurde, lässt sich nicht mehr zurücknehmen.
   */
  startWith(random: () => number, fixed: Readonly<Record<string, number>> = {}): void {
    const shots: ThingShot[] = this.spec.things.map((t) => {
      const props: Record<string, number> = { ...t.props };
      for (const [name, [a, b]] of Object.entries(t.random)) {
        const step = this.kinds.get(t.kind)?.props.get(name)?.spec.step ?? null;
        let v = a + random() * (b - a);
        if (step !== null) v = Math.round(v / step) * step;
        props[name] = Math.round(v * 1e9) / 1e9;
      }
      for (const [name, e] of this.exprs.get(t.id) ?? []) {
        const v = toNum(e.run(this.global));
        if (Number.isFinite(v)) props[name] = Math.round(v * 1e9) / 1e9;
      }
      for (const [key, v] of Object.entries(fixed)) {
        const dot = key.indexOf('.');
        if (dot > 0 && key.slice(0, dot) === t.id && Number.isFinite(v)) props[key.slice(dot + 1)] = v;
      }
      const own = t.scene;
      const fields = Object.fromEntries(Object.entries(own?.fields ?? {}).filter(([, f]) => f.value !== '').map(([name, f]) => [name, f.value]));
      return {
        id: t.id, kind: t.kind, parent: t.parent, props, ...(t.ends === null ? {} : { ends: t.ends }), ...(Object.keys(t.data).length === 0 ? {} : { data: t.data }),
        ...(own?.place == null ? {} : { place: own.place }), ...(own?.tray === true && own.place === null ? { tray: true as const } : {}), ...(Object.keys(fields).length === 0 ? {} : { fields })
      };
    });
    this.undoStack.length = 0;
    this.redoStack.length = 0;
    this.parked = [];
    this.restore({ things: shots });
    for (const th of this.preorder) for (const name of th.kind.props.keys()) this.fit(th, name, toNum(th.env[name]), false);
    this.evalLets('all');
    this.markCan();
    this.initial = this.snapshot();
  }

  /** Was in dieser Aufgabe gezogen oder gerechnet wurde (`ding.eigenschaft`) — so hält Cogita einen Versuch fest. */
  drawn(): Record<string, number> {
    const out: Record<string, number> = {};
    const at = new Map(this.initial.things.map((t) => [t.id, t]));
    for (const t of this.spec.things) {
      for (const name of [...Object.keys(t.random), ...(this.exprs.get(t.id)?.keys() ?? [])]) {
        const v = at.get(t.id)?.props[name];
        if (typeof v === 'number') out[`${t.id}.${name}`] = v;
      }
    }
    return out;
  }

  /** Zieht die Welt selbst etwas, das noch nicht feststeht? */
  drawsRandom(fixed: Readonly<Record<string, number>>): boolean {
    return this.spec.things.some((t) => Object.keys(t.random).some((name) => !(`${t.id}.${name}` in fixed)));
  }

  /* -- Übersetzen ----------------------------------------------------------------- */

  private options(extra: readonly string[] = [], within: Within = {}): CompileOptions {
    const own = extra.length === 0 ? this.thingNames : new Set([...this.thingNames, ...extra]);
    const { measures } = this;
    const { back } = within;
    return {
      known: (name) => own.has(name), kinds: this.kindNames, functions: this.functions, ports: within.ports, joints: this.joints,
      ...(measures === null || back === undefined ? {} : { measure: { arity: MEASURES, make: (name: string, args: readonly ((env: Env) => Val)[], nested: boolean) => measures.make(name, args, nested, back) } })
    };
  }

  /** Ein Ausdruck im Ding einer Art — mit allen Namen der Welt; ein Fehler wird gemeldet, gerechnet wird trotzdem. */
  compile(source: string, where: string, extra: readonly string[] = [], within: Within = {}): Expr | null {
    const made = compile(source, this.options(extra, within));
    if (!isExprError(made)) return made;
    this.report({ where, error: made.error, source: made.source, at: made.at });
    const loose = compile(source, { kinds: this.kindNames, functions: this.functions, ports: within.ports, joints: this.joints });
    return isExprError(loose) ? null : loose;
  }

  /** 2026-12-20 — the ports an expression of this kind's shapes may name (`c.i`). */
  within(kind: string | undefined): Within {
    const spec = kind === undefined ? undefined : this.kinds.get(kind)?.spec;
    return spec === undefined ? {} : { ports: portsOfKind(spec) };
  }

  compileText(source: string, where: string, extra: readonly string[] = [], within: Within = {}): Expr | null {
    const made = compileText(source, this.options(extra, within));
    if (!isExprError(made)) return made;
    this.report({ where, error: made.error, source: made.source, at: made.at });
    return null;
  }

  /* -- Der Bau ---------------------------------------------------------------------- */

  private newEnvFor(id: string, kind: KindRun): Env {
    const env = Object.create(this.global) as Env;
    for (const name of this.ownNames) env[name] = 0;
    for (const p of kind.spec.props) env[p.name] = p.value;
    for (const f of kind.spec.scene?.fields ?? []) env[f.name] = '';
    env.px = 0;
    env.py = 0;
    const l = links(env);
    l.$kind = kind.spec.name;
    (env as unknown as { $id: string }).$id = id;
    return env;
  }

  /** 2026-12-18 — a thing's words into its env (under their names). */
  private writeData(t: Thing, data: Readonly<Record<string, string>> | undefined): void {
    for (const key of Object.keys(t.data)) if (!(data !== undefined && key in data)) t.env[key] = '';
    t.data = { ...(data ?? {}) };
    for (const [key, v] of Object.entries(t.data)) if (this.ownNames.has(key)) t.env[key] = v;
    /* 2026-12-20 — the words of a part, for its shapes and its caption („{text}"). */
    if (this.spec.scene !== null) t.env.text = t.data.text ?? this.spec.things.find((s) => s.id === t.id)?.text ?? '';
  }

  /** 2026-12-20 — what is written into a thing's fields (a number as a number; '' while there is nothing to read). */
  private writeFields(t: Thing, fields: Readonly<Record<string, string>> | undefined): void {
    t.written = { ...(fields ?? {}) };
    for (const f of t.kind.spec.scene?.fields ?? []) {
      const said = t.written[f.name] ?? '';
      const n = f.type === 'number' ? readNumber(said) : NaN;
      const v = f.type !== 'number' ? said : Number.isFinite(n) ? n : '';
      if (t.env[f.name] !== v) { t.env[f.name] = v; this.touched.add(f.name); }
    }
  }

  /** 2026-12-20 — a scene: what lies where, and which connections an element has. */
  private relate(): void {
    for (const t of this.preorder) {
      t.contents = [];
      t.linked = [];
      if (t.place !== null && (this.byId.get(t.place.id) !== t.place || t.place.kind.spec.scene?.slot == null)) t.place = null;
    }
    const at = (ref: string) => this.byId.get(ref.split('.')[0]!) ?? null;
    for (const t of this.preorder) {
      t.place?.contents.push(t);
      t.from = t.ends === null ? null : at(t.ends[0]);
      t.to = t.ends === null ? null : at(t.ends[1]);
      t.from?.linked.push(t);
      if (t.to !== t.from) t.to?.linked.push(t);
    }
    for (const t of this.preorder) {
      const l = links(t.env);
      l.$place = t.place?.env;
      l.$contents = t.kind.spec.scene?.slot == null ? undefined : t.contents.map((c) => c.env);
      l.$links = t.ends === null ? t.linked.map((x) => x.env) : undefined;
      l.$from = t.from?.env;
      l.$to = t.to?.env;
      t.env.filled = t.contents.length;
      t.env.placed = t.place === null ? 0 : 1;
    }
  }

  /** Eltern, Kinder, Reihenfolgen, das Verzeichnis und was jedes Ding von sich weiss — nach jeder Änderung des Baus. */
  private relink(): void {
    this.revision += 1;
    this.roots = this.things.filter((t) => t.parent === null);
    this.preorder = [];
    const walk = (t: Thing, depth: number, root: Thing) => {
      this.preorder.push(t);
      const l = links(t.env);
      l.$parent = t.parent?.env;
      l.$children = t.children.map((c) => c.env);
      l.$root = root.env;
      t.env.isroot = t.parent === null ? 1 : 0;
      t.env.depth = depth;
      t.env.nchildren = t.children.length;
      t.env.selected = t.id === this.selected ? 1 : 0;
      t.children.forEach((c, i) => { c.env.index = i; walk(c, depth + 1, root); });
    };
    this.roots.forEach((r, i) => { r.env.index = i; walk(r, 0, r); });
    this.index.all = this.preorder.map((t) => t.env);
    this.index.roots = this.roots.map((t) => t.env);
    this.index.byKind = new Map();
    for (const t of this.preorder) {
      const list = this.index.byKind.get(t.kind.spec.name) ?? [];
      list.push(t.env);
      this.index.byKind.set(t.kind.spec.name, list);
    }
    this.index.byId = new Map(this.preorder.map((t) => [t.id, t.env]));
    if (this.spec.scene !== null) this.relate();
    /* 2026-12-20 — parts with equations: their quantities go through time with the unit of the scene (`scene/unit.ts`). */
    this.slots = this.scene?.computes === true ? [] : this.preorder.flatMap((t) => t.kind.state.map((s) => ({ thing: t, name: s.name, rate: s.rate })));
    this.global.nthings = this.preorder.length;
    ({ order: this.order, dynOrder: this.dynOrder, stageOrder: this.stageOrder } = sortLets({ preorder: this.preorder, roots: this.roots, byId: this.byId }, this.report));
    /* 2026-12-20 — in a scene also what lies in the box and what lies in which place: the drawing has other parts then, in another order. */
    const shape = this.preorder.map((t) => `${t.id}:${t.kind.spec.name}:${t.parent?.id ?? ''}${t.tray ? ':box' : t.place === null ? '' : `:${t.place.id}`}`).join('|');
    if (shape !== this.shape) { this.shape = shape; this.version += 1; }
    this.everything = true;
    this.markCan();
    this.scene?.relinked();
  }

  /**
   * WAS MAN AN JEDEM DING ÄNDERN DARF: `can` (irgendetwas — ziehen,
   * einstellen) und je Eigenschaft `can.pos`. Es ändert sich nur mit dem Bau
   * (oder einem `when`) — dann wird alles neu geschrieben.
   */
  private markCan(): void {
    for (const t of this.preorder) {
      const drag = this.canDrag(t);
      const own: Record<string, number> = {};
      let any = drag ? 1 : 0;
      for (const name of t.kind.props.keys()) {
        const v = this.canEdit(t, name) || (drag && t.kind.drag.some((a) => a.name === name) && this.drags(t, name)) ? 1 : 0;
        own[name] = v;
        if (v === 1) any = 1;
      }
      const l = links(t.env);
      const was = l.$can;
      if (t.env.can !== any || was === undefined || Object.keys(own).some((k) => was[k] !== own[k])) {
        t.env.can = any;
        l.$can = own;
        this.everything = true;
      }
    }
  }

  /**
   * EINEN STAND HERSTELLEN — den Anfang, einen gespeicherten, einen aus dem
   * Rückgängig-Stapel. Dinge, die es schon gibt, behalten ihre Bewegung (eine
   * Belke schwingt weiter, statt zu springen); neue fangen am Anfang an.
   */
  restore(shot: WorldShot): void {
    const keep = new Map(this.things.map((t) => [t.id, t]));
    const next: Thing[] = [];
    const ids = new Set<string>();
    for (const s of shot.things) {
      const kind = this.kinds.get(s.kind);
      if (kind === undefined || ids.has(s.id) || next.length >= this.spec.limits.things) continue;
      ids.add(s.id);
      const had = keep.get(s.id);
      /* 2026-12-18 — a connection needs its ends (and keeps them); an element has none. */
      const ends = kind.spec.scene?.link != null ? s.ends ?? null : null;
      if (kind.spec.scene?.link != null && ends === null) continue;
      const thing: Thing = had !== undefined && had.kind === kind ? had : newThing(s.id, kind, this.newEnvFor(s.id, kind));
      thing.lock = this.locks.get(s.id) ?? new Set();
      thing.ends = ends;
      this.writeData(thing, s.data);
      for (const p of kind.spec.props) thing.env[p.name] = typeof s.props[p.name] === 'number' && Number.isFinite(s.props[p.name]) ? s.props[p.name] : p.value;
      thing.tray = ends === null && s.tray === true;
      thing.part = s.part ?? null;
      this.writeFields(thing, s.fields);
      if (s.state !== undefined) for (const one of kind.state) { const v = s.state[one.name]; if (typeof v === 'number') thing.env[one.name] = v; }
      next.push(thing);
    }
    /* A connection whose end is gone goes too. */
    const elementIds = new Set(next.filter((t) => t.ends === null).map((t) => t.id));
    for (let i = next.length - 1; i >= 0; i -= 1) {
      const ends = next[i].ends;
      if (ends !== null && !ends.every((e) => elementIds.has(e.split('.')[0]))) next.splice(i, 1);
    }
    const byId = new Map(next.map((t) => [t.id, t]));
    for (const t of next) { t.parent = null; t.children = []; t.place = null; }
    for (const s of shot.things) if (s.place !== undefined) { const t = byId.get(s.id); const p = byId.get(s.place); if (t !== undefined && p !== undefined && p !== t && !t.tray && t.ends === null && p.kind.spec.scene?.slot != null) t.place = p; }
    this.acts = [...(shot.acts ?? [])];
    for (const s of shot.things) {
      const t = byId.get(s.id);
      const p = s.parent === null ? undefined : byId.get(s.parent);
      if (t === undefined || p === undefined || this.isAncestor(t, p)) continue;
      t.parent = p;
      p.children.push(t);
    }
    this.things = next;
    this.byId.clear();
    for (const t of next) this.byId.set(t.id, t);
    if (this.selected !== null && !this.byId.has(this.selected)) this.selected = null;
    this.relink();
    this.evalLets('all');
    const deep = new Set(shot.things.filter((s) => s.state !== undefined).map((s) => s.id));
    for (const t of next) if (keep.get(t.id) !== t && !deep.has(t.id)) this.initState(t);
    this.evalLets('all');
    this.markCan();
  }

  /** Ist `a` ein Vorfahr von `b` (oder dasselbe Ding)? */
  private isAncestor(a: Thing, b: Thing): boolean {
    for (let p: Thing | null = b; p !== null; p = p.parent) if (p === a) return true;
    return false;
  }

  /** Die Grössen der Simulation eines Dings auf ihren Anfang. */
  initState(t: Thing): void {
    const own = this.starts.get(t.id) ?? (t.part === null ? undefined : this.scene?.spec.parts[t.part]?.set);
    const values = t.kind.state.map((s) => own?.[s.name] ?? toNum(s.init.run(t.env)));
    t.kind.state.forEach((s, i) => { t.env[s.name] = Number.isFinite(values[i]) ? values[i] : 0; });
    t.armed = t.kind.events.map(() => true);
  }

  /** Alle Dinge auf den Anfang ihrer Bewegung (ein Neubeginn der Simulation — der Bau bleibt). */
  initAllState(): void {
    this.scene?.fresh();
    this.evalLets('all');
    for (const t of this.preorder) this.initState(t);
    this.evalLets('all');
    this.everything = true;
  }

  snapshot(deep = false): WorldShot {
    return {
      ...(this.acts.length === 0 ? {} : { acts: [...this.acts] }),
      things: this.preorder.map((t) => ({
        id: t.id, kind: t.kind.spec.name, parent: t.parent?.id ?? null,
        props: Object.fromEntries(t.kind.spec.props.map((p) => [p.name, tidy(toNum(t.env[p.name]), 1e6)])),
        ...(t.ends === null ? {} : { ends: t.ends }),
        ...(Object.keys(t.data).length === 0 ? {} : { data: { ...t.data } }),
        ...(t.place === null ? {} : { place: t.place.id }), ...(t.tray ? { tray: true as const } : {}), ...(t.part === null ? {} : { part: t.part }),
        ...(Object.keys(t.written).length === 0 ? {} : { fields: { ...t.written } }),
        ...(deep && t.kind.state.length > 0 ? { state: Object.fromEntries(t.kind.state.map((s) => [s.name, toNum(t.env[s.name])])) } : {})
      }))
    };
  }

  /** Den Anfang wiederherstellen („Od nowa" der Werkstatt) — selbst eine Änderung, die man zurücknehmen kann. */
  reset(): void {
    this.remember();
    this.restore(this.initial);
    this.initAllState();
  }

  initialShot(): WorldShot {
    return this.initial;
  }

  /* -- Rechnen ---------------------------------------------------------------------- */

  /**
   * DIE RECHNUNGEN ALLER DINGE, in ihrer Reihenfolge — `all` nach einer
   * Änderung und vor jedem Bild, `dynamic` nach jedem Schritt der Simulation
   * (was von der Zeit abhängt), `stage` in den Zwischenschritten (was davon die
   * Raten brauchen).
   */
  evalLets(which: 'all' | 'dynamic' | 'stage'): void {
    const list = which === 'all' ? this.order : which === 'dynamic' ? this.dynOrder : this.stageOrder;
    for (const { t, l } of list) {
      const v = l.expr.run(t.env);
      if (t.env[l.name] !== v) { t.env[l.name] = v; this.touched.add(l.name); }
    }
  }

  /* 2026-12-20 — for the unit of a scene (`scene/unit.ts`): all calculations in their order, where a path leads, the values of another moment. */
  steps(): readonly Step[] { return this.order; }

  reach(env: Env, path: readonly string[]): readonly Env[] {
    const t = this.byId.get(String((env as unknown as { $id?: string }).$id ?? ''));
    return t === undefined ? [] : walkTree({ preorder: this.preorder, roots: this.roots, byId: this.byId }, t, path).map((x) => x.env);
  }

  refresh(): void {
    this.before?.();
    this.evalLets('dynamic');
  }

  tell(problem: WorldProblem): void { this.report(problem); }

  /** The time of the simulation (s). */
  now(): number { return Math.round(toNum(this.global.t) * 1e6) / 1e6; }

  /** Something was done that changes parts for good — written down, so that an answer can be played again. */
  done(act: ActShot): void {
    if (this.acts.length < 200) this.acts.push(act);
    this.afterChange();
  }

  /** Was sich geändert hat, in `into` (`#world`: alles) — und vergessen. */
  takeChanged(into: Set<string>): void {
    if (this.everything) into.add('#world');
    for (const name of this.touched) into.add(name);
    this.touched.clear();
    this.everything = false;
  }

  /** Nach einem Schritt der Simulation: ihre Grössen haben sich geändert. */
  touchState(): void {
    for (const name of this.stateNames) this.touched.add(name);
  }

  readState(into: Float64Array, offset: number): void {
    this.slots.forEach((s, i) => { into[offset + i] = toNum(s.thing.env[s.name]); });
  }

  writeState(from: Float64Array, offset: number): void {
    this.slots.forEach((s, i) => { s.thing.env[s.name] = from[offset + i]; });
  }

  rates(out: Float64Array, offset: number): void {
    this.slots.forEach((s, i) => { out[offset + i] = toNum(s.rate.run(s.thing.env)); });
  }

  /**
   * Nach einem Schritt: die Ereignisse jedes Dings (wenn ihre Bedingung wahr
   * WIRD). Hebt ein Ereignis seine Bedingung selbst auf (ein Anschlag setzt den
   * Winkel zurück auf die Grenze), ist es gleich wieder scharf.
   */
  events(): boolean {
    let any = false;
    for (const t of this.preorder) {
      if (t.tray) continue;
      t.kind.events.forEach((e, i) => {
        if (!truth(e.when.run(t.env))) { t.armed[i] = true; return; }
        if (!t.armed[i]) return;
        const values = e.set.map((a) => toNum(a.expr.run(t.env)));
        e.set.forEach((a, k) => { if (Number.isFinite(values[k])) t.env[a.name] = values[k]; });
        if (e.say !== null) this.said = { text: String(e.say.run(t.env)), mood: e.mood };
        t.armed[i] = !truth(e.when.run(t.env));
        for (const a of e.set) this.touched.add(a.name);
        if (e.set.length > 0) any = true;
      });
    }
    return any;
  }

  /* -- Dürfen ------------------------------------------------------------------------ */

  get(id: string): Thing | undefined {
    return this.byId.get(id);
  }

  ordered(): readonly Thing[] {
    return this.preorder;
  }

  private locked(t: Thing, prop: string): boolean {
    return t.lock === true || t.lock.has(prop);
  }

  /** Gilt die Eigenschaft an diesem Ding (`when`)? */
  applies(t: Thing, prop: string): boolean {
    const when = t.kind.props.get(prop)?.when ?? null;
    return when === null || truth(when.run(t.env));
  }

  /** Darf man diese Eigenschaft am gewählten Ding einstellen? */
  canEdit(t: Thing, prop: string): boolean {
    return this.spec.allow.edit && t.kind.spec.edit.includes(prop) && t.kind.props.has(prop) && !this.locked(t, prop) && this.applies(t, prop);
  }

  /** Was man an diesem Ding einstellen darf — in der Reihenfolge der Art. */
  editable(t: Thing): PropSpec[] {
    return t.kind.spec.props.filter((p) => this.canEdit(t, p.name));
  }

  /** Lässt sich etwas an diesem Ding ziehen? */
  canDrag(t: Thing): boolean {
    return this.spec.allow.drag && t.lock !== true && !t.tray && t.kind.drag.some((a) => this.drags(t, a.name));
  }

  private drags(t: Thing, name: string): boolean {
    return !this.locked(t, name) && (!t.kind.props.has(name) || this.applies(t, name));
  }

  canRemove(t: Thing): boolean {
    /* 2026-12-20 — what came out of the box of parts goes back there. */
    if (t.part !== null) return true;
    if (!this.spec.allow.remove || !t.kind.spec.remove || t.lock === true) return false;
    const walk = (x: Thing): boolean => x.children.every((c) => c.lock !== true && walk(c));
    return walk(t);
  }

  canCopy(t: Thing): boolean {
    return t.ends === null && this.spec.allow.copy && t.kind.spec.copy && t.lock !== true && this.size(t) + this.things.length <= this.spec.limits.things
      && (t.parent === null ? this.spec.allow.roots.includes(t.kind.spec.name) : t.parent.children.length < t.parent.kind.spec.children);
  }

  /** Welche Arten man an dieses Ding (oder, `null`, ganz oben) hängen darf. */
  addable(t: Thing | null): string[] {
    if (!this.spec.allow.add || this.things.length >= this.spec.limits.things) return [];
    /* 2026-12-18 — a connection is never hung or stood up: it is drawn between two ports (`connect`). */
    const element = (k: string) => this.kinds.has(k) && this.kinds.get(k)!.spec.scene?.link == null;
    if (t === null) return this.spec.allow.roots.filter(element);
    if (t.ends !== null || t.children.length >= t.kind.spec.children || toNum(t.env.depth) + 1 >= this.spec.limits.depth) return [];
    return t.kind.spec.add.filter(element);
  }

  private size(t: Thing): number {
    return 1 + t.children.reduce((n, c) => n + this.size(c), 0);
  }

  /* -- Ändern ------------------------------------------------------------------------- */

  /** Vor einer Änderung den Stand merken (einmal je Geste: ein Ziehen ist EINE Änderung). */
  remember(deep = false): void {
    this.undoStack.push(this.snapshot(deep));
    if (this.undoStack.length > UNDO_DEPTH) this.undoStack.shift();
    this.parked = this.redoStack.splice(0);
  }

  /**
   * Die letzte gemerkte Änderung zurücknehmen (eine verletzte Regel) — oder,
   * `restore = false`, nur vergessen (es hat sich nichts geändert). „Ponów"
   * bleibt, wie es vorher war.
   */
  forget(restore = true): void {
    const shot = this.undoStack.pop();
    if (restore && shot !== undefined) this.restore(shot);
    this.redoStack.push(...this.parked);
    this.parked = [];
  }

  canUndo(): boolean { return this.undoStack.length > 0; }
  canRedo(): boolean { return this.redoStack.length > 0; }

  undo(): boolean {
    const shot = this.undoStack.pop();
    if (shot === undefined) return false;
    this.redoStack.push(this.snapshot(shot.things.some((s) => s.state !== undefined)));
    this.restore(shot);
    return true;
  }

  redo(): boolean {
    const shot = this.redoStack.pop();
    if (shot === undefined) return false;
    this.undoStack.push(this.snapshot(shot.things.some((s) => s.state !== undefined)));
    this.restore(shot);
    return true;
  }

  select(id: string | null): void {
    const next = id !== null && this.byId.has(id) ? id : null;
    if (next === this.selected) return;
    this.selected = next;
    for (const t of this.things) t.env.selected = t.id === next ? 1 : 0;
    this.touched.add('selected');
  }

  /** Die Grenzen einer Eigenschaft in diesem Ding — gerechnet (sie dürfen vom Elternteil abhängen). */
  bounds(t: Thing, prop: string): { min: number; max: number; step: number | null } {
    const p = t.kind.props.get(prop);
    const lo = p?.min === null || p?.min === undefined ? -1e9 : toNum(p.min.run(t.env));
    const hi = p?.max === null || p?.max === undefined ? 1e9 : toNum(p.max.run(t.env));
    const min = Number.isFinite(lo) ? lo : -1e9;
    return { min, max: Number.isFinite(hi) ? Math.max(hi, min) : 1e9, step: p?.spec.step ?? null };
  }

  /** Ein Wert in seinen Grenzen, auf seinen Schritt gerastet — und mit Abstand zu den Geschwistern (`apart`). */
  private fit(t: Thing, prop: string, value: number, keepApart: boolean): number | null {
    const p = t.kind.props.get(prop);
    if (p === undefined || !Number.isFinite(value)) return null;
    const { min, max, step } = this.bounds(t, prop);
    const snap = (v: number) => (step === null ? v : Math.round(v / step) * step);
    let v = clamp(snap(value), min, max);
    v = tidy(v, 1e9);
    if (keepApart && p.spec.apart !== null && this.applies(t, prop)) {
      const gap = p.spec.apart;
      const siblings = (t.parent?.children ?? this.roots)
        .filter((x) => x !== t && x.kind.props.has(prop) && this.applies(x, prop)).map((x) => toNum(x.env[prop]));
      const free = (x: number) => siblings.every((s) => Math.abs(s - x) >= gap - 1e-9);
      if (!free(v)) {
        const unit = step ?? gap / 4;
        let found: number | null = null;
        for (let k = 1; k <= 400 && found === null; k += 1) {
          for (const dir of [1, -1]) {
            const c = Math.round((v + dir * k * unit) * 1e9) / 1e9;
            if (c >= min - 1e-9 && c <= max + 1e-9 && free(c)) { found = c; break; }
          }
        }
        if (found === null) return null;
        v = found;
      }
    }
    t.env[prop] = v;
    this.touched.add(prop);
    return v;
  }

  /**
   * EINE EIGENSCHAFT ÄNDERN — `edit` (am gewählten Ding eingestellt) oder
   * `drag` (gezogen), `rule` (eine Regel, ein Antippen — ohne Rechte). Gibt
   * zurück, ob sich etwas geändert hat.
   */
  setProp(t: Thing, prop: string, value: number, via: 'edit' | 'drag' | 'rule'): boolean {
    if (via === 'edit' && !this.canEdit(t, prop)) return false;
    if (via === 'drag' && (!this.canDrag(t) || !this.drags(t, prop))) return false;
    const was = toNum(t.env[prop]);
    const fitted = this.fit(t, prop, value, true);
    if (fitted === null) { t.env[prop] = was; return false; }
    if (fitted === was) return false;
    this.afterChange();
    return true;
  }

  /** Ziehen: die Rechnungen der Art mit dem Finger (`px`, `py`, in der Welt) — alle zugleich, dann gesetzt. */
  drag(t: Thing, px: number, py: number): boolean {
    t.env.px = px;
    t.env.py = py;
    const values = t.kind.drag.map((a) => toNum(a.expr.run(t.env)));
    let changed = false;
    /* 2026-12-18 — an element of a scene moved by hand stands where it was put (the layout goes around it). */
    if (this.scene !== null && t.ends === null) this.scene.pinned.add(t.id);
    /* 2026-12-20 — out of the place it lay in. */
    if (t.place !== null) { t.place = null; this.relink(); changed = true; }
    t.kind.drag.forEach((a, i) => {
      if (!this.drags(t, a.name)) return;
      if (t.kind.props.has(a.name)) { if (this.setProp(t, a.name, values[i], 'drag')) changed = true; }
      else if (Number.isFinite(values[i]) && t.env[a.name] !== values[i]) { t.env[a.name] = values[i]; changed = true; this.touched.add(a.name); }
    });
    return changed;
  }

  /** Antippen: die Zuweisungen der Art. */
  tap(t: Thing): boolean {
    if (t.kind.tap.length === 0 || t.lock === true) return false;
    const values = t.kind.tap.map((a) => toNum(a.expr.run(t.env)));
    let changed = false;
    t.kind.tap.forEach((a, i) => {
      if (t.kind.props.has(a.name)) { if (this.setProp(t, a.name, values[i], 'rule')) changed = true; }
      else if (Number.isFinite(values[i])) { t.env[a.name] = values[i]; changed = true; this.touched.add(a.name); }
    });
    return changed;
  }

  /** Nach jeder Änderung: alle Grenzen neu (sie hängen voneinander ab — eine kürzere Belke rückt ihre Gewichte herein) und die Rechnungen. */
  private afterChange(): void {
    this.revision += 1;
    this.evalLets('all');
    for (const t of this.preorder) {
      for (const [name, p] of t.kind.props) {
        if (p.min === null && p.max === null) continue;
        const v = toNum(t.env[name]);
        const { min, max } = this.bounds(t, name);
        if (v < min - 1e-9 || v > max + 1e-9) this.fit(t, name, v, true);
      }
    }
    this.evalLets('all');
    this.markCan();
  }

  private freshId(kind: string): string {
    let n = 1;
    while (this.byId.has(`${kind}${n}`)) n += 1;
    return `${kind}${n}`;
  }

  /** Ein neues Ding der Art an dieses (oder ganz oben) — mit den Werten, die `new` sagt. */
  add(kindName: string, parent: Thing | null): Thing | null {
    const kind = this.kinds.get(kindName);
    if (kind === undefined || !this.addable(parent).includes(kindName)) return null;
    const id = this.freshId(kindName);
    const thing = newThing(id, kind, this.newEnvFor(id, kind));
    thing.parent = parent;
    if (parent !== null) parent.children.push(thing);
    this.things.push(thing);
    this.byId.set(id, thing);
    this.relink();
    for (const [name, p] of kind.props) {
      const start = p.made === null ? p.spec.value : toNum(p.made.run(thing.env));
      this.fit(thing, name, Number.isFinite(start) ? start : p.spec.value, true);
    }
    this.evalLets('all');
    this.initState(thing);
    this.afterChange();
    return thing;
  }

  /** Ein Ding samt allem, was an ihm hängt, wegnehmen. */
  remove(t: Thing): boolean {
    if (!this.canRemove(t)) return false;
    const gone = new Set<Thing>();
    const walk = (x: Thing) => { gone.add(x); x.children.forEach(walk); };
    walk(t);
    /* 2026-12-18 — the connections at what goes, go with it. */
    const ids = new Set([...gone].map((x) => x.id));
    for (const x of this.things) if (x.ends !== null && x.ends.some((e) => ids.has(e.split('.')[0]))) gone.add(x);
    if (t.parent !== null) t.parent.children = t.parent.children.filter((c) => c !== t);
    /* 2026-12-20 — what lay in a place that goes, goes back into the box (what came from the box of parts, goes). */
    for (const x of [...gone]) for (const c of x.contents) if (!gone.has(c)) { c.place = null; if (c.part !== null) gone.add(c); else if (this.fromTray(c)) c.tray = true; }
    this.things = this.things.filter((x) => !gone.has(x));
    for (const x of gone) this.byId.delete(x.id);
    if (this.selected !== null && !this.byId.has(this.selected)) this.selected = null;
    this.relink();
    this.afterChange();
    return true;
  }

  /** Ein Ding samt allem, was an ihm hängt, verdoppeln — daneben (der Abstand sucht sich seinen Platz). */
  copy(t: Thing): Thing | null {
    if (!this.canCopy(t)) return null;
    const make = (x: Thing, parent: Thing | null): Thing => {
      const id = this.freshId(x.kind.spec.name);
      const y = newThing(id, x.kind, this.newEnvFor(id, x.kind));
      y.parent = parent;
      y.part = x.part;
      this.writeData(y, x.data);
      for (const p of x.kind.spec.props) y.env[p.name] = x.env[p.name];
      this.things.push(y);
      this.byId.set(id, y);
      if (parent !== null) parent.children.push(y);
      for (const c of x.children) make(c, y);
      return y;
    };
    const twin = make(t, t.parent);
    this.relink();
    for (const name of twin.kind.props.keys()) this.fit(twin, name, toNum(twin.env[name]), true);
    this.evalLets('all');
    const init = (x: Thing) => { this.initState(x); x.children.forEach(init); };
    init(twin);
    this.afterChange();
    return twin;
  }

  /* -- 2026-12-18: the scene (connections, kernel, order) -------------------------------------------------------- */

  /** A name changed outside the lets (the scene's kernel and places) — the parts that read it are written again. */
  touch(name: string): void {
    this.touched.add(name);
  }

  /** Something about every thing changed (the scene placed them anew) — everything is written again. */
  touchAll(): void {
    this.everything = true;
  }

  /**
   * A NEW CONNECTION of kind `kindName` between two ports ("id.port" or "id") — only where the scene allows it (`via:
   * 'hand'`: the learner; `'rule'`: replaying or the kernel, without the learner's permissions). Gives the connection.
   */
  connect(kindName: string, a: string, b: string, via: 'hand' | 'rule' = 'hand', id?: string): Thing | null {
    const kind = this.kinds.get(kindName);
    const scene = this.scene;
    if (kind === undefined || scene === null || kind.spec.scene?.link == null) return null;
    if (scene.cannotConnect(kindName, a, b, via) !== null || this.things.length >= this.spec.limits.things) return null;
    const own = id !== undefined && !this.byId.has(id) ? id : this.freshId(kindName);
    const thing = newThing(own, kind, this.newEnvFor(own, kind));
    thing.ends = [a, b];
    for (const p of kind.spec.props) thing.env[p.name] = p.value;
    this.things.push(thing);
    this.byId.set(own, thing);
    this.relink();
    for (const [name, p] of kind.props) {
      const start = p.made === null ? p.spec.value : toNum(p.made.run(thing.env));
      this.fit(thing, name, Number.isFinite(start) ? start : p.spec.value, false);
    }
    this.initState(thing);
    this.afterChange();
    return thing;
  }

  /** The kernel makes an element (a rule "from A and B comes C") — no permissions, not a move of the learner. */
  spawn(id: string, kindName: string, props: Readonly<Record<string, number>>, data: Readonly<Record<string, string>>, place: string | null = null): Thing | null {
    const kind = this.kinds.get(kindName);
    if (kind === undefined || kind.spec.scene?.link != null || this.byId.has(id) || this.things.length >= this.spec.limits.things) return null;
    const thing = newThing(id, kind, this.newEnvFor(id, kind));
    for (const p of kind.spec.props) thing.env[p.name] = typeof props[p.name] === 'number' ? props[p.name] : p.value;
    this.writeData(thing, data);
    if (place !== null) thing.place = this.byId.get(place) ?? null;
    this.things.push(thing);
    this.byId.set(id, thing);
    this.relink();
    this.initState(thing);
    this.evalLets('all');
    return thing;
  }

  /** The kernel removes an element (and its connections) — no permissions. */
  drop(t: Thing): void {
    const ids = new Set([t.id]);
    this.things = this.things.filter((x) => x !== t && !(x.ends !== null && x.ends.some((e) => ids.has(e.split('.')[0]))));
    for (const id of [...this.byId.keys()]) if (!this.things.some((x) => x.id === id)) this.byId.delete(id);
    if (this.selected !== null && !this.byId.has(this.selected)) this.selected = null;
    this.relink();
    this.evalLets('all');
  }

  /** The kernel changes an element's words (dates of a derivation). */
  setData(t: Thing, data: Readonly<Record<string, string>>): void {
    this.revision += 1;
    this.writeData(t, { ...t.data, ...data });
    for (const key of Object.keys(data)) this.touched.add(key);
  }

  /* -- 2026-12-20: places, the box of parts, fields ------------------------------------------------------------------ */

  /** Did the thing lie in the box of the scene at the beginning (it can go back there)? */
  fromTray(t: Thing): boolean {
    return this.spec.things.some((s) => s.id === t.id && s.scene?.tray === true);
  }

  /** May the learner take this element and lay it somewhere? */
  movable(t: Thing): boolean {
    return t.ends === null && t.lock !== true && (t.part !== null || this.fromTray(t) || (t.kind.spec.scene?.drag === true && this.spec.allow.drag));
  }

  /** May this element lie in that place (its kind, room — or somebody there who can make room)? */
  canPut(t: Thing, place: Thing): boolean {
    const slot = place.kind.spec.scene?.slot ?? null;
    if (slot === null || place === t || place.lock === true || place.tray || !this.movable(t)) return false;
    if (slot.accepts.length > 0 && !slot.accepts.includes(t.kind.spec.name)) return false;
    for (let p: Thing | null = place; p !== null; p = p.place) if (p === t) return false;
    return t.place === place || place.contents.length < slot.max || this.movable(place.contents[place.contents.length - 1]!);
  }

  /** LAY AN ELEMENT INTO A PLACE. In a full place the last one there makes room: it goes where this one came from, or back into the box. */
  put(t: Thing, place: Thing): boolean {
    if (t.place === place || !this.canPut(t, place)) return false;
    const was = t.place;
    const at = [toNum(t.env.x), toNum(t.env.y)] as const;
    const wasTray = t.tray;
    const out = place.contents.length >= place.kind.spec.scene!.slot!.max ? place.contents[place.contents.length - 1]! : null;
    t.tray = false;
    t.place = place;
    if (out !== null) {
      out.place = null;
      const slot = was?.kind.spec.scene?.slot ?? null;
      if (was !== null && slot !== null && (slot.accepts.length === 0 || slot.accepts.includes(out.kind.spec.name))) out.place = was;
      else if (out.part !== null) this.forgetThing(out);
      else if (this.fromTray(out)) out.tray = true;
      else if (!wasTray) { out.env.x = at[0]; out.env.y = at[1]; this.scene?.pinned.add(out.id); }
    }
    /* In a place with ports the part docks through them: its own wires come off. */
    if ((place.kind.spec.scene?.ports.length ?? 0) > 0) for (const l of t.linked) this.forgetThing(l);
    this.relink();
    this.afterChange();
    return true;
  }

  /** Out of everything, without asking — the caller links anew. */
  private forgetThing(t: Thing): void {
    this.things = this.things.filter((x) => x !== t && !(x.ends !== null && x.ends.some((e) => e.split('.')[0] === t.id)));
    for (const id of [...this.byId.keys()]) if (!this.things.some((x) => x.id === id)) this.byId.delete(id);
    if (this.selected !== null && !this.byId.has(this.selected)) this.selected = null;
  }

  /** Onto the free space (out of the box or a place), here. */
  lay(t: Thing, x: number, y: number): boolean {
    if (!this.movable(t) || (t.part === null && t.kind.spec.scene?.drag !== true)) return false;
    t.tray = false;
    t.place = null;
    t.env.x = x;
    t.env.y = y;
    this.scene?.pinned.add(t.id);
    this.relink();
    this.afterChange();
    return true;
  }

  /** Back into the box: a thing of the scene lies there again, a part from the box of parts is gone. */
  toBox(t: Thing): boolean {
    if (!this.movable(t) || (t.part === null && !this.fromTray(t)) || t.tray) return false;
    for (const l of t.linked) this.forgetThing(l);
    if (t.part !== null) this.forgetThing(t);
    else { t.tray = true; t.place = null; this.scene?.pinned.delete(t.id); }
    this.relink();
    this.afterChange();
    return true;
  }

  /** How many of an entry of the box of parts are left (Infinity: as many as you like). */
  left(index: number): number {
    const p = this.scene?.spec.parts[index];
    if (p === undefined || this.things.length >= this.spec.limits.things) return 0;
    return p.count === 0 ? Infinity : Math.max(0, p.count - this.things.filter((t) => t.part === index).length);
  }

  /** What stands under a part of the box when it has this value ("150 Ω", "47 µF") — '' when its kind says nothing. */
  captionFor(index: number, value: number): string {
    const p = this.scene?.spec.parts[index];
    const kind = p === undefined ? undefined : this.kinds.get(p.kind);
    if (p === undefined || p.prop === null || kind === undefined || kind.caption === null) return '';
    const env = this.newEnvFor('box', kind);
    for (const s of kind.spec.props) env[s.name] = p.set[s.name] ?? s.value;
    env[p.prop] = value;
    env.text = '';
    return String(kind.caption.run(env)).trim();
  }

  /** A PART OUT OF THE BOX — with the chosen value (`values`), standing at (x, y) or where the space puts it. */
  take(index: number, value: number | null, at: readonly [number, number] | null = null, id?: string): Thing | null {
    const p = this.scene?.spec.parts[index];
    const kind = p === undefined ? undefined : this.kinds.get(p.kind);
    if (p === undefined || kind === undefined || kind.spec.scene?.link != null || this.left(index) <= 0) return null;
    const own = id !== undefined && !this.byId.has(id) ? id : this.freshId(p.kind);
    const thing = newThing(own, kind, this.newEnvFor(own, kind));
    for (const s of kind.spec.props) thing.env[s.name] = p.set[s.name] ?? s.value;
    if (p.prop !== null && kind.props.has(p.prop)) {
      const want = value ?? p.values[0]!;
      thing.env[p.prop] = p.values.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a));
    }
    thing.part = index;
    this.writeData(thing, { ...p.data, ...(p.text === '' ? {} : { text: p.text }) });
    if (at !== null && kind.props.has('x')) { thing.env.x = at[0]; thing.env.y = at[1]; this.scene?.pinned.add(own); }
    this.things.push(thing);
    this.byId.set(own, thing);
    this.relink();
    this.evalLets('all');
    this.initState(thing);
    this.afterChange();
    return thing;
  }

  /** May the learner write into this field? */
  canWrite(t: Thing, name: string): boolean {
    const given = this.spec.things.find((s) => s.id === t.id)?.scene?.fields[name]?.given === true;
    return !given && !this.locked(t, name) && (t.kind.spec.scene?.fields.some((f) => f.name === name) ?? false);
  }

  /** WRITE INTO A FIELD. */
  write(t: Thing, name: string, said: string): boolean {
    if (!this.canWrite(t, name) || (t.written[name] ?? '') === said) return false;
    const next = { ...t.written, [name]: said.slice(0, 120) };
    if (said === '') delete next[name];
    this.writeFields(t, next);
    this.afterChange();
    return true;
  }

  canTurn(t: Thing): boolean {
    return t.kind.spec.scene?.turn === true && t.lock !== true && t.place === null && !t.tray;
  }

  /** Turn a part by a quarter (or to so many degrees). */
  turn(t: Thing, to: number = toNum(t.env.turn) + 90): boolean {
    const next = (((Math.round(to / 90) % 4) + 4) % 4) * 90;
    if (!this.canTurn(t) || toNum(t.env.turn) === next) return false;
    t.env.turn = next;
    this.touched.add('turn');
    this.scene?.place();
    this.afterChange();
    return true;
  }

  /** An element to another place in the order of the scene (strip, ring, levels — the learner orders them). */
  moveTo(t: Thing, index: number): boolean {
    const elements = this.things.filter((x) => x.ends === null && x.parent === null);
    const from = elements.indexOf(t);
    const to = Math.max(0, Math.min(elements.length - 1, Math.round(index)));
    if (from < 0 || from === to) return false;
    elements.splice(from, 1);
    elements.splice(to, 0, t);
    const rest = this.things.filter((x) => !(x.ends === null && x.parent === null));
    this.things = [...elements, ...rest];
    this.relink();
    this.afterChange();
    return true;
  }

  /** 2026-10-18 — wie ein Ding heisst: die Art und, was ihr `brief` sagt („Ciężarek 2 kg") — sonst seine Kennung. */
  title(t: Thing): string {
    const brief = t.kind.brief === null ? '' : String(t.kind.brief.run(t.env)).trim();
    /* In a scene its words or its values say which one is meant — the letters of its id say nothing to a learner. */
    if (brief === '' && this.scene !== null) {
      const words = this.scene.textOf(t);
      return [t.kind.spec.label, words !== t.kind.spec.label ? words : this.scene.captionLines(t).join(' ')].filter((w) => w !== '').join(' ');
    }
    return `${t.kind.spec.label} ${brief === '' ? t.id : brief}`;
  }

  /** Steht dieses Ding ganz fest (nichts daran zu ändern)? */
  fixed(t: Thing): boolean {
    return !truth(t.env.can);
  }

  /** Liesse sich diese Eigenschaft mit der Hand auf diesen Wert bringen — einstellen oder ziehen, in ihren Grenzen? (Eine Lösung muss es.) */
  reachable(t: Thing, prop: string, value: number): boolean {
    const byHand = this.canEdit(t, prop) || (this.canDrag(t) && t.kind.drag.some((a) => a.name === prop) && this.drags(t, prop));
    if (!byHand) return false;
    const { min, max } = this.bounds(t, prop);
    return value >= min - 1e-9 && value <= max + 1e-9;
  }

  /**
   * 2026-10-18 — JEDE EIGENSCHAFT, DIE MAN ÄNDERN DARF, ALS ZEILE — oder `null`:
   * erst ein Ding wählen (eine Werkstatt). Von selbst Zeilen, wenn nichts
   * hinzukommt oder wegfällt und es höchstens sechs sind (ein Rätsel).
   */
  rows(): { readonly t: Thing; readonly props: readonly PropSpec[] }[] | null {
    const rows = this.preorder.map((t) => ({ t, props: this.editable(t) })).filter((r) => r.props.length > 0);
    const allow = this.spec.allow;
    const auto = !allow.add && !allow.remove && !allow.copy && rows.reduce((n, r) => n + r.props.length, 0) <= 6;
    return (this.spec.list ?? auto) ? rows : null;
  }

  /** Ist eine Anzeige des Dings gerade zu sehen (`show`, etwa nicht, solange man vermutet)? */
  readoutShown(t: Thing, i: number): boolean {
    const e = t.kind.readoutShows[i];
    return e === null || e === undefined || truth(e.run(t.env));
  }

  /** Ein Wert einer Anzeige des Dings (gerechnet in ihm). */
  readout(t: Thing, i: number): Val {
    const e = t.kind.readouts[i];
    return e === null || e === undefined ? '' : e.run(t.env);
  }

  /**
   * EINE ANTWORT NACHSPIELEN (Cogita): was der Lernende gebaut hat, Schritt für
   * Schritt durch die Regeln dieser Welt — Wegnehmen, Anhängen, Einstellen,
   * Verschieben, jedes nur, wo es erlaubt ist, und in seinen Grenzen. Was nicht
   * erlaubt ist, bleibt, wie es am Anfang war. Gibt zurück, wie viele Dinge
   * sich geändert haben (weg, neu, anders eingestellt) — so viele Züge zählt
   * die Antwort (`edits`, für Regeln wie „höchstens zwei Züge").
   */
  replay(shot: WorldShot): number {
    let moves = 0;
    const wanted = new Map(shot.things.map((s) => [s.id, s]));
    /* 2026-12-18 — a connection with other ends is another connection. */
    const sameEnds = (t: Thing) => { const w = wanted.get(t.id); return t.ends === null || (w?.ends !== undefined && w.ends[0] === t.ends[0] && w.ends[1] === t.ends[1]); };
    /* Wegnehmen, was fehlt (von unten nach oben). */
    for (const t of [...this.preorder].reverse()) if ((!wanted.has(t.id) || !sameEnds(t)) && this.byId.has(t.id) && this.remove(t)) moves += 1;
    /* 2026-12-20 — what lies somewhere else now leaves its place first (two cards may have changed places). */
    for (const s of shot.things) { const t = this.byId.get(s.id); if (t !== undefined && t.place !== null && t.place.id !== s.place && this.movable(t)) { t.place = null; if (this.fromTray(t)) t.tray = true; this.relink(); } }
    /* Anhängen, was neu ist (Eltern zuerst), unter der Kennung, die die Welt vergibt — und merken, welche das ist. */
    const alias = new Map<string, string>();
    let progress = true;
    while (progress) {
      progress = false;
      for (const s of shot.things) {
        if (alias.has(s.id) || (this.byId.has(s.id) && this.byId.get(s.id)!.kind.spec.name === s.kind)) continue;
        if (s.ends !== undefined) {
          /* A connection: drawn between the ports, where the scene allows the learner to draw it. */
          const end = (e: string) => { const dot = e.indexOf('.'); const id = dot < 0 ? e : e.slice(0, dot); return `${alias.get(id) ?? id}${dot < 0 ? '' : e.slice(dot)}`; };
          if (![s.ends[0], s.ends[1]].every((e) => this.byId.has(end(e).split('.')[0]))) continue;
          const made = this.connect(s.kind, end(s.ends[0]), end(s.ends[1]), 'hand', s.id);
          if (made !== null) { alias.set(s.id, made.id); progress = true; moves += 1; }
          continue;
        }
        if (s.part !== undefined) {
          /* Out of the box of parts: only what is in it, with a value it has. */
          const p = this.scene?.spec.parts[s.part];
          if (p === undefined || p.kind !== s.kind) continue;
          const made = this.take(s.part, p.prop === null ? null : s.props[p.prop] ?? null, [s.props.x ?? 0, s.props.y ?? 0], s.id);
          if (made !== null) { alias.set(s.id, made.id); progress = true; moves += 1; }
          continue;
        }
        const parentId = s.parent === null ? null : alias.get(s.parent) ?? s.parent;
        const parent = parentId === null ? null : this.byId.get(parentId);
        if (parentId !== null && parent === undefined) continue;
        const made = this.add(s.kind, parent ?? null);
        if (made !== null) { alias.set(s.id, made.id); progress = true; moves += 1; }
      }
    }
    /*
     * Eigenschaften: wer sie einstellen oder ziehen darf, bekommt sie — Eltern
     * zuerst, damit Grenzen stimmen; und zweimal: ein Ding darf an eine Stelle,
     * die ein anderes erst räumt (Abstand, `apart` — zwei Gewichte tauschen).
     */
    const changed = new Set<string>();
    /* 2026-12-20 — into the places, what was written, turned; what poured amounts from here to there is done again later. */
    const poured = new Map<string, number | null>();
    for (const act of shot.acts ?? []) {
      const spec = this.scene?.spec.unit?.actions.find((x) => x.name === act.name);
      for (const name of [...(spec?.move?.props ?? []), ...Object.keys(spec?.set ?? {}).map((k) => k.replace(/^[ab]\./, ''))]) for (const [key, id] of [['a', act.a], ['b', act.b]] as const) {
        /* How much there was before the first time anything was done with it. */
        if (id !== undefined && !poured.has(`${id}.${name}`)) poured.set(`${id}.${name}`, act.was?.[`${key}.${name}`] ?? null);
      }
    }
    for (const s of shot.things) {
      const t = this.byId.get(alias.get(s.id) ?? s.id);
      if (t === undefined || this.scene === null) continue;
      const place = s.place === undefined ? undefined : this.byId.get(alias.get(s.place) ?? s.place);
      if (place !== undefined ? this.put(t, place) : t.tray && s.tray !== true && s.place === undefined && this.lay(t, s.props.x ?? 0, s.props.y ?? 0)) changed.add(s.id);
      for (const [name, said] of Object.entries(s.fields ?? {})) if (this.write(t, name, said)) changed.add(s.id);
      if (typeof s.props.turn === 'number' && this.canTurn(t) && this.turn(t, s.props.turn)) changed.add(s.id);
    }
    for (let pass = 0; pass < 2; pass += 1) {
      for (const s of shot.things) {
        const t = this.byId.get(alias.get(s.id) ?? s.id);
        if (t === undefined || t.tray) continue;
        for (const [name, end] of Object.entries(s.props)) {
          if (t.place !== null && (name === 'x' || name === 'y')) continue;
          const before = poured.get(`${s.id}.${name}`);
          const value = before === undefined ? end : before;
          if (value === null || !t.kind.props.has(name) || toNum(t.env[name]) === value) continue;
          const viaDrag = t.kind.drag.some((a) => a.name === name);
          if (this.setProp(t, name, value, 'edit') || (viaDrag && this.setProp(t, name, value, 'drag'))) changed.add(s.id);
        }
      }
    }
    for (const id of changed) if (!alias.has(id)) moves += 1;
    /* 2026-12-18 — the order of the elements (a strip, a ring): each element the learner put elsewhere is a move. */
    if (this.scene !== null && this.scene.ordered()) {
      const order = shot.things.filter((s) => s.ends === undefined && s.parent === null).map((s) => alias.get(s.id) ?? s.id);
      order.forEach((id, i) => { const t = this.byId.get(id); if (t !== undefined && this.canDrag(t) && this.moveTo(t, i)) moves += 1; });
    }
    this.initAllState();
    return moves;
  }
}
