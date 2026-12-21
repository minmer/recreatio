/**
 * 2026-10-17 — DAS BILD ZUM ANFASSEN, GERECHNET (`liveModel.ts` sagt, was
 * darin ist; `LiveDrawing.tsx` zeichnet es).
 *
 * <b>Ein Programm je Bild</b>: die Werte, die man einstellt, die Rechnungen
 * daraus, eine Simulation und die Regeln — übersetzt, sobald das Bild gebaut
 * wird, und dann nur noch gerechnet. Ohne Oberfläche, damit dieselbe Rechnung
 * im Browser läuft, in einer Prüfung ohne Browser (`app-sim-check`) und in
 * Cogita, wenn eine Antwort geprüft wird: dort wird mit den Werten des
 * Lernenden neu gerechnet, bis zum Ende — gleich, ob er zugesehen hat.
 *
 * <b>Die Simulation</b> ist ein System gewöhnlicher Differentialgleichungen:
 * jede Grösse hat einen Anfang und eine Änderungsrate (`rate` — die
 * Ableitung). Gerechnet wird mit Runge-Kutta vierter Ordnung in festen
 * Schritten (`dt`), nicht im Takt der Bilder: auf einem langsamen Telefon
 * kommt dasselbe heraus wie auf einem schnellen. Ereignisse (ein Aufprall)
 * und Regeln werden nach jedem Schritt geprüft — auch ein Ball, der nur einen
 * Augenblick durch einen Ring fliegt, trifft.
 *
 * <code>
 *   ready    t = 0, die Grössen folgen den Werten (der Schieber zeigt sofort, wo es losgeht)
 *   running  die Zeit läuft
 *   paused   angehalten (oder, mit `sleep`, eingeschlafen: es geschieht nichts mehr)
 *   ended    `until` ist wahr geworden (oder `max` erreicht, oder ein Ereignis mit `stop`)
 * </code>
 *
 * Ändert man einen Wert, von dem der Anfang abhängt, beginnt es von vorn;
 * einer, der nur die Raten ändert (die Schwerkraft, die Dämpfung), wirkt
 * sofort, ohne Neubeginn.
 *
 * <b>2026-10-18 — mit einer Welt</b> (`liveWorld.ts`): die Grössen ihrer Dinge
 * laufen im selben Runge-Kutta mit; jede Änderung am Bau (anhängen,
 * einstellen, ziehen, wegnehmen) geht durch `mutate` — gemerkt für „Cofnij",
 * gezählt (`edits`), und zurückgenommen, wenn danach eine Regel der Welt
 * (`keep`) nicht mehr gilt.
 *
 * <b>2026-10-18 — jedes Mal eine andere Aufgabe</b> (`liveTask.ts`): was
 * `random` hat, wird gezogen, bis die Aufgabe gilt — beim Bauen und mit
 * „Nowe zadanie" (`newTask`).
 */

import { appLang, tIn } from '../../core/i18n';
import { compile, compileText, isExprError, newEnv, toNum, truth, type CompileOptions, type Env, type Expr, type KitFunction, type Val } from './expr';
import { BUILTINS, THING_BUILTINS, type Action, type ControlSpec, type Live, type Mood, type PredictSpec, type RuleSpec, type SimSpec, type TaskSpec, type VarSpec } from './liveModel';
import { clamp } from './motion';
import { jointsOf, World } from './liveWorld';
import { ZERO, type ActShot, type Assign, type WorldShot } from './liveThings';
import { Workshop } from './liveEdit';
import { TaskPlan } from './liveTask';
import { kitFunctions } from './scene/curves';
import { MEASURES, Measures } from './scene/measure';
import { SCENE_NAMES } from './scene/model';
import { applyDeeds } from './scene/deeds';
import { sceneDataNames } from './scene/run';
import { runsLeft, spendRun } from './scene/clock';
import type { StepsAhead } from './scene/solverClient';
import type { UnitStep } from './scene/unit';
import { readTextState, TextRun } from './text/textRun';
import { textWorldProblems } from './text/textCheck';

export type Status = 'ready' | 'running' | 'paused' | 'ended';

/** Was unter dem Bild steht — die letzte Meldung einer Regel oder eines Ereignisses. */
export interface Said {
  readonly text: string;
  readonly mood: Mood;
  readonly goal: boolean;
}

/** Ein Fehler in einem Ausdruck — wo, was, und an welcher Stelle des Textes. */
export interface Problem {
  readonly where: string;
  readonly error: string;
  readonly source: string;
  readonly at: number;
}

interface ProgramOptions {
  /** Werte, die feststehen (in Cogita: der gezogene Zufall, die Antwort des Lernenden) — auch `ding.eigenschaft`. */
  readonly fixed?: Readonly<Record<string, number>>;
  /** Der Zufall für `random` — sonst `Math.random`. */
  readonly random?: () => number;
  /** 2026-10-18 — mit diesem Bau der Welt beginnen, durch ihre Regeln nachgespielt (eine Antwort in Cogita: geprüft und gezeigt). */
  readonly replay?: WorldShot | null;
  /** 2026-12-20 — a condition over time („between(period(led1.i), 0.8, 1.2)"), asked after `runFor` with `goalHolds`. */
  readonly goal?: string;
  /** … and values to be measured over time, read with `measured`. */
  readonly measure?: readonly string[];
}

/** Höchstens so viele Schritte je Bild (danach läuft es langsamer, statt das Telefon anzuhalten) — und je Prüfung. */
const MAX_STEPS_PER_CALL = 6000;
const MAX_STEPS_HEADLESS = 600_000;
/** 2026-12-20 — how long a step of a scene that is passed over goes on before the next (seconds of the simulation). */
const STEP_SECONDS = 2;
/** Eine Prüfung rechnet höchstens so viele Sekunden der Simulation. */
const HEADLESS_SECONDS = 120;
/** Ändert sich keine Grösse um mehr als so viel je Sekunde, ist es ruhig — so lange (s) ruhig, und die Simulation schläft. */
const QUIET_RATE = 2e-3;
const QUIET_FOR = 0.8;
/** 2026-12-20 — a scene with equations: at rest when no quantity changes by more than this part of itself in a second. */
const REST_RATE = 1e-4;
/** So long (ms) a picture may compute — then the time of a scene falls behind instead of the phone standing still. */
const FRAME_BUDGET = 22;

interface Rule {
  readonly spec: RuleSpec;
  readonly when: Expr;
  readonly set: readonly Assign[];
  readonly say: Expr | null;
  armed: boolean;
  fired: boolean;
  /** Seit wann die Bedingung ununterbrochen gilt (für `for`) — `null`: gerade nicht. */
  since: number | null;
}

interface SimEvent {
  readonly when: Expr;
  readonly set: readonly Assign[];
  readonly stop: boolean;
  readonly say: Expr | null;
  readonly mood: Mood;
  armed: boolean;
}

interface Grows {
  readonly name: string;
  readonly init: Expr;
  readonly rate: Expr;
}

type Let = { readonly name: string; readonly expr: Expr };

/**
 * 2026-12-21 — EVERYTHING ONE MORE STEP OF TIME DEPENDS ON, for the worker that solves ahead (`scene/solverClient.ts`): the parts as
 * they stand, every value (of the drawing, of every part), what waits for its time, what is still to be done again.
 */
export interface RunState {
  /** The same as last time: the same parts with the same connections — then only the values are taken over. */
  readonly shape: string;
  readonly world: WorldShot;
  readonly env: Readonly<Record<string, number | string>>;
  readonly parts: Readonly<Record<string, { readonly env: Readonly<Record<string, number | string>>; readonly words: readonly boolean[]; readonly wordFor: readonly number[]; readonly armed: readonly boolean[] }>>;
  readonly events: readonly boolean[];
  readonly rules: readonly { readonly armed: boolean; readonly fired: boolean }[];
  readonly pending: readonly ActShot[];
}

