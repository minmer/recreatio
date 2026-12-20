/**
 * 2026-10-17 — EIN BILD ZUM ANFASSEN: was eine Zeichnung („Animacja",
 * `drawing.ts`) zusätzlich sagen kann, damit man mit ihr etwas TUT — einen
 * Winkel einstellen, einen Ball loswerfen, ein Pendel auslenken, eine Feder
 * dehnen — und sieht, was daraus folgt.
 *
 * <b>Das Vorbild ist Brilliant</b> (brilliant.org): eine Lektion ist eine
 * Folge kleiner Bildschirme, auf jedem ein Bild, mit dem man spielt, bevor
 * es erklärt wird; die Antwort ist oft das Bild selbst („stell den Winkel so
 * ein, dass der Ball trifft"). Hier ist dasselbe ALLGEMEIN gesagt, als Daten —
 * kein fertiges Pendel, sondern Wörter, aus denen jedes Pendel wird:
 *
 * <code>
 *   vars       was man einstellt          [{ "name": "kat", "value": 45, "min": 0, "max": 90, "unit": "°", "label": "Kąt" }]
 *   let        was daraus folgt           [{ "name": "zasieg", "value": "v0^2*sin(rad(2*kat))/g" }]
 *   sim        was sich mit der Zeit tut  { "state": [{ "name": "y", "value": "h0", "rate": "vy" }, …], "events": […], "until": "t > 5" }
 *   controls   womit man es einstellt     Schieber, Schalter, Wahl, Knopf, Anzeige
 *   rules      was geschieht, wenn …      { "when": "trafione", "say": "Trafione!", "mood": "ok", "goal": true, "go": "next" }
 * </code>
 *
 * An den Teilen der Zeichnung dazu: jeder Wert darf ein Ausdruck sein
 * (`"x": "=x0 + v*t"`), ein Teil lässt sich ziehen (`drag`) oder antippen
 * (`tap`), wiederholen (`repeat`, mit `i`), zeigen und verbergen (`show`); neue
 * Teile: Pfeil (Vektor), Linienzug, Kurve einer Funktion (`plot`), Spur
 * (`trace`) und Rahmen (`frame` — Welt-Koordinaten mit y nach oben, Achsen).
 *
 * <b>2026-10-18 — eine WELT von Dingen</b> (`world`): nicht mehr nur eine feste
 * Reihe benannter Werte, sondern Dinge, die man hinzufügt, verschiebt, an
 * andere hängt und wegnimmt — Belken mit Gewichten, Zahnräder, Planeten mit
 * Monden. Beschrieben wird je ART, was ein Ding hat (Eigenschaften mit
 * Grenzen), was daraus folgt (Rechnungen, auch über seine Kinder: `sum(children,
 * total*arm)`, und von seinem Elternteil: `parent.x`), wie es sich mit der Zeit
 * ändert (eigene Simulation), wie es aussieht (Teile wie in `elements`) und was
 * man mit ihm tun darf (ziehen, einstellen, anhängen, kopieren, entfernen);
 * die Welt selbst sagt, welche Dinge stehen, was davon gesperrt ist, wie viele
 * es höchstens sein dürfen und was immer gelten muss (`keep`). Kein Spiel ist
 * Code — die Waage ist ein Dokument wie jedes andere.
 *
 * <b>Hier nur das Lesen</b> (duldsam, wie überall: was nicht passt, fällt
 * weg) — klein genug für jede Seite. Übersetzt und gerechnet wird in
 * `liveRun.ts` und `liveWorld.ts`, gezeichnet in `LiveDrawing.tsx`; sie kommen
 * erst, wenn eine Seite ein solches Bild zeigt.
 */

import { t, texts } from '../../core/i18n';
import type { Shape } from './drawing';
import { clamp } from './motion';
import { isObject, record } from '../../core/jsonKit';
import { mergeKits } from './scene/kits';
import { portRef, readKindScene, readWorldScene, type KindScene, type WorldScene } from './scene/model';
import { readThingScene, readTime, type ThingScene } from './scene/unitModel';

/** Ein Name, wie er in einem Ausdruck stehen darf: Buchstaben (auch ą, ę…), Ziffern, Unterstrich — nicht vorn eine Ziffer. */
export const NAME = /^[\p{L}_][\p{L}\p{N}_]*$/u;

/**
 * DIE NAMEN, DIE ES SCHON GIBT: `t` die Zeit der Simulation (s), `time` die
 * Zeit, seit das Bild zu sehen ist, `step` die Stelle in der Szene einer
 * Präsentation (0 am Anfang, 1 nach dem ersten Schritt — dazwischen
 * fliessend), `i` und `n` in einem wiederholten Teil, `u` der Lauf einer Kurve,
 * `px`, `py` der Finger beim Ziehen; 2026-10-18 `held` — 1, solange das Bild
 * angehalten ist, damit man erst vermutet (`predict`), `tries` — wie oft schon
 * geprüft wurde.
 */
export const BUILTINS = ['t', 'time', 'step', 'i', 'n', 'u', 'px', 'py', 'edits', 'nthings', 'held', 'tries'] as const;

/**
 * 2026-10-18 — WAS JEDES DING EINER WELT VON SICH WEISS: ob es oben hängt
 * (`isroot`), wie tief (`depth`), an welcher Stelle unter seinen Geschwistern
 * (`index`), ob es gewählt ist (`selected`), wie viele Kinder es hat
 * (`nchildren`). Dazu im ganzen Bild: `edits` — wie viele Änderungen seit „Od
 * nowa", `nthings` — wie viele Dinge. 2026-10-18 `can` — 1, wenn man an
 * diesem Ding etwas ändern darf (ziehen, einstellen), 0, wenn es feststeht;
 * je Eigenschaft `can.pos` (siehe `expr.ts`): so zeigt eine Art, was gegeben
 * ist und was man ändert.
 */
export const THING_BUILTINS = ['isroot', 'depth', 'index', 'selected', 'nchildren', 'can'] as const;

/** Worüber sich zusammenfassen lässt (siehe `expr.ts`) — kein eigener Name darf so heissen. */
export const SETS = ['children', 'descendants', 'siblings', 'others', 'things'] as const;

/** Wer ein anderes Ding ist: `parent.x`, `root.x`, `outer.x`, `self.x` (siehe `expr.ts`). */
export const RELATIONS = ['parent', 'root', 'outer', 'self'] as const;

/**
 * 2026-12-20 — IN A SCENE besides: what lies in a place (`contents`), the connections at an element (`linked`, `incoming`,
 * `outgoing`) and, with a dot, `content.x` (the first thing in this place), `place.x` (where this thing lies), `from.x`,
 * `to.x` (the ends of a connection). These words are not reserved: a kind or a thing of that name goes first.
 */