/** The plain values of an environment itself (not what it takes from the drawing's). */
const plainOf = (env: Env): Record<string, number | string> => {
  const out: Record<string, number | string> = {};
  for (const [k, v] of Object.entries(env)) if (typeof v === 'number' || typeof v === 'string') out[k] = v;
  return out;
};

export class Program {
  readonly env: Env = newEnv();
  readonly problems: Problem[] = [];
  readonly vars: readonly VarSpec[];
  readonly controls: readonly ControlSpec[];
  readonly panel: 'below' | 'side';
  readonly sim: SimSpec | null;
  /** 2026-10-18 — die Welt der Dinge (`null`: keine) — und ihre Werkstatt: jede Änderung, die jemand macht, geht dort durch. */
  readonly world: World | null = null;
  readonly workshop: Workshop | null = null;
  /** 2026-12-21 — a text lab: the learner's segments, links and structures over the world's texts (`text/textRun.ts`). */
  readonly text: TextRun | null = null;
  /** 2026-10-18 — erst vermuten, dann sehen (`null`: das Bild antwortet sofort). */
  readonly predict: PredictSpec | null;
  status: Status = 'ready';
  /** Ob etwas die Uhr `time` liest — dann läuft das Bild, solange es zu sehen ist. */
  usesTime = false;
  /** Schläft die Simulation (es geschah nichts mehr)? Eine Änderung weckt sie. */
  sleeping = false;
  /** 2026-10-18 — wie die Aufgabe gezogen wird (`liveTask.ts`). */
  private readonly plan: TaskPlan;
  /** Der Zufall dieses Bildes und was feststeht (Cogita) — „Nowe zadanie" zieht damit weiter. */
  private readonly random: () => number;
  private readonly given: Readonly<Record<string, number>>;
  /** Was unter dem Bild steht, solange man vermutet, und solange nichts gewählt ist — Texte mit `{…}` (die Zahlen dieser Aufgabe). */
  private readonly predictSay: Expr | null = null;
  private readonly hintSay: Expr | null = null;

  private readonly varBy: Map<string, VarSpec>;
  private readonly known = new Set<string>(BUILTINS);
  private readonly kindNames: ReadonlySet<string>;
  private readonly lets: Let[] = [];
  /** Die Rechnungen, die die Raten brauchen (in ihrer Reihenfolge) — nur sie laufen in den Zwischenschritten. */
  private simLets: Let[] = [];
  /** Mit einer Welt: die Rechnungen des Bildes, die von der Zeit abhängen — vor denen der Dinge, die sie lesen dürfen. */
  private preLets: Let[] = [];
  private readonly grows: Grows[] = [];
  private readonly events: SimEvent[] = [];
  private readonly until: Expr | null = null;
  private readonly rules: Rule[] = [];
  private readonly keeps: { readonly when: Expr; readonly say: string }[] = [];
  /** Die Werte, von denen der Anfang der Simulation abhängt. */
  private readonly initDeps = new Set<string>();
  private readonly changed = new Set<string>();
  private readonly gos: string[] = [];
  private readonly samplers = new Set<(env: Env) => void>();
  private readonly resetters = new Set<() => void>();
  private saidNow: Said | null = null;
  private reached = false;
  private carry = 0;
  private exploded = false;
  /** 2026-12-20 — the curves and formulas of the scene's kits; what values did over time; what is still to be done again (an answer played again). */
  private readonly functions: ReadonlyMap<string, KitFunction> | undefined;
  private readonly measures: Measures | null;
  private readonly joints: CompileOptions['joints'];
  private pending: ActShot[] = [];
  /** … all of it, and the parts as they were before (an answer is played from there each time). */
  private script: { readonly acts: readonly ActShot[]; readonly before: WorldShot } | null = null;
  /** 2026-12-20 — a condition on the scene over time, asked at the end of a run (`runFor`). */
  private readonly goal: Expr | null = null;
  private readonly wanted: readonly (Expr | null)[] = [];
  /** 2026-12-20 — the time goes slower than it should: this device cannot compute faster. */
  behind = false;
  /** 2026-12-20 — a run without a screen took longer than it may (`runFor` with a budget). */
  ranOut = false;
  /** 2026-12-20 — how fast the learner lets the time go (slow motion, fast forward) — times the `speed` of the drawing. */
  pace = 1;
  /** Die Uhr der Regeln (`for`): Sekunden der Wirklichkeit — in einer Prüfung die der Simulation. */
  private ruleClock = 0;
  private quietFor = 0;
  private headless = false;
  /** 2026-12-21 — who solves the next steps of the parts away from the page (`null`: they are solved here). */
  ahead: StepsAhead | null = null;
  /** Changes that are not time passing (see `World.revision`) — of the values of the drawing. */
  private revised = 0;
  /** Eine Prüfung ohne Simulation: was „so lange" gelten muss, gilt sofort. */
  private instant = false;
  private y0 = new Float64Array(0);
  private yt = new Float64Array(0);
  private k1 = new Float64Array(0);
  private k2 = new Float64Array(0);
  private k3 = new Float64Array(0);
  private k4 = new Float64Array(0);