export const SCENE_SETS = ['contents', 'linked', 'incoming', 'outgoing'] as const;
export const SCENE_RELATIONS = ['content', 'place', 'from', 'to'] as const;

/** Die Zusammenfassungen über eine Menge (siehe `expr.ts`). */
export const AGGREGATES = ['sum', 'avg', 'min', 'max', 'count', 'all', 'any'] as const;

export const LIVE_LIMITS = {
  vars: 40, lets: 80, state: 24, events: 20, controls: 16, rules: 30, options: 12,
  repeat: 400, samples: 600, trace: 3000, name: 32, label: 80, say: 300,
  kinds: 48, things: 120, props: 24, kindLets: 40, kindState: 12, kindEvents: 12, readouts: 8, keep: 12,
  require: 16, tries: 400
} as const;

export const ACTIONS = ['run', 'pause', 'toggle', 'reset'] as const;
export type Action = (typeof ACTIONS)[number];

export const ACTION_LABEL: Record<Action, string> = texts({ run: 'pageMotion.action.run', pause: 'pageMotion.action.pause', toggle: 'pageMotion.action.toggle', reset: 'pageMotion.action.reset' });

export const MOODS = ['ok', 'miss', 'info'] as const;
export type Mood = (typeof MOODS)[number];

/** Ein Wert, den man einstellt — ein Schieber, ein Schalter, ein Ziehen. */
export interface VarSpec {
  readonly name: string;
  readonly value: number;
  readonly min: number | null;
  readonly max: number | null;
  /** Wie fein — Schieber und Ziehen rasten darauf (vom Minimum aus gezählt). */
  readonly step: number | null;
  readonly unit: string;
  readonly label: string;
  /** Bei jedem Öffnen ein anderer Wert aus diesem Bereich (in Cogita: je Versuch). */
  readonly random: readonly [number, number] | null;
}

/** Ein Wert, der aus anderen folgt — jedes Bild neu gerechnet, in dieser Reihenfolge. */
interface LetSpec {
  readonly name: string;
  readonly value: string;
}

/** Eine Grösse der Simulation: wo sie anfängt (`value`) und wie schnell sie sich ändert (`rate` — die Ableitung nach der Zeit). */
interface StateSpec {
  readonly name: string;
  readonly value: string;
  readonly rate: string;
  /** 2026-12-20 — the size of this quantity (how exactly a scene follows it): 1, for a charge perhaps 1e-6. */
  readonly scale: number;
}

/** Ein Ereignis in der Simulation: wenn `when` wahr WIRD, werden Werte gesetzt (ein Aufprall), oder sie hält an. */
interface SimEvent {
  readonly when: string;
  readonly set: Readonly<Record<string, string>>;
  readonly stop: boolean;
  readonly say: string;
  readonly mood: Mood;
}

export interface SimSpec {
  readonly state: readonly StateSpec[];
  readonly events: readonly SimEvent[];
  /** Wann sie fertig ist (`t > 10`, `y < 0`). */
  readonly until: string | null;
  /** Der Schritt der Rechnung (s) — klein genug für Genauigkeit, gross genug fürs Telefon. */
  readonly dt: number;
  /** Wie schnell sie läuft (1 — wie die Uhr). */
  readonly speed: number;
  /** Läuft von selbst, sobald das Bild zu sehen ist (sonst: Knopf „Start"). */
  readonly auto: boolean;
  /** Fängt nach dem Ende von vorn an. */
  readonly loop: boolean;
  /** Spätestens nach so vielen Sekunden (der Simulation) ist Schluss. */
  readonly max: number;
  /**
   * 2026-10-18 — SCHLAFEN, WENN NICHTS MEHR GESCHIEHT: ändert sich keine Grösse
   * mehr merklich, hält die Rechnung an (das Telefon ruht) — und wacht bei der
   * nächsten Änderung von selbst auf.
   */
  readonly sleep: boolean;
}

interface ChoiceOption {
  readonly value: number;
  readonly label: string;
}

export type ControlSpec = (
  | { readonly type: 'slider' | 'number'; readonly var: string; readonly label: string; readonly unit: string; readonly digits: number | null }
  | { readonly type: 'toggle'; readonly var: string; readonly label: string }
  | { readonly type: 'choice'; readonly var: string; readonly label: string; readonly options: readonly ChoiceOption[] }
  | { readonly type: 'button'; readonly label: string; readonly do: Action | null; readonly set: Readonly<Record<string, string>>; readonly go: string | null }
  | { readonly type: 'readout'; readonly label: string; readonly value: string; readonly unit: string; readonly digits: number | null }
) & {
  /** 2026-10-18 — wann das Element zu sehen ist (ein Ausdruck: „Następny poziom" erst, wenn gelöst) — `null`: immer. */
  readonly show: string | null;
};

export const CONTROL_TYPES = ['slider', 'number', 'toggle', 'choice', 'button', 'readout'] as const;

/** Eine Regel: wenn `when` wahr WIRD — setzen, starten, anhalten, etwas sagen, weiter in der Präsentation. */
export interface RuleSpec {
  readonly when: string;
  readonly set: Readonly<Record<string, string>>;
  readonly do: Action | null;
  /** In einer Präsentation: wohin („next", „back", eine Szene, `link:<id>`). */
  readonly go: string | null;
  /** Was unter dem Bild erscheint — mit `{…}` darf gerechnet werden. */
  readonly say: string;
  readonly mood: Mood;
  /** Das ist das Ziel: erreicht — gelöst (und in Cogita: richtig beantwortet). */
  readonly goal: boolean;
  /** Nur einmal je Durchgang (bis „Od nowa"). */
  readonly once: boolean;
  /** 2026-10-18 — erst, wenn die Bedingung so viele Sekunden ununterbrochen gilt („stabil"). */
  readonly for: number;
}

export interface Live {
  readonly vars: readonly VarSpec[];
  readonly lets: readonly LetSpec[];
  readonly sim: SimSpec | null;
  readonly controls: readonly ControlSpec[];
  readonly rules: readonly RuleSpec[];
  /** Wo die Bedienung steht: unter dem Bild (immer auf dem Telefon) oder daneben, wo Platz ist. */
  readonly panel: 'below' | 'side';
  /** 2026-10-18 — die Dinge und ihre Arten (`null`: keine Welt). */
  readonly world: WorldSpec | null;
  /** 2026-10-18 — erst vermuten, dann sehen (`null`: das Bild antwortet sofort). */
  readonly predict: PredictSpec | null;
  /** 2026-10-18 — jedes Mal eine andere Aufgabe, gleich schwer (`null`: der Zufall der Werte, wie er fällt). */
  readonly task: TaskSpec | null;
}