  constructor(live: Live | null, options: ProgramOptions = {}) {
    const random = options.random ?? Math.random;
    this.random = random;
    this.given = options.fixed ?? {};
    this.vars = live?.vars ?? [];
    this.predict = live?.predict ?? null;
    this.controls = live?.controls ?? [];
    this.panel = live?.panel ?? 'below';
    this.varBy = new Map(this.vars.map((v) => [v.name, v]));
    const worldSpec = live?.world ?? null;
    this.kindNames = new Set(worldSpec?.kinds.map((k) => k.name) ?? []);

    for (const name of BUILTINS) this.env[name] = name === 'n' ? 1 : 0;
    /* Eine Aufgabe zum Vermuten beginnt angehalten. */
    if (this.predict?.start === true) this.env.held = 1;

    /* Die Namen zuerst — dann darf jede Rechnung jede andere sehen (eine spätere mit dem Wert des letzten Bildes). */
    for (const v of this.vars) this.known.add(v.name);
    for (const l of live?.lets ?? []) this.known.add(l.name);
    const sim = live?.sim ?? null;
    const stateNames: string[] = [];
    for (const s of sim?.state ?? []) {
      if (this.known.has(s.name)) { this.report({ where: `sim.state „${s.name}"`, error: tIn(appLang(), 'pageMotion.run.nameTaken'), source: s.name, at: 0 }); continue; }
      this.known.add(s.name);
      stateNames.push(s.name);
    }
    /* 2026-12-20 — the constants of the scene's kits are names like any other (a value of the drawing goes first). */
    const unit = worldSpec?.scene?.unit ?? null;
    for (const c of unit?.constants ?? []) if (!this.known.has(c.name)) { this.known.add(c.name); this.env[c.name] = c.value; }
    const kitFns = unit === null ? undefined : kitFunctions(unit.curves, unit.functions, unit.constants, (p) => this.report({ ...p, where: `world.unit.${p.where}` }));
    /* 2026-12-21 — a text lab: its texts, rule layers and structures are names, `segments`, `links` … functions; every change is published at once. */
    const textWorld = worldSpec?.scene?.text ?? null;
    if (textWorld != null) {
      const text = new TextRun(textWorld);
      this.text = text;
      for (const name of text.names()) this.known.add(name);
      for (const p of textWorldProblems(textWorld)) this.report({ where: 'world.texts', error: p, source: '', at: 0 });
      text.publish(this.env);
      text.subscribe(() => { text.publish(this.env); for (const name of text.names()) this.changed.add(name); this.wake(); });
    }
    this.functions = this.text === null ? kitFns : new Map([...(kitFns ?? []), ...this.text.functions()]);
    this.measures = worldSpec?.scene != null && (unit !== null || worldSpec.scene.time !== null) ? new Measures(this.env) : null;
    this.joints = jointsOf(worldSpec);
    const globalNames = new Set(this.known);
    /* Was über Dinge zusammenfasst (`all(belka, abs(mom) < tol)`), nennt ihre Namen — das ganze Bild kennt sie darum auch. */
    for (const k of worldSpec?.kinds ?? []) {
      for (const p of k.props) this.known.add(p.name);
      for (const l of k.lets) this.known.add(l.name);
      for (const s of k.state) this.known.add(s.name);
    }
    /* … und was jedes Ding von sich weiss (`count(things, !can)`, `all(belka, isroot)`). */
    if (worldSpec !== null) for (const name of THING_BUILTINS) this.known.add(name);
    /* 2026-12-18 — a scene: what its kernel writes into every thing (`all(lamp, through > 0)`), and `state` of the whole scene. */
    if (worldSpec?.scene != null) for (const name of [...SCENE_NAMES, ...sceneDataNames(worldSpec)]) this.known.add(name);

    for (const v of this.vars) {
      const given = options.fixed?.[v.name];
      const drawn = v.random === null ? v.value : v.random[0] + random() * (v.random[1] - v.random[0]);
      this.env[v.name] = this.fit(v, typeof given === 'number' && Number.isFinite(given) ? given : drawn);
    }
    for (const l of live?.lets ?? []) {
      this.lets.push({ name: l.name, expr: this.compile(l.value, `let „${l.name}"`) ?? ZERO });
      this.env[l.name] = 0;
    }

    if (worldSpec !== null) {
      /* Was im Bild von der Zeit abhängt (durch seine Rechnungen) — die Dinge, die es lesen, dann auch. */
      const dynamic = new Set<string>([...stateNames, 't']);
      for (const l of this.lets) if (l.expr.reads.some((r) => dynamic.has(r))) dynamic.add(l.name);
      this.preLets = this.lets.filter((l) => dynamic.has(l.name) && !l.expr.reads.includes('#world'));
      this.world = new World(worldSpec, this.env, globalNames, (p) => this.report(p), { fixed: options.fixed, random, dynamic, functions: this.functions, measures: this.measures });
      this.world.before = () => { for (const l of this.preLets) this.env[l.name] = l.expr.run(this.env); };
    }

    /* 2026-12-20 — a scene with equations needs a clock only when something in it depends on time. */
    const scene = this.world?.scene ?? null;
    const worldMoves = this.world !== null && (scene?.computes === true ? scene.moves : worldSpec!.kinds.some((k) => k.state.length > 0));
    this.sim = sim !== null && (stateNames.length > 0 || worldMoves) ? sim : null;
    if (scene !== null) scene.timeless = this.sim === null;
    if (this.sim !== null) {
      for (const s of this.sim.state) {
        if (!stateNames.includes(s.name)) continue;
        this.grows.push({
          name: s.name,
          init: this.compile(s.value, `sim.state „${s.name}".value`) ?? ZERO,
          rate: this.compile(s.rate, `sim.state „${s.name}".rate`) ?? ZERO
        });
        this.env[s.name] = 0;
      }
      this.events = this.sim.events.map((e, i) => ({
        when: this.compile(e.when, `sim.events[${i}].when`) ?? ZERO,
        set: this.assigns(e.set, `sim.events[${i}].set`),
        stop: e.stop,
        say: e.say === '' ? null : this.compileText(e.say, `sim.events[${i}].say`),
        mood: e.mood,
        armed: true
      }));
      this.until = this.sim.until === null ? null : this.compile(this.sim.until, 'sim.until');
      this.simLets = this.letsFor(this.grows.flatMap((g) => g.rate.reads));
      for (const name of this.depsOf(this.grows.flatMap((g) => g.init.reads))) if (this.varBy.has(name)) this.initDeps.add(name);
    }

    this.rules = (live?.rules ?? []).map((spec, i) => ({
      spec,
      when: this.compile(spec.when, `rules[${i}].when`, [], true) ?? ZERO,
      set: this.assigns(spec.set, `rules[${i}].set`),
      say: spec.say === '' ? null : this.compileText(spec.say, `rules[${i}].say`, true),
      armed: true,
      fired: false,
      since: null
    }));
    this.keeps = (worldSpec?.keep ?? []).map((k, i) => ({ when: this.compile(k.when, `world.keep[${i}]`) ?? ZERO, say: k.say }));

    /*
     * WAS DEN VERSUCH AUSMACHT: nicht nur der Anfang, auch was Regeln und
     * Ereignisse prüfen (das Ziel, die Masse beim Stoss). Wer das Ziel nach
     * einem Wurf verschiebt, beginnt einen neuen Versuch — sonst träfe der alte
     * Aufschlag plötzlich. Was nur in den Raten steht (die Schwerkraft), wirkt
     * weiter sofort.
     */
    if (this.sim !== null) {
      const watched = [...this.rules.flatMap((r) => r.when.reads), ...this.events.flatMap((e) => e.when.reads)];
      for (const name of this.depsOf(watched)) if (this.varBy.has(name)) this.initDeps.add(name);
      /* 2026-12-20 — parts with equations: a value changes the parts as they are now (turn a knob, and the lamp dims), it does not begin anew. */
      if (scene?.computes === true) this.initDeps.clear();
    }

    for (const c of this.controls) {
      if ('var' in c && !this.varBy.has(c.var)) this.report({ where: `controls (${c.type})`, error: tIn(appLang(), 'pageMotion.run.noVar', { name: c.var }), source: c.var, at: 0 });
    }
    this.controlValues = this.controls.map((c) => (c.type === 'readout' ? this.compile(c.value, `controls (readout „${c.label}")`, [], true) : null));
    this.controlSets = this.controls.map((c) => (c.type === 'button' ? this.assigns(c.set, `controls (button „${c.label}")`) : []));
    this.controlShows = this.controls.map((c, i) => (c.show === null ? null : this.compile(c.show, `controls[${i}].show`)));
    if (this.predict !== null) this.predictSay = this.compileText(this.predict.say, 'predict.say');
    if (options.goal !== undefined && options.goal !== '') this.goal = this.compile(options.goal, 'goal', [], true);
    this.wanted = (options.measure ?? []).map((source, i) => this.compile(source, `measure[${i}]`, [], true));
    if (worldSpec !== null && worldSpec.hint !== '') this.hintSay = this.compileText(worldSpec.hint, 'world.hint', true);

    /* Die Aufgabe ziehen — erst jetzt, da alles übersetzt ist (ihre Bedingungen lesen die Welt, das Ziel die Regeln). */
    this.plan = new TaskPlan(live?.task ?? null, this);
    this.plan.draw(random, this.given, new Set(), null);
    this.restart();
    if (this.text !== null && options.replay != null && options.replay.text !== undefined) this.text.load(readTextState(options.replay.text));
    if (options.replay !== undefined && options.replay !== null && this.world !== null) {
      /* Jedes geänderte Ding ein Zug — eine Antwort mit zu vielen Zügen bricht eine Regel wie `edits <= 2`. */
      this.env.edits = this.world.replay(options.replay);
      if ((options.replay.acts ?? []).length > 0) this.script = { acts: options.replay.acts!, before: this.world.snapshot(true) };
      this.restart();
    }
    if (this.world !== null) this.workshop = new Workshop(this, this.world);
    if (this.held && this.predict !== null) this.say(this.predictText());
  }

  /** Je Anzeige der Bedienung ihr Ausdruck, je Knopf seine Zuweisungen, je Element wann es zu sehen ist (Stelle wie in `controls`). */
  readonly controlValues: readonly (Expr | null)[];
  readonly controlSets: readonly (readonly Assign[])[];
  readonly controlShows: readonly (Expr | null)[];

  /** Einen Fehler merken — denselben nur einmal. */
  report(problem: Problem): void {
    if (!this.problems.some((p) => p.where === problem.where && p.error === problem.error && p.source === problem.source)) this.problems.push(problem);
  }

  /* -- Übersetzen ----------------------------------------------------------------- */

  /**
   * EINEN AUSDRUCK ÜBERSETZEN — mit den Namen dieses Bildes (und `extra`, etwa
   * dem Lauf einer Kurve). Ein Fehler wird gemerkt; gerechnet wird trotzdem,
   * mit 0 für jeden unbekannten Namen, damit ein Tippfehler nicht das ganze
   * Bild leer lässt.
   */
  compile(source: string, where: string, extra: readonly string[] = [], back = false): Expr | null {
    const own = extra.length === 0 ? this.known : new Set([...this.known, ...extra]);
    const made = compile(source, { known: (name) => own.has(name), kinds: this.kindNames, functions: this.functions, joints: this.joints, ...this.lookBack(back), ...this.textWords() });
    if (!isExprError(made)) {
      if (made.reads.includes('time')) this.usesTime = true;
      return made;
    }
    this.report({ where, error: made.error, source: made.source, at: made.at });
    const loose = compile(source, { kinds: this.kindNames, functions: this.functions, joints: this.joints, ...this.textWords() });
    return isExprError(loose) ? null : loose;
  }

  /** 2026-12-21 — in a text lab the values are records and lists: `tower.coverage`, `it.cat`, `xs[0]` (the language's `lists`). */
  private textWords(): Pick<CompileOptions, 'lists'> {
    return this.text === null ? {} : { lists: true };
  }

  /** 2026-12-20 — `max(led1.i)`, `period(u)`, `happened(damaged)`: in goals and displays the words look back over time (`scene/measure.ts`). */
  private lookBack(back: boolean): Pick<CompileOptions, 'measure'> {
    const { measures } = this;
    if (!back || measures === null) return {};
    return { measure: { arity: MEASURES, make: (name: string, args: readonly ((env: Env) => Val)[], nested: boolean) => measures.make(name, args, nested, () => [this.env]) } };
  }

  /** Ein Text mit `{…}` darin. */
  compileText(source: string, where: string, back = false): Expr | null {
    const made = compileText(source, { known: (name) => this.known.has(name), kinds: this.kindNames, functions: this.functions, joints: this.joints, ...this.lookBack(back), ...this.textWords() });
    if (!isExprError(made)) {
      if (made.reads.includes('time')) this.usesTime = true;
      return made;
    }
    this.report({ where, error: made.error, source: made.source, at: made.at });
    return null;
  }

  /** 2026-10-18 — ein Ausdruck in einem Ding der Welt (die Teile einer Art): mit den Namen der Dinge. */
  compileThing(source: string, where: string, extra: readonly string[] = [], text = false, kind?: string): Expr | null {
    if (this.world === null) return text ? this.compileText(source, where) : this.compile(source, where, extra);
    const within = this.world.within(kind);
    const made = text ? this.world.compileText(source, where, extra, within) : this.world.compile(source, where, extra, within);
    if (made !== null && made.reads.includes('time')) this.usesTime = true;
    return made;
  }

  private assigns(set: Readonly<Record<string, string>>, where: string, extra: readonly string[] = []): Assign[] {
    const out: Assign[] = [];
    for (const [name, source] of Object.entries(set)) {
      if (!this.varBy.has(name) && !this.grows.some((g) => g.name === name) && !(this.sim?.state.some((s) => s.name === name) ?? false)) {
        this.report({ where, error: tIn(appLang(), 'pageMotion.run.notSettable', { name }), source: name, at: 0 });
        continue;
      }
      const expr = this.compile(source, `${where} „${name}"`, extra);
      if (expr !== null) out.push({ name, expr });
    }
    return out;
  }

  /** Alle Namen, die diese Namen lesen — durch die Rechnungen hindurch. */
  private depsOf(names: readonly string[]): Set<string> {
    const out = new Set<string>();
    const queue = [...names];
    while (queue.length > 0) {
      const name = queue.pop()!;
      if (out.has(name)) continue;
      out.add(name);
      const l = this.lets.find((one) => one.name === name);
      if (l !== undefined) queue.push(...l.expr.reads);
    }
    return out;
  }

  /** Die Rechnungen, die diese Namen brauchen — in ihrer Reihenfolge. */
  private letsFor(names: readonly string[]): Let[] {
    const deps = this.depsOf(names);
    return this.lets.filter((l) => deps.has(l.name));
  }

  /* -- Werte -------------------------------------------------------------------------- */

  /** Ein Wert in seinen Grenzen, auf seinen Schritt gerastet. */
  fit(v: VarSpec, value: number): number {
    let out = Number.isFinite(value) ? value : v.value;
    if (v.step !== null) out = (v.min ?? 0) + Math.round((out - (v.min ?? 0)) / v.step) * v.step;
    out = clamp(out, v.min ?? -1e12, v.max ?? 1e12);
    /* Rundungsreste eines Schritts wie 0.1 nicht mitschleppen. */
    return Math.round(out * 1e9) / 1e9;
  }

  /** Eine Zahl eines Namens. */
  value(name: string): number {
    return toNum(this.env[name] ?? 0);
  }

  varOf(name: string): VarSpec | undefined {
    return this.varBy.get(name);
  }

  /** EINEN WERT SETZEN — von einem Schieber, einem Ziehen: was über die Zeit gemessen wurde, beginnt neu. */
  set(name: string, value: number): boolean {
    const done = this.put(name, value);
    if (done) this.rebuilt();
    return done;
  }

  /**
   * … auch von einer Regel. Hängt der
   * Anfang der Simulation daran, beginnt sie von vorn (steht sie noch am Anfang:
   * der Anfang folgt). Gibt zurück, ob sich etwas geändert hat.
   */
  private put(name: string, value: number): boolean {
    const spec = this.varBy.get(name);
    if (spec !== undefined) {
      const next = this.fit(spec, value);
      if (this.env[name] === next) return false;
      this.env[name] = next;
      this.revised += 1;
      this.changed.add(name);
      if (this.initDeps.has(name)) {
        const wasRunning = this.status === 'running';
        if (this.status === 'ready') this.initState();
        else this.restart();
        if (this.sim?.auto === true && wasRunning) this.status = 'running';
      }
      this.evalLets(this.lets);
      this.wake();
      return true;
    }
    if (this.grows.some((g) => g.name === name) || name === 'px' || name === 'py' || name === 'step') {
      if (!Number.isFinite(value) || this.env[name] === value) return false;
      this.env[name] = value;
      this.revised += 1;
      this.changed.add(name);
      return true;
    }
    return false;
  }

  /** Was sich seit dem letzten Mal geändert hat — und vergessen. Eine Welt meldet ihre Namen (`#world`: alles an ihr). */
  takeChanged(): Set<string> {
    const out = new Set(this.changed);
    this.changed.clear();
    this.world?.takeChanged(out);
    return out;
  }

  /** Die Werte, die man eingestellt hat — so wird eine Antwort gespeichert. */
  snapshot(): Record<string, number> {
    return Object.fromEntries(this.vars.map((v) => [v.name, this.value(v.name)]));
  }

  /** 2026-10-18 — der Bau der Welt, wie er gerade steht (für eine Antwort, zum Speichern). */
  worldSnapshot(): WorldShot | null {
    const shot = this.world?.snapshot() ?? null;
    if (this.text === null) return shot;
    return { ...(shot ?? { things: [] }), text: this.text.state() };
  }

  /* -- Laufen ----------------------------------------------------------------------- */

  act(action: Action): void {
    /* Angehalten zum Vermuten: nichts läuft von selbst — erst „Sprawdź" (`release`). */
    if (this.held && action !== 'reset') return;
    switch (action) {
      case 'run':
        if (this.sim === null) return;
        if (this.status === 'ended') this.restart();
        this.status = 'running';
        this.sleeping = false;
        this.quietFor = 0;
        return;
      case 'pause':
        if (this.status === 'running') this.status = 'paused';
        this.sleeping = false;
        return;
      case 'toggle':
        this.act(this.status === 'running' || this.sleeping ? 'pause' : 'run');
        return;
      case 'reset':
        this.restart();
        return;
    }
  }