/**
 * 2026-10-18 — ZUFALL MIT GLEICHER SCHWIERIGKEIT: Werte mit `random` (des
 * Bildes und der Dinge — auch Eigenschaften als Rechnung daraus, `"pos":
 * "=3 + s"`) werden gezogen, bis jede Bedingung (`require`) gilt, die
 * Aufgabe nicht schon am Anfang gelöst ist und die Lösung (`solve`) mit der
 * Hand zu erreichen ist. Was die Schwierigkeit gleich hält, sagt die Aufgabe
 * selbst (dieselben Schritte, Zahlen aus demselben Bereich, die Lösung auf
 * dem Raster) — kein Spiel ist dafür Code. Findet sich in `tries` Zügen
 * keine, gilt die Aufgabe mit den Werten, wie sie dastehen.
 */
export interface TaskSpec {
  /** Was für jede gezogene Aufgabe gelten muss — Ausdrücke wie `onstep(s, 0.25)`, `abs(s - 1) >= 1`. */
  readonly require: readonly string[];
  /** Was die Aufgabe löst: Wert (oder `ding.eigenschaft`) → Rechnung — muss erreichbar sein; in Cogita die Lösung. */
  readonly solve: Readonly<Record<string, string>>;
  /** Der Knopf für eine neue Aufgabe (`''`: keiner). */
  readonly again: string;
  /** Höchstens so oft wird gezogen. */
  readonly tries: number;
}

/** Ein Schlüssel einer Zuweisung: ein Wert des Bildes oder eine Eigenschaft eines Dings (`w2.pos`). */
const ASSIGN_KEY = /^[\p{L}_][\p{L}\p{N}_-]*(?:\.[\p{L}_][\p{L}\p{N}_]*)?$/u;

/**
 * ZUWEISUNGEN ALS TEXT — „kat = 45; v0 = sqrt(cel*g); w2.pos = 3 + s" — oder
 * als Objekt: je Wert eine Rechnung (die Lösung einer Aufgabe, in Cogita).
 */
export function readAssignText(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const put = (name: string, expr: string) => {
    const n = name.trim();
    const e = expr.trim();
    if (ASSIGN_KEY.test(n) && n.length <= 70 && e !== '' && e.length <= 400) out[n] = e;
  };
  if (isObject(value)) {
    for (const [k, v] of Object.entries(value)) if (typeof v === 'number' && Number.isFinite(v)) put(k, String(v)); else if (typeof v === 'string') put(k, v);
  } else if (typeof value === 'string') {
    for (const part of value.split(/[;\n]/)) {
      const at = part.search(/[=:]/);
      /* „11,5" ist eine Zahl mit Komma; in „max(a, b)" trennt das Komma Argumente. */
      const expr = part.slice(at + 1).trim();
      if (at > 0) put(part.slice(0, at), /^-?\d+,\d+$/.test(expr) ? expr.replace(',', '.') : expr);
    }
  }
  return out;
}

/** `{ "require", "solve", "new", "tries" }` — `null`: keine Aufgabe. */
function readTask(value: unknown): TaskSpec | null {
  if (!isObject(value)) return null;
  const require = (Array.isArray(value.require) ? value.require : typeof value.require === 'string' ? [value.require] : [])
    .slice(0, LIVE_LIMITS.require).map(exprOf).filter((x): x is string => x !== null);
  return {
    require,
    solve: readAssignText(value.solve),
    again: value.new === false ? '' : line(value.new, LIVE_LIMITS.label) || t('pageMotion.model.newTask'),
    tries: Math.round(clamp(finite(value.tries) ?? 200, 1, LIVE_LIMITS.tries))
  };
}

/**
 * 2026-10-18 — ERST VERMUTEN, DANN SEHEN: das Bild steht still — die
 * Simulation hält an (eine Waage wird festgehalten), Regeln schweigen, kein
 * Ziel, und was die Antwort verrät, zeigt sich nicht (`held` in den
 * Ausdrücken: eine Farbe, eine Summe). Man stellt ein, was man vermutet, und
 * drückt „Sprawdź": dann läuft es, und man sieht, was geschieht.
 */
export interface PredictSpec {
  /** Beginnt angehalten (eine Aufgabe; eine Änderung nach der Prüfung hält wieder an) — sonst läuft es, und man hält selbst an („Przewiduj"). */
  readonly start: boolean;
  /** Was unter dem Bild steht, solange es angehalten ist. */
  readonly say: string;
  /** Die Knöpfe: prüfen, nach einer Prüfung wieder anhalten, ohne `start` anhalten. */
  readonly check: string;
  readonly again: string;
  readonly hold: string;
}

/** `true` oder `{ "start", "say", "check", "again", "hold" }` — `null`: kein Vermuten. */
function readPredict(value: unknown): PredictSpec | null {
  if (value !== true && (typeof value !== 'object' || value === null || Array.isArray(value))) return null;
  const one = record(value);
  return {
    start: one.start !== false,
    say: line(one.say, LIVE_LIMITS.say) || t('pageMotion.model.predictSay'),
    check: line(one.check, LIVE_LIMITS.label) || t('pageMotion.model.check'),
    again: line(one.again, LIVE_LIMITS.label) || t('pageMotion.model.again'),
    hold: line(one.hold, LIVE_LIMITS.label) || t('pageMotion.model.hold')
  };
}

/* -- An einem Teil der Zeichnung ---------------------------------------------------- */

/** Eine Zahl — oder ein Ausdruck (`"=…"` im JSON; hier ohne das `=`). */
export type Num = number | { readonly expr: string };

/** Ziehen: der Finger setzt Werte — `x`/`y`: eine Zahl gleich der Stelle des Fingers; `set`: Rechnungen mit `px`, `py`. */
export interface DragSpec {
  readonly x: string | null;
  readonly y: string | null;
  readonly set: Readonly<Record<string, string>>;
  readonly label: string;
}

/** Antippen: setzen, starten, anhalten, weiter. */
export interface TapSpec {
  readonly set: Readonly<Record<string, string>>;
  readonly do: Action | null;
  readonly go: string | null;
  readonly label: string;
}

/** Die Achsen eines Rahmens. */
export interface Axes {
  readonly x: string;
  readonly y: string;
  readonly grid: boolean;
}

/* -- Duldsame Leser ------------------------------------------------------------------- */

const finite = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

const line = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** Namen, die schon vergeben sind: eingebaute, die eines Dings, Mengen und Beziehungen. */
const RESERVED: ReadonlySet<string> = new Set<string>([...BUILTINS, ...THING_BUILTINS, ...SETS, ...RELATIONS]);