  /* -- 2026-10-18: erst vermuten, dann sehen ---------------------------------------- */

  /** Steht das Bild still, damit man erst vermutet? */
  get held(): boolean {
    return truth(this.env.held);
  }

  /** „Sprawdź": loslassen — von vorn (die Waage, wie man sie eingestellt hat), die Zeit läuft, die Regeln gelten. */
  release(): void {
    this.env.held = 0;
    this.env.tries = toNum(this.env.tries) + 1;
    this.changed.add('held');
    this.changed.add('tries');
    this.restart();
    if (this.sim !== null) this.status = 'running';
    this.settle();
  }

  /** Wieder anhalten — zurück an den Anfang (festgehalten), und man vermutet von neuem. */
  hold(): void {
    if (this.predict === null) return;
    this.env.held = 1;
    this.changed.add('held');
    this.restart();
    this.say(this.predictText());
  }

  /** Was unter dem Bild steht, solange man vermutet — mit den Zahlen dieser Aufgabe. */
  predictText(): string {
    return this.predictSay === null ? this.predict?.say ?? '' : String(this.predictSay.run(this.env));
  }

  /** Der Hinweis der Welt, solange nichts gewählt ist — mit den Zahlen dieser Aufgabe. */
  hintText(): string {
    return this.hintSay === null ? this.world?.spec.hint ?? '' : String(this.hintSay.run(this.env));
  }

  /* -- 2026-10-18: jedes Mal eine andere Aufgabe (`liveTask.ts`) ------------------------------ */

  get task(): TaskSpec | null {
    return this.plan.spec;
  }

  /** Gibt es „Nowe zadanie" — eine Aufgabe mit Zufall, der nicht feststeht (in Cogita steht er je Versuch fest)? */
  redraws(): boolean {
    return this.plan.spec !== null && this.plan.spec.again !== '' && this.plan.free(this.given);
  }

  /** Was in dieser Aufgabe gezogen wurde (Werte und `ding.eigenschaft`) — so hält Cogita einen Versuch fest. */
  drawn(): Record<string, number> {
    return this.plan.drawn();
  }

  /** Die Lösung der Aufgabe (`task.solve`) mit ihren Zahlen. */
  solution(): Record<string, number> {
    return this.plan.solution();
  }

  /** Für `liveTask.ts`: eine gezogene Aufgabe aufbauen — die Rechnungen, die Dinge der Welt, der Anfang der Simulation. */
  begin(random: () => number, fixed: Readonly<Record<string, number>>): void {
    this.evalLets(this.lets);
    this.world?.startWith(random, fixed);
    this.pending = [];
    this.initState();
    this.world?.evalLets('all');
    if (this.world?.scene?.compute() === true) this.world.evalLets('all');
    this.evalLets(this.lets);
  }

  /** Für `liveTask.ts`: gilt gerade eine Regel mit `goal` (dann wäre die Aufgabe schon gelöst)? */
  goalNow(): boolean {
    return this.rules.some((r) => r.spec.goal && truth(r.when.run(this.env)));
  }

  /**
   * „NOWE ZADANIE": eine andere Aufgabe derselben Art — von vorn, ohne Züge
   * und Prüfungen; wer vermutet, vermutet neu. Was die Person selbst
   * eingestellt hat (Schalter, Schieber der Bedienung), bleibt.
   */
  newTask(): boolean {
    if (!this.redraws()) return false;
    const keep = new Set(this.controls.flatMap((c) => ('var' in c ? [c.var] : [])));
    this.plan.draw(this.random, this.given, keep, this.plan.key());
    this.env.edits = 0;
    this.env.tries = 0;
    for (const name of ['edits', 'tries', ...this.vars.map((v) => v.name)]) this.changed.add(name);
    this.world?.select(null);
    if (this.predict?.start === true || this.held) this.hold();
    else {
      this.restart();
      if (this.sim?.auto === true) this.act('run');
    }
    this.settle();
    return true;
  }

  /** Jemand ändert etwas: in einer Aufgabe zum Vermuten heisst das nach einer Prüfung — wieder anhalten, neu vermuten. */
  touchedByUser(): void {
    if (this.predict?.start === true && !this.held) this.hold();
  }

  /** Eine eingeschlafene Simulation wieder wecken (nach jeder Änderung). */
  wake(): void {
    if (this.sleeping) { this.sleeping = false; this.status = 'running'; }
    this.quietFor = 0;
  }

  /** 2026-12-20 — a little further, then stand still (the learner looks at one moment after the other): a twentieth of a second at the chosen speed. */
  single(): void {
    if (this.sim === null || this.held) return;
    if (this.status === 'ended') this.restart();
    this.sleeping = false;
    this.quietFor = 0;
    this.status = 'running';
    const { dt } = this.sim;
    const steps = Math.max(1, Math.round(0.05 * this.sim.speed * this.pace / dt));
    for (let i = 0; i < steps && this.status === 'running'; i += 1) this.stepOnce(dt);
    if (this.status === 'running') this.status = 'paused';
    this.changed.add('t');
    for (const g of this.grows) this.changed.add(g.name);
    this.settle();
  }

  /** Läuft etwas, das jedes Bild neu gezeichnet werden muss — auch eine Regel, die auf ihr `for` wartet? */
  busy(clock: boolean): boolean {
    return this.status === 'running' || (clock && this.usesTime) || this.rules.some((r) => r.since !== null && r.armed && r.spec.for > 0);
  }

  /** Die Spur, die ein Teil zieht: wird nach jedem Schritt gerufen (und vergisst bei `reset`). */
  onSample(sample: (env: Env) => void, reset: () => void): () => void {
    this.samplers.add(sample);
    this.resetters.add(reset);
    return () => { this.samplers.delete(sample); this.resetters.delete(reset); };
  }

  /** Von vorn: t = 0, der Anfang aus den Werten, die Regeln wieder scharf, die Spuren leer (der Bau einer Welt bleibt). */
  restart(): void {
    this.revised += 1;
    const { script, world } = this;
    if (script !== null) world!.restore(script.before);
    /* What was poured before this beginning stays poured: played again, it comes before the beginning too. */
    else if (world !== null && world.acts.length > 0) world.acts = world.acts.map((a) => ({ ...a, t: -1 }));
    this.status = 'ready';
    this.sleeping = false;
    this.quietFor = 0;
    this.carry = 0;
    this.exploded = false;
    this.env.t = 0;
    this.changed.add('t');
    this.initState();
    for (const e of this.events) e.armed = true;
    for (const r of this.rules) { r.armed = true; r.fired = false; r.since = null; }
    this.reached = false;
    this.saidNow = null;
    if (this.world !== null) this.world.said = null;
    for (const reset of this.resetters) reset();
    /* 2026-12-20 — the equations of a scene at the beginning; and what was done with its parts, when it is played again. */
    const scene = this.world?.scene ?? null;
    if (scene?.computes === true) { scene.compute(); this.world!.evalLets('all'); this.evalLets(this.lets); }
    if (script !== null) this.again(script.acts);
    this.measures?.reset();
    scene?.trace();
  }

  /** 2026-12-20 — actions to be done (again): those before the beginning, then the others when their moment comes. */
  private again(acts: readonly ActShot[]): void {
    const sorted = [...acts].sort((a, b) => a.t - b.t);
    this.world!.acts = [];
    this.pending = sorted.filter((a) => a.t < 0);
    if (this.pending.length > 0) { this.due(); this.initState(); this.world!.evalLets('all'); this.world!.scene?.compute(); this.world!.evalLets('all'); this.evalLets(this.lets); }
    this.pending = sorted.filter((a) => a.t >= 0);
    this.due();
  }

  private due(): void {
    if (this.pending.length === 0) return;
    const { world } = this;
    if (world === null || world.actions === null) { this.pending = []; return; }
    let any = false;
    while (this.pending.length > 0 && (this.sim === null || this.pending[0]!.t <= toNum(this.env.t) + 1e-9)) {
      const act = this.pending.shift()!;
      const a = world.get(act.a);
      const b = act.b === undefined ? null : world.get(act.b) ?? null;
      if (a !== undefined && (act.b === undefined || b !== null) && world.actions.run(act.name, a, b, act.value ?? null)) any = true;
    }
    if (any) { world.evalLets('all'); world.scene?.compute(); world.evalLets('all'); this.evalLets(this.lets); }
  }

  /** Which step of the scene's own steps was reached last (what is done in it is done). */
  private atStep = -1;

  /**
   * 2026-12-20 — A STEP OF THE SCENE (`world.steps`): what the teacher does in it — connects, pours, sets — is done. Going on it
   * is done to the scene as it stands; going back begins at the beginning, every step on the way for a moment. Gives
   * whether anything was done.
   */
  sceneStep(i: number): boolean {
    const steps = this.world?.scene?.spec.steps ?? [];
    if (this.world === null || i === this.atStep || !steps.some((s) => s.deeds !== null || s.pace !== null || s.run !== null)) return false;
    if (i < this.atStep) {
      this.world.reset();
      this.text?.load(null);
      for (const v of this.vars) if (!(v.name in this.given)) this.put(v.name, v.value);
      this.pace = 1;
      this.rebuilt();
      this.restart();
      if (this.sim?.auto === true) this.status = 'running';
      this.atStep = -1;
    }
    while (this.atStep < Math.min(i, steps.length - 1)) {
      this.atStep += 1;
      const s = steps[this.atStep]!;
      if (s.deeds !== null) { applyDeeds(this, s.deeds, true, true); this.rebuilt(); }
      if (s.pace !== null) this.pace = s.pace;
      if (s.run !== null) this.act(s.run ? 'run' : 'pause');
      this.wake();
      this.settle();
      if (this.atStep < i && this.sim !== null && this.status === 'running') for (let k = 0; k < Math.ceil(STEP_SECONDS / this.sim.dt) && this.status === 'running'; k += 1) this.stepOnce(this.sim.dt);
    }
    return true;
  }

  /** 2026-12-20 — the parts are others now (a wire, a value): what was measured over time begins anew. */
  rebuilt(): void {
    this.script = null;
    this.revised += 1;
    this.measures?.reset();
    if (this.world?.scene != null) this.world.scene.marks.stale = true;
  }

  private initState(): void {
    for (const g of this.grows) this.env[g.name] = 0;
    this.evalLets(this.lets);
    /* Zuerst alle Anfänge rechnen, dann setzen: ein Anfang darf einen anderen lesen, wie er vor dem Neubeginn war. */
    const starts = this.grows.map((g) => toNum(g.init.run(this.env)));
    this.grows.forEach((g, i) => { this.env[g.name] = Number.isFinite(starts[i]) ? starts[i] : 0; this.changed.add(g.name); });
    this.world?.initAllState();
    this.evalLets(this.lets);
  }

  private evalLets(list: readonly Let[]): void {
    for (const l of list) {
      const v = l.expr.run(this.env);
      if (this.env[l.name] !== v) { this.env[l.name] = v; this.changed.add(l.name); }
    }
  }

  /** Die Uhr des Bildes weiter (nur wenn es zu sehen ist) und die Simulation um `seconds` (Wirklichkeit). */
  advance(seconds: number, clock: boolean): void {
    if (seconds > 0) this.ruleClock += seconds;
    if (clock && this.usesTime && seconds > 0) {
      this.env.time = toNum(this.env.time) + seconds;
      this.changed.add('time');
    }
    if (this.status !== 'running' || this.sim === null || seconds <= 0 || this.held) return;
    const speed = this.sim.speed * this.pace;
    const unit = this.world?.scene?.computes === true;
    /* In slow motion a scene with equations takes smaller steps — still the same on every device. */
    const dt = unit && speed < 1 ? this.sim.dt * Math.max(speed, 0.01) : this.sim.dt;
    this.carry += seconds * speed;
    let steps = 0;
    const begun = unit ? Date.now() : 0;
    this.behind = false;
    /* 2026-12-21 — a scene with equations: a worker solves the steps, the page only shows them. Not there yet: the time waits, not the page. */
    const ahead = unit ? this.ahead : null;
    while (this.carry >= dt && this.status === 'running') {
      const next = ahead === null ? null : ahead.next(this, dt);
      if (next === 'wait') { this.carry = Math.min(this.carry, 0.1 * speed); this.behind = ahead!.slow; break; }
      const at = this.revision;
      this.timed = false;
      this.stepOnce(dt, next);
      if (next !== null && !this.timed) ahead!.played(this, at);
      this.carry -= dt;
      steps += 1;
      if (steps >= MAX_STEPS_PER_CALL || (unit && Date.now() - begun > FRAME_BUDGET)) { this.behind = this.carry >= dt; this.carry = 0; break; }
    }
    if (steps > 0) {
      this.changed.add('t');
      for (const g of this.grows) this.changed.add(g.name);
      /* Geschieht nichts mehr, schläft sie — das Telefon ruht, bis jemand etwas ändert. */
      if (this.sim.sleep && this.status === 'running' && this.quietFor >= QUIET_FOR) { this.status = 'paused'; this.sleeping = true; }
    }
  }

  /** Counts everything that changed otherwise than by the time. */
  get revision(): number { return this.revised + (this.world?.revision ?? 0); }
  /** Did a rule act in this step that waits by the clock of the wall (`for`)? The worker has another clock. */
  private timed = false;

  /** 2026-12-21 — the state for the worker, … */
  runState(): RunState {
    const world = this.world!;
    const things = world.ordered();
    const shot = world.snapshot(true);
    return {
      shape: JSON.stringify([shot.things.map((t) => [t.id, t.kind, t.parent, t.ends, t.place, t.tray, t.part]), shot.acts?.length ?? 0]),
      world: shot, env: plainOf(this.env),
      parts: Object.fromEntries(things.map((t) => [t.id, { env: plainOf(t.env), words: [...t.words], wordFor: [...t.wordFor], armed: [...t.armed] }])),
      events: this.events.map((e) => e.armed), rules: this.rules.map((r) => ({ armed: r.armed, fired: r.fired })), pending: [...this.pending]
    };
  }

  /** … taken over there … */
  takeState(s: RunState, sameShape: boolean): void {
    const world = this.world!;
    const scene = world.scene!;
    this.headless = true;
    scene.blind = true;
    if (!sameShape) world.restore(s.world);
    Object.assign(this.env, s.env);
    for (const t of world.ordered()) {
      const own = s.parts[t.id];
      if (own === undefined) continue;
      Object.assign(t.env, own.env);
      t.words = [...own.words];
      t.wordFor = [...own.wordFor];
      t.armed = [...own.armed];
    }
    world.acts = [...(s.world.acts ?? [])];
    this.events.forEach((e, i) => { e.armed = s.events[i] ?? true; });
    this.rules.forEach((r, i) => { r.armed = s.rules[i]?.armed ?? true; r.fired = s.rules[i]?.fired ?? false; r.since = null; });
    this.pending = [...s.pending];
    this.status = 'running';
    if (!sameShape) scene.unit = null;
    world.evalLets('all');
    scene.compute();
    world.evalLets('all');
    this.evalLets(this.lets);
    scene.unit?.restart();
  }