/**
 * 2026-12-10 — WOMIT EIN EIGENER NAME ZUSAMMENSTÖSST (MCP `check_drawing`, Code `name.builtin`): `nameOf` lässt einen
 * vergebenen Namen still fallen — die Definition (in `vars`, `let`, `sim.state`, einem `set`, einer Eigenschaft …) gibt es dann
 * nicht. Ein Ausdruck, der ihn liest, bekommt den eingebauten Wert (`t`, `n` …) — oder, ausserhalb einer Welt, „unbekannter
 * Name" (`can`, `isroot`, `depth`, `index`, `selected`, `nchildren` kennt nur ein Bild mit `world`). Die Gruppen:
 * `builtin` (immer da), `thing` (was ein Ding einer Welt von sich weiss), `set` und `relation` (Mengen und Beziehungen in einer Welt).
 */
export type ReservedGroup = 'builtin' | 'thing' | 'set' | 'relation';

export function reservedGroup(name: string): ReservedGroup | null {
  if ((BUILTINS as readonly string[]).includes(name)) return 'builtin';
  if ((THING_BUILTINS as readonly string[]).includes(name)) return 'thing';
  if ((SETS as readonly string[]).includes(name)) return 'set';
  if ((RELATIONS as readonly string[]).includes(name)) return 'relation';
  return null;
}

export interface ReservedHit {
  readonly name: string;
  readonly group: ReservedGroup;
  /** Die Stelle im JSON (`vars[1].name`, `sim.state[0].name`, `rules[2].set`). */
  readonly where: string;
}

/**
 * JEDER VERGEBENE NAME, DEN EINE ZEICHNUNG SELBST DEFINIERT — in jedem Fach mit eigenem Namen: `vars`, `let`, `sim.state`,
 * die Schlüssel jedes `set` (Ereignisse, Regeln, Knöpfe, Antippen, Ziehen), `controls[].var`, `drag` x/y, in einer Welt die
 * Arten, ihre `props`/`let`/`state`/`drag`/`can.edit`. Der Lauf einer Kurve (`plot.var`) darf einen Namen verdecken — er fehlt hier.
 */
export function reservedNameHits(value: unknown): ReservedHit[] {
  const out: ReservedHit[] = [];
  const seen = new Set<string>();
  const hit = (raw: unknown, where: string) => {
    if (typeof raw !== 'string') return;
    const name = raw.trim();
    const group = reservedGroup(name);
    if (group === null || seen.has(`${where}|${name}`) || out.length >= 40) return;
    seen.add(`${where}|${name}`);
    out.push({ name, group, where });
  };
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const keys = (v: unknown, where: string) => { if (isObject(v)) for (const k of Object.keys(v)) hit(k, where); };
  const named = (v: unknown, where: string) => list(v).forEach((x, i) => hit(record(x).name, `${where}[${i}].name`));
  const shapes = (v: unknown, where: string, depth: number) => {
    if (depth > 8) return;
    list(v).forEach((raw, i) => {
      const s = record(raw);
      const at = `${where}[${i}]`;
      if (typeof s.drag === 'string') hit(s.drag, `${at}.drag`);
      else if (isObject(s.drag)) { hit(s.drag.x, `${at}.drag.x`); hit(s.drag.y, `${at}.drag.y`); keys(s.drag.set, `${at}.drag.set`); }
      if (isObject(s.tap)) keys(s.tap.set, `${at}.tap.set`);
      shapes(s.children, `${at}.children`, depth + 1);
    });
  };
  const one = record(value);
  named(one.vars, 'vars');
  named(one.let, 'let');
  const sim = record(one.sim);
  named(sim.state, 'sim.state');
  list(sim.events).forEach((e, i) => keys(record(e).set, `sim.events[${i}].set`));
  list(one.rules).forEach((r, i) => keys(record(r).set, `rules[${i}].set`));
  list(one.controls).forEach((c, i) => { hit(record(c).var, `controls[${i}].var`); keys(record(c).set, `controls[${i}].set`); });
  shapes(one.elements, 'elements', 0);
  list(one.symbols).forEach((s, i) => shapes(record(s).shapes, `symbols[${i}].shapes`, 1));
  list(record(one.world).kinds).forEach((raw, i) => {
    const k = record(raw);
    const at = `world.kinds[${i}]`;
    hit(k.name, `${at}.name`);
    named(k.props, `${at}.props`);
    named(k.let, `${at}.let`);
    named(k.state, `${at}.state`);
    list(k.events).forEach((e, j) => keys(record(e).set, `${at}.events[${j}].set`));
    keys(k.drag, `${at}.drag`);
    if (isObject(k.tap)) keys(k.tap.set, `${at}.tap.set`);
    list(record(k.can).edit).forEach((e) => hit(e, `${at}.can.edit`));
    shapes(k.shapes, `${at}.shapes`, 1);
  });
  return out;
}

/** Ein eigener Name: das Muster, nicht zu lang, keiner der vergebenen. */
export function nameOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name.length <= LIVE_LIMITS.name && NAME.test(name) && !RESERVED.has(name) ? name : null;
}

/** Ein Ausdruck: Text (ein `=` vorn darf stehen), eine Zahl, ja/nein. */
export function exprOf(value: unknown): string | null {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : null;
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value !== 'string') return null;
  const text = value.trim().replace(/^=\s*/, '');
  return text === '' || text.length > 1200 ? null : text;
}

/** Ein Wert eines Teils, der eine Rechnung ist: `"=v0*t"` — sonst `null` (dann gilt die Zahl). */
export function bindOf(value: unknown): string | null {
  return typeof value === 'string' && value.trim().startsWith('=') ? exprOf(value) : null;
}

/** Eine Zahl oder eine Rechnung (`"=…"`). */
export function numOf(value: unknown, fallback: number): Num {
  const n = finite(value);
  if (n !== null) return n;
  const b = bindOf(value);
  return b === null ? fallback : { expr: b };
}

/** Zuweisungen `{ "vy": "-e*vy" }` — nur eigene Namen. */
function assignsOf(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, raw] of Object.entries(record(value)).slice(0, 24)) {
    const name = nameOf(key);
    const expr = exprOf(raw);
    if (name !== null && expr !== null) out[name] = expr;
  }
  return out;
}

const actionOf = (value: unknown): Action | null => ((ACTIONS as readonly string[]).includes(String(value)) ? value as Action : null);
const moodOf = (value: unknown, fallback: Mood): Mood => ((MOODS as readonly string[]).includes(String(value)) ? value as Mood : fallback);
const goOf = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim().slice(0, 80) : null);

function readVar(value: unknown): VarSpec | null {
  const one = record(value);
  const name = nameOf(one.name);
  if (name === null) return null;
  const min = finite(one.min);
  const max = finite(one.max);
  const lo = min !== null && max !== null ? Math.min(min, max) : min;
  const hi = min !== null && max !== null ? Math.max(min, max) : max;
  const random = Array.isArray(one.random) && one.random.length === 2 && finite(one.random[0]) !== null && finite(one.random[1]) !== null
    ? [Math.min(one.random[0] as number, one.random[1] as number), Math.max(one.random[0] as number, one.random[1] as number)] as const
    : null;
  const step = finite(one.step);
  const start = finite(one.value) ?? lo ?? 0;
  return {
    name,
    value: clamp(start, lo ?? -1e12, hi ?? 1e12),
    min: lo, max: hi,
    step: step !== null && step > 0 ? step : null,
    unit: line(one.unit, 16),
    label: line(one.label, LIVE_LIMITS.label),
    random
  };
}

function readSim(value: unknown): SimSpec | null {
  if (typeof value !== 'object' || value === null) return null;
  const one = record(value);
  const seen = new Set<string>();
  const state: StateSpec[] = [];
  for (const raw of (Array.isArray(one.state) ? one.state : []).slice(0, LIVE_LIMITS.state)) {
    const s = record(raw);
    const name = nameOf(s.name);
    if (name === null || seen.has(name)) continue;
    seen.add(name);
    state.push({ name, value: exprOf(s.value) ?? '0', rate: exprOf(s.rate) ?? '0', scale: 1 });
  }
  /* 2026-10-18 — ohne eigene Grössen ist sie die Uhr einer Welt (deren Dinge ihre eigenen haben): Schritt, Tempo, von selbst, schlafen. */
  const events: SimEvent[] = [];
  for (const raw of (Array.isArray(one.events) ? one.events : []).slice(0, LIVE_LIMITS.events)) {
    const e = record(raw);
    const when = exprOf(e.when);
    if (when === null) continue;
    events.push({ when, set: assignsOf(e.set), stop: e.stop === true, say: line(e.say, LIVE_LIMITS.say), mood: moodOf(e.mood, 'info') });
  }
  return {
    state,
    events,
    until: exprOf(one.until),
    dt: clamp(finite(one.dt) ?? 0.002, 0.0002, 0.05),
    speed: clamp(finite(one.speed) ?? 1, 0.05, 50),
    auto: one.auto === true,
    loop: one.loop === true,
    max: clamp(finite(one.max) ?? 600, 0.1, 3600),
    sleep: one.sleep === true
  };
}

function readControl(value: unknown): ControlSpec | null {
  const one = record(value);
  const type = String(one.type ?? '');
  const label = line(one.label, LIVE_LIMITS.label);
  const digits = finite(one.digits) === null ? null : Math.round(clamp(finite(one.digits)!, 0, 6));
  const show = exprOf(one.show);
  switch (type) {
    case 'slider':
    case 'number': {
      const name = nameOf(one.var);
      return name === null ? null : { type, var: name, label, unit: line(one.unit, 16), digits, show };
    }
    case 'toggle': {
      const name = nameOf(one.var);
      return name === null ? null : { type, var: name, label, show };
    }
    case 'choice': {
      const name = nameOf(one.var);
      const options = (Array.isArray(one.options) ? one.options : []).slice(0, LIVE_LIMITS.options).flatMap((raw): ChoiceOption[] => {
        const o = record(raw);
        const v = finite(o.value);
        return v === null ? [] : [{ value: v, label: line(o.label, LIVE_LIMITS.label) || String(v) }];
      });
      return name === null || options.length < 2 ? null : { type, var: name, label, options, show };
    }
    case 'button': {
      const act = actionOf(one.do);
      const set = assignsOf(one.set);
      const go = goOf(one.go);
      return act === null && Object.keys(set).length === 0 && go === null ? null
        : { type, label: label || (act === null ? 'OK' : ACTION_LABEL[act]), do: act, set, go, show };
    }
    case 'readout': {
      const expr = exprOf(one.value);
      return expr === null ? null : { type, label, value: expr, unit: line(one.unit, 16), digits, show };
    }
    default:
      return null;
  }
}

function readRule(value: unknown): RuleSpec | null {
  const one = record(value);
  const when = exprOf(one.when);
  if (when === null) return null;
  const goal = one.goal === true;
  return {
    when,
    set: assignsOf(one.set),
    do: actionOf(one.do),
    go: goOf(one.go),
    say: line(one.say, LIVE_LIMITS.say),
    mood: moodOf(one.mood, goal ? 'ok' : 'info'),
    goal,
    once: one.once === true,
    for: clamp(finite(one.for) ?? 0, 0, 600)
  };
}

/** Was eine Zeichnung zum Anfassen macht — `null`: nichts davon (eine Zeichnung wie bisher). */
export function readLive(value: { vars?: unknown; let?: unknown; sim?: unknown; controls?: unknown; rules?: unknown; panel?: unknown; predict?: unknown; task?: unknown }, world: WorldSpec | null = null): Live | null {
  const names = new Set<string>();
  const vars: VarSpec[] = [];
  for (const raw of (Array.isArray(value.vars) ? value.vars : []).slice(0, LIVE_LIMITS.vars)) {
    const v = readVar(raw);
    if (v !== null && !names.has(v.name)) { names.add(v.name); vars.push(v); }
  }
  const lets: LetSpec[] = [];
  for (const raw of (Array.isArray(value.let) ? value.let : []).slice(0, LIVE_LIMITS.lets)) {
    const one = record(raw);
    const name = nameOf(one.name);
    const expr = exprOf(one.value);
    if (name !== null && expr !== null && !names.has(name)) { names.add(name); lets.push({ name, value: expr }); }
  }
  /* 2026-12-20 — a scene whose kits know time runs without a `sim` of its own (`world.time`); it rests when nothing moves. */
  const time = world?.scene?.time ?? null;
  const sim = readSim(value.sim) ?? (time === null ? null : { state: [], events: [], until: null, dt: time.step, speed: time.speed, auto: time.auto, loop: false, max: time.max, sleep: true });
  const controls = (Array.isArray(value.controls) ? value.controls : []).slice(0, LIVE_LIMITS.controls)
    .map(readControl).filter((c): c is ControlSpec => c !== null);
  const rules = (Array.isArray(value.rules) ? value.rules : []).slice(0, LIVE_LIMITS.rules)
    .map(readRule).filter((r): r is RuleSpec => r !== null);
  const predict = readPredict(value.predict);
  const task = readTask(value.task);
  if (vars.length === 0 && lets.length === 0 && sim === null && controls.length === 0 && rules.length === 0 && world === null && predict === null) return null;
  return { vars, lets, sim, controls, rules, panel: value.panel === 'side' ? 'side' : 'below', world, predict, task };
}