  /** … and one step there, written down (`null`: this scene computes nothing). */
  recordStep(dt: number): { readonly step: UnitStep | null; readonly runs: boolean } {
    const unit = this.world?.scene?.unit ?? null;
    if (unit === null) return { step: null, runs: false };
    unit.recording = true;
    unit.recorded = null;
    this.stepOnce(dt);
    return { step: unit.recorded, runs: this.status === 'running' };
  }

  /** Wie viele Grössen der Runge-Kutta trägt — die eigenen und die der Dinge (deren Zahl sich mit dem Bau ändert). */
  private sized(): number {
    const n = this.grows.length + (this.world?.slots.length ?? 0);
    if (this.y0.length !== n) {
      this.y0 = new Float64Array(n); this.yt = new Float64Array(n);
      this.k1 = new Float64Array(n); this.k2 = new Float64Array(n); this.k3 = new Float64Array(n); this.k4 = new Float64Array(n);
    }
    return n;
  }

  /** Die Raten an der Stelle `y` zur Zeit `t` — in `out`. */
  private rates(t: number, y: Float64Array, out: Float64Array): void {
    const env = this.env;
    const g = this.grows.length;
    env.t = t;
    for (let j = 0; j < g; j += 1) env[this.grows[j].name] = y[j];
    if (this.world !== null) {
      for (const l of this.preLets) env[l.name] = l.expr.run(env);
      this.world.writeState(y, g);
      this.world.evalLets('stage');
    }
    for (const l of this.simLets) env[l.name] = l.expr.run(env);
    for (let j = 0; j < g; j += 1) out[j] = toNum(this.grows[j].rate.run(env));
    this.world?.rates(out, g);
  }

  private readY(into: Float64Array): void {
    const g = this.grows.length;
    for (let j = 0; j < g; j += 1) into[j] = toNum(this.env[this.grows[j].name]);
    this.world?.readState(into, g);
  }

  private writeY(from: Float64Array): void {
    const g = this.grows.length;
    for (let j = 0; j < g; j += 1) this.env[this.grows[j].name] = from[j];
    this.world?.writeState(from, g);
  }

  /** 2026-12-20 — within a step: the solver goes in smaller pieces where something moves fast — what is measured and traced sees them. */
  private readonly watch = (): void => {
    if (this.measures?.any !== true && this.world?.scene?.tracing !== true) return;
    this.evalLets(this.lets);
    this.measures?.sample();
    this.world?.scene?.trace();
  };

  /** Ein Schritt Runge-Kutta (vierter Ordnung), dann Ereignisse, Ende, Regeln, Spuren. */
  private stepOnce(dt: number, solved: UnitStep | null = null): void {
    const n = this.sized();
    const env = this.env;
    const t = toNum(env.t);
    const { y0, yt, k1, k2, k3, k4 } = this;
    const scene = this.world?.scene?.computes === true ? this.world.scene : null;
    this.readY(y0);
    this.rates(t, y0, k1);
    for (let j = 0; j < n; j += 1) yt[j] = y0[j] + (dt / 2) * k1[j];
    this.rates(t + dt / 2, yt, k2);
    for (let j = 0; j < n; j += 1) yt[j] = y0[j] + (dt / 2) * k2[j];
    this.rates(t + dt / 2, yt, k3);
    for (let j = 0; j < n; j += 1) yt[j] = y0[j] + dt * k3[j];
    this.rates(t + dt, yt, k4);
    let broken = false;
    for (let j = 0; j < n; j += 1) {
      yt[j] = y0[j] + (dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]);
      if (!Number.isFinite(yt[j])) broken = true;
    }
    if (broken) {
      this.writeY(y0);
      env.t = t;
      this.status = 'ended';
      if (!this.exploded) {
        this.exploded = true;
        this.report({ where: 'sim', error: tIn(appLang(), 'pageMotion.run.infinite'), source: '', at: 0 });
      }
      return;
    }
    this.writeY(yt);
    env.t = t + dt;
    if (this.headless) this.ruleClock += dt;
    let moved = 0;
    if (scene !== null) {
      /* 2026-12-20 — the parts of a scene: their equations, events and states as one step (`scene/run.ts`, `scene/unit.ts`). */
      env.t = t;
      const before = scene.unit;
      if (!scene.advance(dt, this.watch, solved)) this.status = 'paused';
      moved = before === scene.unit && before !== null ? before.moved / dt : Infinity;
      if (this.pending.length > 0) this.due();
      if (this.world!.said !== null) { this.saidNow = { ...this.world!.said, goal: false }; this.world!.said = null; }
    } else if (this.world !== null) {
      this.world.touchState();
      this.world.evalLets('dynamic');
      this.world.events();
      if (this.world.said !== null) { this.saidNow = { ...this.world.said, goal: false }; this.world.said = null; }
    }
    this.evalLets(this.lets);

    for (const e of this.events) {
      if (!truth(e.when.run(env))) { e.armed = true; continue; }
      if (!e.armed) continue;
      this.apply(e.set);
      if (e.say !== null) this.saidNow = { text: String(e.say.run(env)), mood: e.mood, goal: false };
      if (e.stop) this.status = 'ended';
      /* Hat es seine Bedingung selbst aufgehoben (ein Anschlag), ist es gleich wieder scharf. */
      e.armed = !truth(e.when.run(env));
    }

    /* Ruhig ist, was sich über den ganzen Schritt (mit den Ereignissen) kaum bewegt hat — auch eine Belke, die am Anschlag liegt. */
    this.readY(yt);
    let most = 0;
    for (let j = 0; j < n; j += 1) most = Math.max(most, Math.abs(yt[j] - y0[j]));
    this.quietFor = most / dt < QUIET_RATE && moved < REST_RATE && this.pending.length === 0 && scene?.waiting() !== true ? this.quietFor + dt : 0;
    if (this.measures !== null) this.measures.sample();
    this.world?.scene?.trace();

    if (this.until !== null && truth(this.until.run(env))) this.status = 'ended';
    if (toNum(env.t) >= (this.sim?.max ?? Infinity)) this.status = 'ended';

    this.applyRules();
    for (const sample of this.samplers) sample(env);

    if (this.status === 'ended' && this.sim?.loop === true) {
      this.restart();
      this.status = 'running';
    }
  }

  /** Zuweisungen GLEICHZEITIG: erst alle rechnen, dann alle setzen (ein Stoss tauscht Geschwindigkeiten). */
  private apply(set: readonly Assign[]): void {
    if (set.length === 0) return;
    const values = set.map((a) => toNum(a.expr.run(this.env)));
    set.forEach((a, i) => {
      const spec = this.varBy.get(a.name);
      if (spec !== undefined) this.put(a.name, values[i]);
      else if (Number.isFinite(values[i])) { this.env[a.name] = values[i]; this.changed.add(a.name); }
    });
    this.evalLets(this.lets);
  }

  /** Die Regeln: eine, deren Bedingung wahr WIRD (und, mit `for`, so lange wahr BLEIBT), tut, was sie sagt. */
  private applyRules(): void {
    /* Solange man vermutet, schweigen die Regeln — kein Ziel, keine Meldung. */
    if (this.held) return;
    for (const r of this.rules) {
      const now = truth(r.when.run(this.env));
      if (!now) { r.since = null; if (!r.spec.once || !r.fired) r.armed = true; continue; }
      if (!r.armed) continue;
      if (r.spec.for > 0 && !this.instant) {
        if (r.since === null) r.since = this.ruleClock;
        if (this.ruleClock - r.since < r.spec.for - 1e-9) continue;
        this.timed = true;
      }
      r.armed = false;
      r.fired = true;
      this.apply(r.set);
      if (r.spec.goal) this.reached = true;
      if (r.say !== null) this.saidNow = { text: String(r.say.run(this.env)), mood: r.spec.mood, goal: r.spec.goal };
      if (r.spec.go !== null) this.gos.push(r.spec.go);
      if (r.spec.do !== null) this.act(r.spec.do);
    }
  }

  /** Nach einer Eingabe oder einem Bild: Rechnungen (der Dinge, dann des Bildes) und Regeln auf den neuesten Stand. */
  settle(): void {
    this.world?.evalLets('all');
    /* 2026-12-18 — the scene's kernel (only when its input changed), then what reads its results. */
    if (this.world?.scene?.compute() === true) { this.world.evalLets('all'); this.measures?.sample(); }
    this.evalLets(this.lets);
    this.mark();
    if (this.world?.said != null) { this.saidNow = { ...this.world.said, goal: false }; this.world.said = null; }
    this.applyRules();
  }

  /** 2026-12-20 — right, wrong, not yet: worked out again, and counted (`nright`, `nwrong`, `nopen`, `nchecks`). */
  private mark(): void {
    const marks = this.world?.scene?.marks;
    if (marks === undefined || !marks.any || !marks.update()) return;
    const { right, wrong, open, all } = marks.counts;
    for (const [name, n] of [['nright', right], ['nwrong', wrong], ['nopen', open], ['nchecks', all]] as const) if (this.env[name] !== n) { this.env[name] = n; this.changed.add(name); }
    this.changed.add('#marks');
    this.evalLets(this.lets);
  }

  /** 2026-12-20 — „Check": say now what is right, wrong, still open. */
  checkMarks(): void {
    this.world?.scene?.marks.check();
    this.changed.add('#marks');
  }

  /** Ein Knopf oder ein angetippter Teil: Werte setzen (übersetzt mit `prepare`), tun, weiter. */
  press(set: readonly Assign[], action: Action | null, go: string | null): void {
    this.apply(set);
    if (action !== null) this.act(action);
    if (go !== null) this.gos.push(go);
    this.wake();
    this.settle();
  }

  /** Übersetzte Zuweisungen — für Griffe und Teile, die man antippt (einmal, beim Bauen). */
  prepare(set: Readonly<Record<string, string>>, where: string, extra: readonly string[] = []): Assign[] {
    return this.assigns(set, where, extra);
  }

  /* -- 2026-10-18: für die Werkstatt (`liveEdit.ts`) ------------------------------------------ */

  /** Gibt es Regeln, die immer gelten müssen (`keep`)? */
  get guarded(): boolean {
    return this.keeps.length > 0;
  }

  /** Gilt noch alles, was immer gelten muss? Sonst: was dazu gesagt wird. */
  broken(): string | null {
    for (const k of this.keeps) if (!truth(k.when.run(this.env))) return k.say || tIn(appLang(), 'pageMotion.run.notAllowed');
    return null;
  }

  /** Ein Wert hat sich geändert (die Werkstatt zählt `edits`). */
  touch(name: string): void {
    this.changed.add(name);
  }

  /** Etwas unter das Bild schreiben (die Werkstatt: „Zapisano"). */
  say(text: string, mood: Mood = 'info'): void {
    this.saidNow = { text, mood, goal: false };
  }

  /* -- Melden ------------------------------------------------------------------------- */

  /** Die letzte Meldung (`null`: keine). */
  said(): Said | null {
    return this.saidNow;
  }

  /** Ist das Ziel erreicht (seit dem letzten Neubeginn)? */
  goalReached(): boolean {
    return this.reached;
  }

  /** Hat das Bild überhaupt ein Ziel? */
  hasGoal(): boolean {
    return this.rules.some((r) => r.spec.goal);
  }

  /** Wohin die Präsentation soll — und vergessen. */
  takeGos(): string[] {
    return this.gos.splice(0, this.gos.length);
  }

  /**
   * OHNE BILD BIS ZUM ENDE — für eine Prüfung (Cogita): von vorn, mit den
   * Werten, die jetzt stehen, laufen lassen, bis `until`, ein Ereignis mit
   * `stop`, `max` (höchstens zwei Minuten der Simulation) es beendet, ein Ziel
   * erreicht ist — oder alles zur Ruhe gekommen ist und keine Regel auf die
   * Zeit wartet. Ohne Simulation: die Regeln einmal. Gibt zurück, ob ein Ziel
   * erreicht wurde — irgendwann unterwegs.
   */
  runToEnd(): boolean {
    this.headless = true;
    this.env.held = 0;
    this.instant = this.sim === null;
    this.restart();
    this.settle();
    if (this.sim === null || this.reached) return this.reached;
    this.status = 'running';
    const loop = this.sim.loop;
    const limit = Math.min(this.sim.max, HEADLESS_SECONDS);
    const timed = this.rules.some((r) => r.when.reads.includes('t')) || (this.until?.reads.includes('t') ?? false) || this.events.some((e) => e.when.reads.includes('t'));
    const calm = Math.max(QUIET_FOR, ...this.rules.map((r) => r.spec.for)) + 0.5;
    let steps = 0;
    while (this.status === 'running' && steps < MAX_STEPS_HEADLESS && !this.reached) {
      this.stepOnce(this.sim.dt);
      steps += 1;
      /* Eine Schleife hört nie auf: eine Prüfung nimmt einen Durchgang. */
      if (loop && toNum(this.env.t) === 0) break;
      if (toNum(this.env.t) >= limit) break;
      if (!timed && this.quietFor >= calm) break;
    }
    if (this.status === 'running') this.status = 'ended';
    return this.reached;
  }

  /**
   * 2026-12-20 — A SCENE FROM THE BEGINNING FOR SO MANY SECONDS, without a picture (an answer checked, a drawing tried): the
   * parts as good as new, what was done with them done again in its time. What is measured over time counts from `after`
   * on (the swinging in is over). Gives how far it got.
   */
  runFor(seconds: number, after = 0, budget = Infinity): number {
    this.headless = true;
    this.ranOut = false;
    const begun = Date.now();
    const may = Math.min(budget, runsLeft());
    this.env.held = 0;
    this.instant = this.sim === null;
    this.restart();
    this.settle();
    if (this.sim === null) return 0;
    /* Where something is poured, the time counts from the last of it. */
    const last = this.pending[this.pending.length - 1];
    const end = Math.min(HEADLESS_SECONDS, last === undefined ? seconds : last.t + seconds);
    this.status = 'running';
    const { dt } = this.sim;
    let settled = after <= 0;
    for (let steps = 0; this.status === 'running' && toNum(this.env.t) < end - dt / 2 && steps < MAX_STEPS_HEADLESS; steps += 1) {
      this.stepOnce(dt);
      if (!settled && toNum(this.env.t) >= after - dt / 2) { settled = true; this.measures?.reset(); }
      /* At rest, with nothing left to wait for: the rest of the time changes nothing. */
      if (this.quietFor >= QUIET_FOR * 2 && this.measures?.any !== true) break;
      if (may !== Infinity && steps % 4 === 0 && Date.now() - begun > may) { this.ranOut = true; break; }
    }
    if (this.status === 'running') this.status = 'paused';
    this.settle();
    spendRun(Date.now() - begun, this.ranOut);
    return toNum(this.env.t);
  }

  /** On from here for so many seconds (a check that goes through the steps of a scene) — only while the time runs. */
  goOn(seconds: number): void {
    if (this.sim === null) return;
    this.wake();
    for (let k = 0; k < Math.ceil(seconds / this.sim.dt) && this.status === 'running'; k += 1) this.stepOnce(this.sim.dt);
    this.settle();
  }

  /** The values given at the beginning (`measure`), as they are now. */
  measured(): (Val | null)[] {
    return this.wanted.map((e) => (e === null ? null : e.run(this.env)));
  }

  /** 2026-12-21 (A4) — since when (simulated seconds) what looks back over time is measured (the run began, the parts changed). */
  measuredSince(): number {
    return this.measures?.since ?? 0;
  }

  /** Does the condition given at the beginning (`goal`) hold now? `null`: none was given, or it cannot be read. */
  goalHolds(): boolean | null {
    return this.goal === null ? null : truth(this.goal.run(this.env));
  }
}