export function readDrag(value: unknown): DragSpec | null {
  if (typeof value === 'string') {
    const name = nameOf(value);
    return name === null ? null : { x: name, y: null, set: {}, label: '' };
  }
  if (typeof value !== 'object' || value === null) return null;
  const one = record(value);
  const drag = { x: nameOf(one.x), y: nameOf(one.y), set: assignsOf(one.set), label: line(one.label, LIVE_LIMITS.label) };
  return drag.x === null && drag.y === null && Object.keys(drag.set).length === 0 ? null : drag;
}

export function readTap(value: unknown): TapSpec | null {
  if (typeof value === 'string') {
    const act = actionOf(value);
    return act === null ? null : { set: {}, do: act, go: null, label: '' };
  }
  if (typeof value !== 'object' || value === null) return null;
  const one = record(value);
  const tap = { set: assignsOf(one.set), do: actionOf(one.do), go: goOf(one.go), label: line(one.label, LIVE_LIMITS.label) };
  return Object.keys(tap.set).length === 0 && tap.do === null && tap.go === null ? null : tap;
}

export function readAxes(value: unknown): Axes | null {
  if (value === true) return { x: '', y: '', grid: false };
  if (typeof value !== 'object' || value === null) return null;
  const one = record(value);
  return { x: line(one.x, 40), y: line(one.y, 40), grid: one.grid === true };
}

/* == 2026-10-18: die Welt ============================================================ */

/**
 * EINE EIGENSCHAFT EINES DINGS: ein Wert mit Grenzen (`min`, `max` dürfen
 * Rechnungen sein — „höchstens bis zum Ende der Belke, an der es hängt":
 * `parent.length`), Schritt, Einheit, Name; `apart` — zwischen Geschwistern
 * mindestens so viel Abstand in dieser Grösse (zwei Gewichte hängen nicht an
 * derselben Stelle); `new` — wo ein neu angehängtes Ding steht; `when` — ob
 * die Eigenschaft an diesem Ding überhaupt gilt (`!isroot`: nur, wo es hängt).
 */
export interface PropSpec {
  readonly name: string;
  readonly value: number;
  readonly min: string | null;
  readonly max: string | null;
  readonly step: number | null;
  readonly unit: string;
  readonly label: string;
  readonly apart: number | null;
  readonly new: string | null;
  readonly when: string | null;
  /** 2026-10-18 — nicht unter den Daten eines gewählten Dings (`quiet`: eine Leine, ein Ständer — sie ändern nur das Bild). */
  readonly quiet: boolean;
}

/** Eine Anzeige am gewählten Ding: „Moment: 12,0 kg·m". */
interface ReadoutSpec {
  readonly label: string;
  readonly value: string;
  readonly unit: string;
  readonly digits: number | null;
  /** Wann die Anzeige zu sehen ist (`!held`: nicht, solange man vermutet) — `null`: immer. */
  readonly show: string | null;
}

/** Eine ART von Dingen: was jedes hat, was daraus folgt, wie es sich bewegt, wie es aussieht, was man mit ihm tun darf. */
export interface KindSpec {
  readonly name: string;
  readonly label: string;
  readonly props: readonly PropSpec[];
  readonly lets: readonly LetSpec[];
  readonly state: readonly StateSpec[];
  readonly events: readonly SimEvent[];
  readonly shapes: readonly Shape[];
  /** Was Ziehen setzt (mit `px`, `py` — dem Finger in der Welt): `{ "pos": "parent.pivot + …" }`. */
  readonly drag: Readonly<Record<string, string>> | null;
  readonly tap: TapSpec | null;
  /** Was man am gewählten Ding einstellen darf. */
  readonly edit: readonly string[];
  /** Welche Arten man daran hängen darf. */
  readonly add: readonly string[];
  readonly remove: boolean;
  readonly copy: boolean;
  readonly readouts: readonly ReadoutSpec[];
  /** Wie viele Kinder höchstens. */
  readonly children: number;
  /** 2026-10-18 — wie ein Ding dieser Art in der Bedienung heisst (ein Text mit `{…}`: „{m} kg") — `''`: nur die Art. */
  readonly brief: string;
  /** 2026-10-18 — ein Ding, an dem man etwas ändern darf, trägt einen gestrichelten Ring (`false`: die Art zeigt es selbst, mit `can`). */
  readonly mark: boolean;
  /** 2026-12-18 — the scene words of the kind (ports, network role, connection) — `null`: none (`scene/model.ts`). */
  readonly scene: KindScene | null;
}

/** Ein Ding der Welt, wie es dasteht: Art, Elternteil, Eigenschaften (auch per Zufall oder als Rechnung), was gesperrt ist. */
interface ThingSpec {
  readonly id: string;
  readonly kind: string;
  readonly parent: string | null;
  readonly props: Readonly<Record<string, number>>;
  /** 2026-12-20 — where its own quantities begin (those that change over time), when not where the kind says. */
  readonly start: Readonly<Record<string, number>>;
  readonly random: Readonly<Record<string, readonly [number, number]>>;
  /** 2026-10-18 — Eigenschaften als Rechnung aus den Werten des Bildes (`"m": "=a"`) — gerechnet, wenn eine Aufgabe gezogen wird. */
  readonly exprs: Readonly<Record<string, string>>;
  /** `true`: nichts lässt sich ändern (nicht ziehen, nicht entfernen); eine Liste: diese Eigenschaften nicht. */
  readonly lock: true | readonly string[];
  /** 2026-12-18 — the element's own words (a card, a relation's label) — `''`: none. */
  readonly text: string;
  /** 2026-12-18 — a connection: its two ends ("id.port" or "id") — `null`: not a connection. */
  readonly ends: readonly [string, string] | null;
  /** 2026-12-18 — words and dates of the element (`"data": { "date": "0030-03-25" }`) — read by the rule kernel and by expressions. */
  readonly data: Readonly<Record<string, string>>;
  /** 2026-12-20 — where it lies (a place, the box), what is right in it, what is written in it — `null`: nothing of that. */
  readonly scene: ThingScene | null;
}

/** Was in dieser Welt überhaupt erlaubt ist — enger als die Arten es zulassen (ein Rätsel), nie weiter. */
interface WorldAllow {
  readonly add: boolean;
  readonly remove: boolean;
  readonly copy: boolean;
  readonly edit: boolean;
  readonly drag: boolean;
  /** Welche Arten ganz oben neu stehen dürfen (ein zweiter Ständer). */
  readonly roots: readonly string[];
}

/** Was immer gelten muss — eine Änderung, nach der es nicht gilt, wird zurückgenommen (und `say` erscheint). */
interface KeepSpec {
  readonly when: string;
  readonly say: string;
}

export interface WorldSpec {
  readonly kinds: readonly KindSpec[];
  readonly things: readonly ThingSpec[];
  readonly allow: WorldAllow;
  readonly limits: { readonly things: number; readonly depth: number };
  readonly keep: readonly KeepSpec[];
  /** Speichern, Laden und Ausgeben des Gebauten (die Werkstatt). */
  readonly save: boolean;
  /** Was unter dem Bild steht, solange nichts gewählt ist (ein Text mit `{…}`). */
  readonly hint: string;
  /**
   * 2026-10-18 — jede Eigenschaft, die man ändern darf, als eigene Zeile der
   * Bedienung (ohne erst ein Ding zu wählen) — `null`: von selbst, wenn
   * nichts hinzukommt oder wegfällt und es höchstens sechs sind (ein Rätsel).
   */
  readonly list: boolean | null;
  /** 2026-12-18 — the scene words of the world (space, kernel, look, callouts, cards, steps) — `null`: not a scene. */
  readonly scene: WorldScene | null;
}

const ALLOW_ALL: WorldAllow = { add: true, remove: true, copy: true, edit: true, drag: true, roots: [] };

/** Die Schlüssel eines Dings, die keine Eigenschaften sind. */
const THING_KEYS = new Set(['id', 'kind', 'parent', 'lock', 'connect', 'text', 'a', 'b', 'data', 'set']);

function readProp(value: unknown): PropSpec | null {
  const one = record(value);
  const name = nameOf(one.name);
  if (name === null) return null;
  const step = finite(one.step);
  const apart = finite(one.apart);
  return {
    name,
    value: finite(one.value) ?? 0,
    min: exprOf(one.min),
    max: exprOf(one.max),
    step: step !== null && step > 0 ? step : null,
    unit: line(one.unit, 16),
    label: line(one.label, LIVE_LIMITS.label),
    apart: apart !== null && apart > 0 ? apart : null,
    new: exprOf(one.new),
    when: exprOf(one.when),
    quiet: one.quiet === true
  };
}

function readKind(value: unknown, shapesOf: (list: unknown) => Shape[]): KindSpec | null {
  const one = record(value);
  const name = nameOf(one.name);
  if (name === null) return null;
  const names = new Set<string>();
  const unique = <T extends { name: string }>(list: readonly (T | null)[], max: number): T[] => {
    const out: T[] = [];
    for (const x of list) {
      if (x === null || names.has(x.name) || out.length >= max) continue;
      names.add(x.name);
      out.push(x);
    }
    return out;
  };
  const props = unique((Array.isArray(one.props) ? one.props : []).map(readProp), LIVE_LIMITS.props);
  const lets = unique((Array.isArray(one.let) ? one.let : []).map((raw): LetSpec | null => {
    const l = record(raw);
    const n = nameOf(l.name);
    const e = exprOf(l.value);
    return n === null || e === null ? null : { name: n, value: e };
  }), LIVE_LIMITS.kindLets);
  const state = unique((Array.isArray(one.state) ? one.state : []).map((raw): StateSpec | null => {
    const s = record(raw);
    const n = nameOf(s.name);
    return n === null ? null : { name: n, value: exprOf(s.value) ?? '0', rate: exprOf(s.rate) ?? '0', scale: Math.abs(finite(s.scale) ?? 1) || 1 };
  }), LIVE_LIMITS.kindState);
  const events: SimEvent[] = [];
  for (const raw of (Array.isArray(one.events) ? one.events : []).slice(0, LIVE_LIMITS.kindEvents)) {
    const e = record(raw);
    const when = exprOf(e.when);
    if (when !== null) events.push({ when, set: assignsOf(e.set), stop: false, say: line(e.say, LIVE_LIMITS.say), mood: moodOf(e.mood, 'info') });
  }
  const can = record(one.can);
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(nameOf).filter((x): x is string => x !== null) : []);
  const readouts = (Array.isArray(one.readouts) ? one.readouts : []).slice(0, LIVE_LIMITS.readouts).flatMap((raw): ReadoutSpec[] => {
    const r = record(raw);
    const v = exprOf(r.value);
    const digits = finite(r.digits);
    return v === null ? [] : [{ label: line(r.label, LIVE_LIMITS.label), value: v, unit: line(r.unit, 16), digits: digits === null ? null : Math.round(clamp(digits, 0, 6)), show: exprOf(r.show) }];
  });
  let drag = isObject(one.drag) ? assignsOf(one.drag) : null;
  /* 2026-12-18 — a scene element has a place (x, y: implicit props — an author pin, or the layout's); `can.drag` moves it. */
  const scene = readKindScene(one);
  if (scene !== null && scene.link === null) {
    for (const axis of ['x', 'y']) {
      if (!names.has(axis) && props.length < LIVE_LIMITS.props) {
        names.add(axis);
        props.push({ name: axis, value: 0, min: null, max: null, step: null, unit: '', label: '', apart: null, new: null, when: null, quiet: true });
      }
    }
    if (scene.drag && (drag === null || Object.keys(drag).length === 0)) drag = { x: 'px', y: 'py' };
    /* 2026-12-20 — a part that can be turned: its ports and its picture, by quarters. */
    if (scene.turn && !names.has('turn') && props.length < LIVE_LIMITS.props) {
      names.add('turn');
      props.push({ name: 'turn', value: 0, min: null, max: null, step: 90, unit: '°', label: '', apart: null, new: null, when: null, quiet: true });
    }
  }
  return {
    name,
    label: line(one.label, LIVE_LIMITS.label) || name,
    props, lets, state, events,
    shapes: shapesOf(one.shapes),
    drag: drag !== null && Object.keys(drag).length > 0 ? drag : null,
    tap: readTap(one.tap),
    edit: list(can.edit),
    add: list(can.add),
    remove: can.remove === true,
    copy: can.copy === true,
    readouts,
    children: Math.round(clamp(finite(one.children) ?? 24, 0, LIVE_LIMITS.things)),
    brief: line(one.brief, LIVE_LIMITS.label),
    mark: one.mark !== false,
    scene
  };
}


/** 2026-12-18 — the words of a thing: names → short texts (at most 12). */
function dataOf(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(record(value)).slice(0, 12)) {
    const name = nameOf(k);
    if (name !== null && (typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v)))) out[name] = String(v).trim().slice(0, 120);
  }
  return out;
}

/** Eine Kennung eines Dings: kurz, ohne Leerzeichen, nicht wie eine Beziehung. */
const idOf = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  return /^[\p{L}_][\p{L}\p{N}_-]{0,31}$/u.test(id) && !(RELATIONS as readonly string[]).includes(id) && id !== 'can' ? id : null;
};

function readThing(value: unknown, kinds: ReadonlyMap<string, KindSpec>): ThingSpec | null {
  const one = record(value);
  const id = idOf(one.id);
  const kind = typeof one.kind === 'string' ? kinds.get(one.kind.trim()) : undefined;
  if (id === null || kind === undefined) return null;
  const props: Record<string, number> = {};
  const random: Record<string, [number, number]> = {};
  const exprs: Record<string, string> = {};
  const known = new Set(kind.props.map((p) => p.name));
  /* 2026-12-20 — a quantity that changes over time may begin with a value of this thing's own ("uc": 3 — already charged);
     the values may also stand together in "set", as in the box of parts. */
  const start: Record<string, number> = {};
  const states = new Set(kind.state.map((s) => s.name));
  for (const [key, raw] of Object.entries({ ...record(one.set), ...one })) {
    if (!THING_KEYS.has(key) && states.has(key) && finite(raw) !== null) { start[key] = raw as number; continue; }
    if (THING_KEYS.has(key) || !known.has(key)) continue;
    const n = finite(raw);
    if (n !== null) { props[key] = n; continue; }
    const bound = bindOf(raw);
    if (bound !== null) { exprs[key] = bound; continue; }
    const r = record(raw).random;
    if (Array.isArray(r) && r.length === 2 && finite(r[0]) !== null && finite(r[1]) !== null) {
      random[key] = [Math.min(r[0] as number, r[1] as number), Math.max(r[0] as number, r[1] as number)];
    }
  }
  const lock = one.lock === true ? true as const : Array.isArray(one.lock) ? one.lock.filter((x): x is string => typeof x === 'string' && known.has(x)) : [];
  /* 2026-12-18 — a connection needs both ends; it hangs on nothing. */
  const a = portRef(one.a);
  const b = portRef(one.b);
  const isLink = kind.scene?.link != null;
  if (isLink && (a === null || b === null)) return null;
  const end = (r: readonly [string, string]) => (r[1] === '' ? r[0] : `${r[0]}.${r[1]}`);
  const ends = isLink && a !== null && b !== null ? [end(a), end(b)] as const : null;
  return { id, kind: kind.name, parent: isLink ? null : idOf(one.parent), props, start, random, exprs, lock, text: line(one.text, 120), ends, data: dataOf(one.data), scene: readThingScene(one) };
}

/**
 * DIE WELT AUS DEM DOKUMENT — `null`: keine. Dinge mit unbekannter Art, einem
 * Elternteil, das es nicht gibt, oder einer doppelten Kennung fallen weg;
 * ein Kreis (ein Ding ist sein eigener Vorfahr) wird an der Stelle gekappt,
 * an der er sich schliesst.
 */
export function readWorld(raw: unknown, shapesOf: (list: unknown) => Shape[]): WorldSpec | null {
  if (!isObject(raw)) return null;
  /* 2026-12-20 — the kits a scene names come first: from here on their kinds are kinds like any other. */
  const value = mergeKits(raw).world;
  const kinds: KindSpec[] = [];
  const byName = new Map<string, KindSpec>();
  for (const raw of (Array.isArray(value.kinds) ? value.kinds : []).slice(0, LIVE_LIMITS.kinds)) {
    const k = readKind(raw, shapesOf);
    if (k !== null && !byName.has(k.name) && !(SETS as readonly string[]).includes(k.name)) { kinds.push(k); byName.set(k.name, k); }
  }
  /* 2026-12-21 — a text lab has no kinds of parts: its texts are what it is about. */
  if (kinds.length === 0 && !(Array.isArray(value.texts) && value.texts.length > 0)) return null;
  const things: ThingSpec[] = [];
  const ids = new Set<string>();
  for (const raw of (Array.isArray(value.things) ? value.things : []).slice(0, LIVE_LIMITS.things)) {
    const t = readThing(raw, byName);
    if (t !== null && !ids.has(t.id)) { ids.add(t.id); things.push(t); }
  }
  /* Ein Elternteil muss es geben, und kein Ding darf sein eigener Vorfahr sein. */
  const parentOf = new Map(things.map((t) => [t.id, t.parent]));
  const kept = things.filter((t) => {
    const seen = new Set<string>([t.id]);
    for (let p = t.parent; p !== null; p = parentOf.get(p) ?? null) {
      if (!parentOf.has(p) || seen.has(p)) return false;
      seen.add(p);
    }
    return true;
  });
  /* 2026-12-18 — a connection whose end names no element (or names another connection) falls away. */
  const elementIds = new Set(kept.filter((t) => t.ends === null).map((t) => t.id));
  const joined = kept.filter((t) => t.ends === null || t.ends.every((e) => elementIds.has(e.split('.')[0])));
  const own = readWorldScene(value) ?? (kinds.some((k) => k.scene !== null) ? readWorldScene({ space: { kind: 'free' }, allow: value.allow }) : null);
  /* 2026-12-20 — a kit whose quantities change by themselves needs no word about time: they run ("time": false — they stand). */
  const runs = own !== null && own.time === null && value.time !== false && (Array.isArray(raw.kits) || isObject(value.unit)) && kinds.some((k) => k.state.length > 0);
  const scene = runs ? { ...own, time: readTime(true) } : own;
  /* 2026-12-20 — a thing lies in a place of this world, or it does not lie anywhere. */
  const places = new Set(joined.filter((t) => byName.get(t.kind)?.scene?.slot != null).map((t) => t.id));
  const lying = joined.map((t): ThingSpec => (t.scene === null || t.scene.place === null || (t.ends === null && t.scene.place !== t.id && places.has(t.scene.place)) ? t : { ...t, scene: { ...t.scene, place: null } }));
  const allow = record(value.allow);
  const flag = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
  const limits = record(value.limits);
  return {
    kinds,
    things: lying,
    allow: {
      add: flag(allow.add, ALLOW_ALL.add), remove: flag(allow.remove, ALLOW_ALL.remove), copy: flag(allow.copy, ALLOW_ALL.copy),
      edit: flag(allow.edit, ALLOW_ALL.edit), drag: flag(allow.drag, ALLOW_ALL.drag),
      roots: (Array.isArray(allow.roots) ? allow.roots : []).filter((r): r is string => typeof r === 'string' && byName.has(r))
    },
    limits: {
      things: Math.round(clamp(finite(limits.things) ?? (scene === null ? 40 : Math.max(40, lying.length + 40)), 1, LIVE_LIMITS.things)),
      depth: Math.round(clamp(finite(limits.depth) ?? 6, 1, 12))
    },
    keep: (Array.isArray(value.keep) ? value.keep : []).slice(0, LIVE_LIMITS.keep).flatMap((raw): KeepSpec[] => {
      const k = record(raw);
      const when = exprOf(k.when);
      return when === null ? [] : [{ when, say: line(k.say, LIVE_LIMITS.say) }];
    }),
    save: value.save === true,
    hint: line(value.hint, LIVE_LIMITS.say),
    list: typeof value.list === 'boolean' ? value.list : null,
    scene
  };
}
