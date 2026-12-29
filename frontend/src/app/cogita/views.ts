/**
 * WIDOKI (2026-10-22, Schritt 9) — ein Widok ist ein Dokument der Baza
 * (`view`): eine Auswahl (die Schritte aus `selection.ts`, dieselben wie die
 * Knoten einer Powtórka), eine Suche, Gruppen, Spalten, eine Reihenfolge, die
 * Plätze auf der Leinwand — und wie er sich zeigt.
 *
 * <code>
 *   { name, mode: "table" | "tree" | "canvas" | "matrix" | "map" | "outline" | "quilt" | "landscape",
 *     steps: [{ type: "source.kind", config: { kind } }, { type: "follow", config: { field, back } },
 *             { type: "filter.rule", config: { rule } }],
 *     query, group: { by: "kind" } | { by: "field", field } | { by: "axis", kind, via, through?, depth?, sort?, group? },
 *     columns: [klucze pól | "#axis:<rodzaj>"], sort: { key, dir }, positions: { id: { x, y } },
 *     matrix: { rows: grupowanie, cols: grupowanie }, landscape: { budget, bands?: { ring, due, known } } }
 * </code>
 *
 * 2026-10-22 (Schritt 10) — <b>Macierz</b>: Zeilen und Spalten sind zwei
 * Gruppierungen, ein Feld hält, was zu beiden gehört. 2026-10-23 (Schritt 5):
 * eine Achse ist ein RODZAJ (`selection.ts`, `Axis`) — 20 Tajemnice × 12
 * Obszary, nach einem Feld geordnet, unter Überschriften (część, grupa); ein
 * Eintrag gehört zu einem Wert, wenn er über ein Verweisfeld auf ihn zeigt
 * (direkt oder über einen Schritt). Themen gibt es nicht mehr. <b>Mapa</b>:
 * die Einträge im Nebel des Lernens (aus „Mapa wiedzy"). Eine Spalte kann eine
 * Achse sein (`#axis:<rodzaj>`): die Werte, auf die der Eintrag zeigt. Und ein
 * Widok wird eine Powtórka (`viewToRevision`) — dieselben Schritte als Knoten.
 *
 * Gezeigt wird er in „Wpisy" (`EntityList.tsx`) und auf einer Seite (der
 * Baustein „Widok", `pages/parts/view.tsx`). Die alte Gestalt (bis Schritt 9:
 * `kind` + `rule`) wird gelesen und als Schritte verstanden; geschrieben wird
 * die neue.
 */

import { readGraph, type Graph } from './graph';
import { fmtDate, t, texts } from '../core/i18n';
import { itemDue, itemKnowness, type Gauge } from './knowing';
import { KNOWN, shareOf } from './knowness';
import { levelLabel } from './prerequisites';
import { fieldsOf, fieldText, labelOf, valuesOf, type Entity, type FieldDef, type KindDef, type Lookup } from './schema';
import {
  axisMembersOf, groupsOf, readGrouping, readRule, readSteps, runSteps, isSource, wasTopicGrouping, RETIRED_STEP, retiredTopic,
  type Group, type Grouping, type RuleGroup, type SelectContext, type Step
} from './selection';
import { childrenOf, orderByPlace, parentsOf, placeOf } from './structure';
import { isObject } from '../core/jsonKit';

/**
 * 2026-10-24 — `outline` (Struktura): die Einträge mit dem, wohin ihre „Idź po odwołaniu"-Schritte führen, als ein lesbares Ganzes (`viewOutline`).
 * 2026-11-01 — `quilt` (Postępy, Lemma): je Eintrag eine Kachel in der Farbe dessen, wie gut der Betrachter ihn kann — in den
 * Gruppen des Widoku; ein Klick zeigt, was zu lesen ist, die Fragen und „Ćwicz to" (`quilt.ts`, `QuiltView.tsx`).
 */
export type ListMode = 'table' | 'tree' | 'canvas' | 'matrix' | 'map' | 'outline' | 'quilt' | 'landscape';

/** 2026-11-01 — die Gestalten in Worten (Wpisy, der Baustein „Widok", die Beschreibung des JSON). */
export const LIST_MODE_LABEL: Readonly<Record<ListMode, string>> = texts({
  table: 'cogitaData.listMode.table', tree: 'cogitaData.listMode.tree', canvas: 'cogitaData.listMode.canvas', matrix: 'cogitaData.listMode.matrix',
  map: 'cogitaData.listMode.map', outline: 'cogitaData.listMode.outline', quilt: 'cogitaData.listMode.quilt',
  /* 2026-11-03 — der Krajobraz (`landscape.ts`, `LandscapeView.tsx`): Tal, Ring, Berge — die eigene Landschaft des Wissens. */
  landscape: 'cogitaData.listMode.landscape'
});

/** Zeilen und Spalten einer Macierz. */
interface MatrixDef {
  readonly rows: Grouping;
  readonly cols: Grouping;
}

export interface ViewDoc {
  readonly name: string;
  readonly mode: ListMode;
  readonly steps: readonly Step[];
  readonly query: string;
  readonly group: Grouping | null;
  readonly columns: readonly string[];
  readonly sort: { readonly key: string; readonly dir: 1 | -1 } | null;
  readonly positions: Readonly<Record<string, { x: number; y: number }>>;
  readonly matrix: MatrixDef | null;
  /** 2026-10-23 (Schritt 5) — was dieser Widok nach Tematy tat und nicht mehr tut: Hinweise für den Autor und die Seite. */
  readonly retired: readonly string[];
  /** 2026-10-25 (Wywód) — wie die Struktura zeigt (nur dort gebraucht; gespeichert mit dem Widok). */
  readonly outline: OutlineDisplay | null;
  /** 2026-11-03 — der Krajobraz: wie viele Felder einzeln (der Rest sammelt sich zu Bereichen). */
  readonly landscape: LandscapeDisplay | null;
  /** 2026-11-24 — die Teilwelt einer Klasse: der Bereich der Klasse (`classes/subWorld.ts`); solche Widoki sind nie „der" Widok der Welt. */
  readonly forClass?: string;
}

/** Ist dieser Widok die Teilwelt einer Klasse? (Dann wählt ihn keine Suche nach „der Weltkarte" der Baza.) */
export const isClassView = (data: unknown): boolean => isObject(data) && ((typeof data.forClass === "string" && data.forClass !== "") || (typeof data.worldPreset === "string" && data.worldPreset !== ""));

/**
 * 2026-11-03 — DIE GESTALT DES KRAJOBRAZ: höchstens so viele einzelne Felder (6–400, Vorgabe 60) — und wie sie sich auf
 * die Bänder teilen (`bands`, Anteile 0–1: `ring` höchstens, `due` und `known` mindestens, die Berge den Rest; fehlt
 * ein Anteil: 0,5 / 0,2 / 0,1).
 */
interface LandscapeDisplay {
  readonly budget: number;
  readonly bands?: Partial<Record<'ring' | 'due' | 'known', number>>;
  /**
   * 2026-11-03 — DER VERSCHACHTELTE KRAJOBRAZ (`landscapeNest.ts`): der Schlüssel des Verweisfeldes, mit dem ein Eintrag
   * seinen Knoten nennt (`"nest": "pole"`). Knoten hängen über ihr Strukturfeld „up" an ihrem Elternknoten, beliebig tief;
   * jede Ebene ist eine eigene Karte. `nestSort`: das Zahlenfeld der Reihenfolge der Knoten (Vorgabe "nr").
   */
  readonly nest?: string;
  readonly nestSort?: string;
  /**
   * 2026-11-09 (Weltkarte, Entscheidung 2) — DIE GESTALT: `hex` (Vorgabe, das Sechseck) oder `world` (die Weltkarte: Säulen
   * und Linien, `cogita/worldmap/`).
   */
  readonly style?: 'hex' | 'world';
  /**
   * 2026-11-04 (Prompt 11) — WAS DER BESITZER AN DEN GEBIETEN GEÄNDERT HAT (sie kommen aus den Verbindungen, `regions.ts`):
   * Namen (mit den Themen, die das Gebiet damals hatte — so findet der Name sein Gebiet wieder, wenn es neu gerechnet
   * wird) und Themen, die er in ein anderes Gebiet gelegt hat.
   */
  readonly regions?: LandscapeRegionEdits;
  /**
   * 2026-11-24 (Klassen) — EINE TEILWELT (nur `style: "world"`): die Karte zeigt nur diese Türme — die der Tags (mit allen
   * Untertags), die genannten, und (`withBase`, Vorgabe ja) alles, was sie voraussetzen. Wege, Ziele, Wiederholungen und Zahlen
   * bleiben darin (`classes/subWorld.ts`). Ohne `only`: die ganze Welt.
   */
  readonly only?: LandscapeOnly;
}

export interface LandscapeOnly {
  /** Was hinein soll (leer beides: die ganze Welt, dann zählen nur die Ausnahmen). */
  readonly tags: readonly string[];
  readonly places: readonly string[];
  readonly withBase: boolean;
  /**
   * 2026-11-24 (Eigentümer: „auf der Karte wählen, was die Klasse sieht") — AUSNAHMEN, auf der Karte angeklickt: Türme, ganze
   * Erzählungen (Abläufe), einzelne Abschnitte (ein Abschnitt heisst nach seinem Ablauf und dem ersten Schritt — bleibende
   * Kennungen, auch nach einem neuen Import). Ausgeblendet gewinnt über eingeschlossen.
   */
  readonly hidePlaces?: readonly string[];
  readonly hideFlows?: readonly string[];
  readonly hideSections?: readonly HiddenSection[];
  /**
   * 2026-11-25 (Eigentümer: „was ich nicht gewählt habe, gibt es für die Schüler nicht") — NUR DAS GEWÄHLTE: Türme, Abschnitte
   * (Ablauf + erster Schritt), die die Klasse sieht; alles andere — auch, was später dazukommt — gibt es für sie
   * nicht. Mit `optIn` zählen nur diese Listen (tags, places, hide… nicht).
   */
  readonly optIn?: true;
  readonly showPlaces?: readonly string[];
  readonly showSections?: readonly HiddenSection[];
}

/** Ein ausgeblendeter Abschnitt: von diesem Schritt an fällt der Weg weg (ein Zweig einer Gabelung, der Rest eines Weges). */
export interface HiddenSection {
  readonly flow: string;
  readonly step: string;
}

/** `only` lesen — `null`: keine Teilwelt (nichts gewählt). */
export function readLandscapeOnly(raw: unknown): LandscapeOnly | null {
  if (!isObject(raw)) return null;
  const ids = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim()))] : []);
  const tags = ids(raw.tags);
  const places = ids(raw.places);
  const hidePlaces = ids(raw.hidePlaces);
  const hideFlows = ids(raw.hideFlows);
  const sectionsOf = (v: unknown): HiddenSection[] => {
    const seen = new Set<string>();
    return (Array.isArray(v) ? v : []).flatMap((x): HiddenSection[] => {
      if (!isObject(x) || typeof x.flow !== "string" || typeof x.step !== "string" || x.flow.trim() === "" || x.step.trim() === "") return [];
      const key = `${x.flow.trim()}#${x.step.trim()}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ flow: x.flow.trim(), step: x.step.trim() }];
    });
  };
  const hideSections = sectionsOf(raw.hideSections);
  if (raw.optIn === true) {
    return { tags: [], places: [], withBase: false, optIn: true, showPlaces: ids(raw.showPlaces), showSections: sectionsOf(raw.showSections) };
  }
  if (tags.length === 0 && places.length === 0 && hidePlaces.length === 0 && hideFlows.length === 0 && hideSections.length === 0) return null;
  return {
    tags, places, withBase: raw.withBase !== false,
    ...(hidePlaces.length === 0 ? {} : { hidePlaces }), ...(hideFlows.length === 0 ? {} : { hideFlows }),
    ...(hideSections.length === 0 ? {} : { hideSections })
  };
}

export interface LandscapeRegionEdits {
  readonly names?: Readonly<Record<string, { readonly name: string; readonly topics: readonly string[] }>>;
  readonly moves?: Readonly<Record<string, string>>;
}

function readRegionEdits(raw: unknown): LandscapeRegionEdits | null {
  if (!isObject(raw)) return null;
  const names: Record<string, { name: string; topics: string[] }> = {};
  if (isObject(raw.names)) {
    for (const [key, v] of Object.entries(raw.names)) {
      if (!isObject(v) || typeof v.name !== 'string' || v.name.trim() === '') continue;
      names[key] = { name: v.name.trim(), topics: Array.isArray(v.topics) ? v.topics.filter((x): x is string => typeof x === 'string') : [] };
    }
  }
  const moves: Record<string, string> = {};
  if (isObject(raw.moves)) for (const [id, key] of Object.entries(raw.moves)) if (typeof key === 'string' && key !== '') moves[id] = key;
  if (Object.keys(names).length === 0 && Object.keys(moves).length === 0) return null;
  return { ...(Object.keys(names).length > 0 ? { names } : {}), ...(Object.keys(moves).length > 0 ? { moves } : {}) };
}

const LANDSCAPE_BUDGET = 60;

export function readLandscape(raw: unknown): LandscapeDisplay | null {
  if (!isObject(raw)) return null;
  const n = typeof raw.budget === 'number' ? raw.budget : typeof raw.budget === 'string' ? Number(raw.budget) : Number.NaN;
  const bands: Partial<Record<'ring' | 'due' | 'known', number>> = {};
  if (isObject(raw.bands)) {
    for (const key of ['ring', 'due', 'known'] as const) {
      const x = raw.bands[key];
      const v = typeof x === 'number' ? x : typeof x === 'string' ? Number(x) : Number.NaN;
      if (Number.isFinite(v)) bands[key] = Math.max(0, Math.min(1, v));
    }
  }
  const nest = typeof raw.nest === 'string' ? raw.nest.trim() : '';
  const nestSort = typeof raw.nestSort === 'string' ? raw.nestSort.trim() : '';
  const regions = readRegionEdits(raw.regions);
  const style = raw.style === 'world' ? 'world' : undefined;
  const only = style === 'world' ? readLandscapeOnly(raw.only) : null;
  return {
    budget: Number.isFinite(n) ? Math.max(6, Math.min(400, Math.round(n))) : LANDSCAPE_BUDGET,
    ...(Object.keys(bands).length > 0 ? { bands } : {}),
    ...(nest === '' ? {} : { nest }),
    ...(nestSort === '' ? {} : { nestSort }),
    ...(regions === null ? {} : { regions }),
    ...(style === undefined ? {} : { style }),
    ...(only === null ? {} : { only })
  };
}

/**
 * 2026-10-25 (Wywód) — DIE GESTALT DER STRUKTURA: welches Feld über jedem Knoten steht („Rola":
 * Zarzut, Odpowiedź …), ob der Baum oder die Reihenfolge des Textes gezeigt wird, und welches Feld
 * Geschwister an derselben Stelle ordnet (die fünf Wege in „co.": Nr 1–5). Alles vom Besitzer gewählt.
 */
export interface OutlineDisplay {
  readonly chip: string;
  /** Leer: der Leser wählt (sonst ein Artikel nach Tomasz im Text, alles andere als Baum). */
  readonly order?: 'tree' | 'text';
  /** 2026-10-25 — Geschwister zuerst nach diesem Feld (z. B. „czas": die Zeit der Erzählung), sonst nach der Stelle im Werk. */
  readonly by?: string;
  readonly tie: string;
}

function readOutlineDisplay(raw: unknown): OutlineDisplay | null {
  if (!isObject(raw)) return null;
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  return { chip: s(raw.chip), ...(raw.order === 'text' || raw.order === 'tree' ? { order: raw.order } : {}), ...(s(raw.by) === '' ? {} : { by: s(raw.by) }), tie: s(raw.tie) };
}

/** Ein Widok aus seinem Dokument — auch aus der alten Gestalt (Art und Filter). */
export function readView(raw: unknown): ViewDoc {
  const d = isObject(raw) ? raw : {};
  const sort = isObject(d.sort) && typeof d.sort.key === 'string' ? { key: d.sort.key, dir: d.sort.dir === -1 ? -1 as const : 1 as const } : null;
  const positions: Record<string, { x: number; y: number }> = {};
  if (isObject(d.positions)) for (const [k, v] of Object.entries(d.positions)) if (isObject(v) && typeof v.x === 'number' && typeof v.y === 'number') positions[k] = { x: v.x, y: v.y };
  let steps = readSteps(d.steps);
  if (!Array.isArray(d.steps)) {
    /* Bis Schritt 9: eine Art und eine Regel — dasselbe als Schritte. */
    const kind = typeof d.kind === 'string' ? d.kind : '';
    const rule = readRule(d.rule);
    steps = [
      kind === '' ? { type: 'source.all', config: {} } : { type: 'source.kind', config: { kind } },
      ...(rule !== null && rule.items.length > 0 ? [{ type: 'filter.rule' as const, config: { rule } }] : [])
    ];
  }
  if (steps.length === 0 || !isSource(steps[0].type)) steps = [{ type: 'source.all', config: {} }, ...steps];
  const matrixRaw = isObject(d.matrix) ? d.matrix : {};
  const retired = [
    ...(steps.some((st) => st.config[RETIRED_STEP] === 'source.topic') ? [retiredTopic()] : []),
    ...(wasTopicGrouping(d.group) ? [t('cogitaData.view.treeTopics')] : []),
    ...(wasTopicGrouping(matrixRaw.rows) || wasTopicGrouping(matrixRaw.cols) ? [t('cogitaData.view.matrixTopics')] : [])
  ];
  return {
    name: typeof d.name === 'string' ? d.name : t('cogitaData.docKind.view'),
    mode: d.mode === 'tree' || d.mode === 'canvas' || d.mode === 'matrix' || d.mode === 'map' || d.mode === 'outline' || d.mode === 'quilt' || d.mode === 'landscape' ? d.mode : 'table',
    steps,
    query: typeof d.query === 'string' ? d.query : '',
    group: readGrouping(d.group),
    columns: Array.isArray(d.columns) ? d.columns.filter((c): c is string => typeof c === 'string') : [],
    sort,
    positions,
    matrix: readMatrix(d.matrix),
    retired,
    outline: readOutlineDisplay(d.outline),
    landscape: readLandscape(d.landscape),
    ...(typeof d.forClass === 'string' && d.forClass !== '' ? { forClass: d.forClass } : {})
  };
}

function readMatrix(raw: unknown): MatrixDef | null {
  if (!isObject(raw)) return null;
  const rows = readGrouping(raw.rows);
  const cols = readGrouping(raw.cols);
  return rows === null || cols === null ? null : { rows, cols };
}

/** Wie ein Widok gespeichert wird — immer in der neuen Gestalt. */
export function viewJson(view: ViewDoc): Record<string, unknown> {
  return {
    name: view.name, mode: view.mode,
    steps: view.steps.map((s) => ({ type: s.type, config: s.config })),
    query: view.query,
    ...(view.group === null ? {} : { group: view.group }),
    columns: view.columns,
    ...(view.sort === null ? {} : { sort: view.sort }),
    positions: view.positions,
    ...(view.matrix === null ? {} : { matrix: view.matrix }),
    ...(view.outline === null ? {} : { outline: view.outline }),
    ...(view.landscape === null ? {} : { landscape: view.landscape }),
    ...(view.forClass === undefined ? {} : { forClass: view.forClass })
  };
}

/** 2026-10-25 (Wywód) — führt dieser Schritt weiter (eine Ebene der Struktura)? */
const leadsOn = (step: Step): boolean => step.type === 'follow' || step.type === 'structure';

/**
 * 2026-10-25 (Wywód) — EIN WIDOK, GEÖFFNET AN EINEM EINTRAG (`wpisy/widok/<widok>/<eintrag>`, ein
 * „Wejście z Biblioteki"): alles vor dem ersten „Idź po…" — die Quellen und ihre Filter — ist
 * dann dieser eine Eintrag; was der Widok danach tut (die Struktur, die Kommentare), bleibt.
 */
export function viewFrom(view: ViewDoc, entityId: string): ViewDoc {
  const cut = view.steps.findIndex(leadsOn);
  const rest = cut < 0 ? [] : view.steps.slice(cut);
  return { ...view, steps: [{ type: 'source.list', config: { ids: [entityId] } }, ...rest], query: '' };
}

/** Die schnelle Wahl „Rodzaj": `''` alles, eine Art — oder `null`: die Quelle ist eine andere (Zbiór, Lista, Z wpisu). */
export function sourceKind(view: ViewDoc): string | null {
  const first = view.steps[0];
  if (first === undefined || first.type === 'source.all') return '';
  if (first.type === 'source.kind' && (first.config.from === undefined || first.config.from === '')) return typeof first.config.kind === 'string' ? first.config.kind : '';
  return null;
}

export function withSourceKind(view: ViewDoc, kind: string): ViewDoc {
  const source: Step = kind === '' ? { type: 'source.all', config: {} } : { type: 'source.kind', config: { kind } };
  return { ...view, steps: [source, ...view.steps.slice(1)], columns: [] };
}

/** Die Regel des ersten „Filtr" — die Leiste „Filtr" in „Wpisy" bearbeitet sie. */
export function ruleOf(view: ViewDoc): RuleGroup | null {
  const step = view.steps.find((s) => s.type === 'filter.rule');
  return step === undefined ? null : readRule(step.config.rule);
}

export function withRule(view: ViewDoc, rule: RuleGroup): ViewDoc {
  const at = view.steps.findIndex((s) => s.type === 'filter.rule');
  const step: Step = { type: 'filter.rule', config: { rule } };
  return { ...view, steps: at < 0 ? [...view.steps, step] : view.steps.map((s, i) => (i === at ? step : s)) };
}

/** Was ein Widok von der Baza braucht — `CogitaLibrary` erfüllt es. */
export interface ViewLib {
  selectContext(): SelectContext;
  search(query: string): Entity[];
  label(entity: Entity): string;
  /** 2026-10-23 — die Rodzaje mit ihren Einträgen (auch der Quellen): die möglichen Achsen. */
  readonly materialKinds: readonly KindDef[];
  material(kindId: string): readonly Entity[];
  readonly look: Lookup;
  /** 2026-12-29 — an entry in the language of the person who looks (`CogitaLibrary.spoken`). */
  spoken?(entity: Entity): Entity;
  readonly spokenLook?: Lookup;
}
const heard = (lib: Pick<ViewLib, 'spoken'>, e: Entity): Entity => lib.spoken?.(e) ?? e;

/**
 * 2026-10-30 — EIN WIDOK MIT DER KENNTNIS DES BETRACHTERS (`knowing.ts`): seine Auswahl, seine Spalten und seine
 * Reihenfolge sehen dann, wie gut jeder Eintrag sitzt — der Lernende, ohne einen der, der schaut.
 */
export function withKnowing(lib: ViewLib, knowing: Gauge | null): ViewLib {
  if (knowing === null) return lib;
  return {
    selectContext: () => ({ ...lib.selectContext(), knowing }),
    search: (q) => lib.search(q), label: (e) => lib.label(e),
    get materialKinds() { return lib.materialKinds; },
    material: (k) => lib.material(k),
    get look() { return lib.look; },
    spoken: (e) => heard(lib, e),
    get spokenLook() { return lib.spokenLook ?? lib.look; }
  };
}

/** 2026-10-30 — Spalten und Reihenfolgen aus der Kenntnis: wie gut, wann wieder dran, auf welcher Ebene des Lernens. */
export const KNOWING_COLUMNS: readonly { readonly key: string; readonly label: string }[] = [
  { key: '#knowness', get label() { return t('cogitaData.view.colKnowness'); } },
  { key: '#due', get label() { return t('cogitaData.view.colDue'); } },
  { key: '#level', get label() { return t('cogitaData.view.colLevel'); } }
];

/** Braucht dieser Widok die Kenntnis (ein Filtr znajomości, eine Spalte oder Reihenfolge daraus)? */
export const needsKnowing = (view: ViewDoc): boolean =>
  view.steps.some((s) => s.type === 'filter.when') || view.columns.some((c) => c.startsWith('#') && !c.startsWith(AXIS_COLUMN))
  || (view.sort !== null && view.sort.key.startsWith('#') && !view.sort.key.startsWith(AXIS_COLUMN));

/** Der Wert einer Spalte der Kenntnis — als Zahl (zum Sortieren) und in Worten. */
function knowingValue(lib: ViewLib, e: Entity, key: string): { n: number; text: string } | null {
  const ctx = lib.selectContext();
  if (key === '#level') {
    const at = ctx.prerequisites?.().level.get(e.id);
    return at === undefined ? { n: Number.MAX_SAFE_INTEGER, text: '' } : { n: at, text: levelLabel(at) };
  }
  const g = ctx.knowing;
  if (key === '#knowness') {
    if (g === undefined) return { n: 0, text: '' };
    const k = itemKnowness(g, e.id);
    const asked = (g.testing.get(e.id) ?? []).some((t) => g.states.has(t.key));
    return { n: k, text: !asked && k === 0 ? (g.testing.has(e.id) ? t('cogitaData.view.notYet') : '') : `${Math.round(shareOf(k) * 100)} %${k >= KNOWN ? ` · ${t('cogitaData.view.known')}` : ''}` };
  }
  if (key === '#due') {
    const due = g === undefined ? null : itemDue(g, e.id);
    return due === null ? { n: Number.MAX_SAFE_INTEGER, text: '' } : { n: due, text: fmtDate(new Date(due), { dateStyle: 'short', timeStyle: 'short' }) };
  }
  return null;
}

/** Ein Wert zum Sortieren: das Etikett, eine Zahl, ein Text. */
function sortValue(lib: ViewLib, stored: Entity, key: string): string | number {
  if (key === '_label') return lib.label(stored);
  const e = heard(lib, stored);
  const known = key.startsWith(AXIS_COLUMN) ? null : key.startsWith('#') ? knowingValue(lib, e, key) : null;
  if (known !== null) return known.n;
  const f = fieldsOf(e, lib.look).find((x) => x.key === key);
  if (f === undefined) return '';
  const v = valuesOf(e, f)[0]?.value;
  return typeof v === 'number' ? v : typeof v === 'string' && f.type !== 'ref' ? v : fieldText(e, f, lib.look);
}

/** DIE EINTRÄGE EINES WIDOKU: die Schritte, dann die Suche, dann die Reihenfolge (sonst nach dem Etikett). */
const PL_NUMERIC = new Intl.Collator('pl', { numeric: true });
const PL_PLAIN = new Intl.Collator('pl');

export function viewList(lib: ViewLib, view: ViewDoc): Entity[] {
  const ctx = lib.selectContext();
  const { ids } = runSteps(ctx, view.steps);
  let out = ids.map((id) => ctx.entity(id)).filter((e): e is Entity => e !== undefined);
  if (view.query.trim() !== '') {
    const found = new Set(lib.search(view.query).map((e) => e.id));
    const words = view.query.trim().toLowerCase();
    out = out.filter((e) => found.has(e.id) || lib.label(e).toLowerCase().includes(words));
  }
  /* 2026-10-25 — jeder Wert einmal gerechnet und ein Vergleicher für alle (localeCompare mit Optionen baut bei jedem Vergleich einen neuen). */
  const sort = view.sort;
  if (sort !== null) {
    const keyed = out.map((e) => ({ e, v: sortValue(lib, e, sort.key) }));
    keyed.sort((a, b) => (typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : PL_NUMERIC.compare(String(a.v), String(b.v))) * sort.dir);
    out = keyed.map((k) => k.e);
  } else {
    const keyed = out.map((e) => ({ e, l: lib.label(e) }));
    keyed.sort((a, b) => PL_PLAIN.compare(a.l, b.l));
    out = keyed.map((k) => k.e);
  }
  return out;
}

/** Die Gruppen eines Widoku (Drzewo) — nach dem, was der Widok sagt; ohne Gruppen: nach Rodzaj. */
export function viewGroups(lib: ViewLib, view: ViewDoc, list: readonly Entity[]): Group[] {
  return groupsOf(lib.selectContext(), list.map((e) => e.id), view.group ?? { by: 'kind' });
}

interface ViewColumn {
  readonly key: string;
  readonly label: string;
}

export const AXIS_COLUMN = '#axis:';

/**
 * Was in einer Zelle steht: ein Feld in Worten — oder die Werte einer Achse (eines Rodzaj), auf die der Eintrag zeigt.
 * 2026-11-01 — `tex`: Wzory bleiben `$…$` (gezeigt mit `TexText`); ohne — eine Zeile ohne LaTeX (Suche, Reihenfolge).
 */
export function cellText(lib: ViewLib, stored: Entity, key: string, tex = false): string {
  const e = heard(lib, stored);
  if (key === '_label') return tex ? labelOf(e, lib.spokenLook ?? lib.look, 0, false, true) : lib.label(stored);
  if (key.startsWith('#') && !key.startsWith(AXIS_COLUMN)) return knowingValue(lib, e, key)?.text ?? '';
  if (key.startsWith(AXIS_COLUMN)) {
    const ctx = lib.selectContext();
    const kind = key.slice(AXIS_COLUMN.length);
    const values = new Set(lib.material(kind).map((v) => v.id));
    return axisMembersOf(ctx, { kind, via: [] }, values)(e).map((id) => { const v = ctx.entity(id); return v === undefined ? '' : labelOf(heard(lib, v), lib.look, 0, false, tex); }).filter(Boolean).join(', ');
  }
  const f = fieldsOf(e, lib.look).find((x) => x.key === key);
  return f === undefined ? '' : fieldText(e, f, lib.spokenLook ?? lib.look, 0, false, tex);
}

/** 2026-11-01 — der Name einer Gruppe mit seinen Wzory: eine Gruppe nach einem Eintrag (Achse, Verweis) heisst wie er. */
export function groupTitle(lib: Pick<ViewLib, 'selectContext' | 'look' | 'spoken' | 'spokenLook'>, group: Pick<Group, 'key' | 'label'>): string {
  const e = group.key === '' ? undefined : lib.selectContext().entity(group.key);
  return e === undefined ? group.label : labelOf(heard(lib, e), lib.spokenLook ?? lib.look, 0, false, true);
}

/** Die Spalten: die gewählten (Felder und Achsen) — sonst die ersten vier Felder (ohne Fliesstext) der Einträge. */
export function viewColumns(lib: ViewLib, view: ViewDoc, list: readonly Entity[]): ViewColumn[] {
  const fields = new Map<string, FieldDef>();
  for (const e of list.slice(0, 200)) for (const f of fieldsOf(e, lib.look)) if (!fields.has(f.key)) fields.set(f.key, f);
  if (view.columns.length > 0) {
    return view.columns.flatMap((key): ViewColumn[] => {
      const knowing = KNOWING_COLUMNS.find((c) => c.key === key);
      if (knowing !== undefined) return [{ key, label: knowing.label }];
      if (key.startsWith(AXIS_COLUMN)) {
        const kind = lib.materialKinds.find((k) => k.id === key.slice(AXIS_COLUMN.length));
        return kind === undefined ? [] : [{ key, label: kind.name }];
      }
      const f = fields.get(key);
      return f === undefined ? [] : [{ key, label: f.label }];
    });
  }
  return [...fields.values()].filter((f) => f.type !== 'markup' && f.type !== 'text' && f.type !== 'blocks' && f.type !== 'media').slice(0, 4).map((f) => ({ key: f.key, label: f.label }));
}

/* -- Macierz ------------------------------------------------------------------------------------- */

export interface Matrix {
  readonly rows: readonly Group[];
  readonly cols: readonly Group[];
  /** Was in einem Feld steht — Zeile und Spalte nach ihrem Schlüssel. */
  readonly cell: (row: string, col: string) => readonly string[];
}

/** Ein Feld in der Adresse: `<zeile>~<spalte>`. */
export const cellKey = (row: string, col: string): string => `${row}~${col}`;

/**
 * DIE MACIERZ: Zeilen und Spalten nach ihren Gruppierungen — eine Achse mit
 * ALLEN ihren Werten (auch leeren: 20 × 12 bleibt 20 × 12), ein Feld mit den
 * Werten, die vorkommen; was in keine passt, zuletzt.
 */
export function viewMatrix(lib: ViewLib, view: ViewDoc, list: readonly Entity[]): Matrix | null {
  if (view.matrix === null) return null;
  const ctx = lib.selectContext();
  const ids = list.map((e) => e.id);
  const rows = groupsOf(ctx, ids, view.matrix.rows, { all: true });
  const cols = groupsOf(ctx, ids, view.matrix.cols, { all: true });
  const colSets = new Map(cols.map((c) => [c.key, new Set(c.ids)]));
  const cells = new Map<string, string[]>();
  for (const r of rows) for (const c of cols) cells.set(cellKey(r.key, c.key), r.ids.filter((id) => colSets.get(c.key)!.has(id)));
  return { rows, cols, cell: (row, col) => cells.get(cellKey(row, col)) ?? [] };
}

/* -- Ein Widok wird eine Powtórka, eine Powtórka ein Widok ------------------------------------------- */

/**
 * DIESELBEN SCHRITTE ALS KNOTEN: die Quellen am Anfang (mehrere über
 * „Razem"), dann „Idź po odwołaniu" und „Filtr wpisów", zuletzt ein „Sposób
 * pytania" (nach dem, was ich umiem). „Ucz się tego widoku".
 */
export function viewToRevision(view: ViewDoc): Record<string, unknown> {
  const nodes: { id: string; type: string; x: number; y: number; config: Readonly<Record<string, unknown>> }[] = [];
  const edges: { id: string; from: string; out: string; to: string; in: string }[] = [];
  const link = (from: string, to: string) => edges.push({ id: `e${edges.length + 1}`, from, out: 'cards', to, in: 'cards' });
  const sources = [];
  let at = 0;
  while (at < view.steps.length && isSource(view.steps[at].type)) { sources.push(view.steps[at]); at += 1; }
  sources.forEach((step, i) => nodes.push({ id: `s${i + 1}`, type: step.type, x: 40, y: 40 + i * 120, config: step.config }));
  let last = 's1';
  if (sources.length > 1) {
    nodes.push({ id: 'u', type: 'union', x: 300, y: 40, config: {} });
    sources.forEach((_, i) => link(`s${i + 1}`, 'u'));
    last = 'u';
  }
  for (const [i, step] of view.steps.slice(at).entries()) {
    const id = `k${i + 1}`;
    nodes.push({ id, type: isSource(step.type) ? 'filter.rule' : step.type, x: 560 + i * 260, y: 40, config: isSource(step.type) ? {} : step.config });
    link(last, id);
    last = id;
  }
  nodes.push({ id: 'plan', type: 'strategy', x: 560 + (view.steps.length - at) * 260, y: 40, config: { mode: 'temporal', stackSize: 20 } });
  link(last, 'plan');
  return { name: t('cogitaData.view.revisionOf', { name: view.name }), graph: { nodes, edges } };
}

/**
 * Und zurück: welche Einträge eine Powtórka wählt, als Schritte (für die
 * Umstellung von „Mapa wiedzy" auf den Widok). Die Quellen werden zusammen
 * genommen, „Idź po odwołaniu" und „Filtr wpisów" in der Reihenfolge ihrer
 * Kanten; was nur Karten betrifft (Vorlage, Richtung, Stand, Sperre), fällt weg.
 */
export function stepsOfRevision(raw: unknown): Step[] {
  const graph: Graph = readGraph(raw);
  const sources = graph.nodes.filter((n) => isSource(n.type)).map((n): Step => ({ type: n.type as Step['type'], config: n.config }));
  const chain: Step[] = [];
  const seen = new Set<string>();
  const next = (from: readonly string[]): string[] => graph.edges.filter((e) => from.includes(e.from)).map((e) => e.to);
  let frontier = graph.nodes.filter((n) => isSource(n.type)).map((n) => n.id);
  for (let depth = 0; depth < 20 && frontier.length > 0; depth += 1) {
    const nodes = next(frontier).filter((id) => !seen.has(id));
    for (const id of nodes) {
      seen.add(id);
      const node = graph.nodes.find((n) => n.id === id);
      if (node !== undefined && (node.type === 'follow' || node.type === 'structure' || node.type === 'filter.rule' || node.type === 'filter.when' || node.type === 'learning')) chain.push({ type: node.type, config: node.config });
    }
    frontier = nodes;
  }
  return [...(sources.length === 0 ? [{ type: 'source.all' as const, config: {} }] : sources), ...chain];
}

/** 2026-10-23 (Schritt 5) — die Rodzaje, die eine Achse sein können: die mit Einträgen (eigene und der Quellen), ohne Pytanie. */
export function axesOf(lib: ViewLib): KindDef[] {
  return lib.materialKinds.filter((k) => k.id !== 'question' && lib.material(k.id).length > 0);
}

/* -- 2026-10-24: Struktura — ein Eintrag mit dem, worauf er zeigt, als ein Ganzes ----------------------- */

export interface OutlineGroup {
  /** Wie der Weg heisst: das Feld („Argumenty za") oder, rückwärts, „← Komentarz"; leer bei den Schritten einer Struktur. */
  readonly label: string;
  readonly nodes: readonly OutlineNode[];
  /** 2026-10-25 (Wywód) — die Schritte einer Struktur (`Idź po strukturze`): ohne Überschrift, nach der Stelle im Werk. */
  readonly structure?: true;
}

export interface OutlineNode {
  readonly id: string;
  readonly groups: readonly OutlineGroup[];
  /** Schon weiter oben auf diesem Weg — nicht noch einmal aufgeklappt. */
  readonly again?: true;
  /** 2026-10-25 — so viele lagen noch darunter, als eine Grenze (Tiefe, Zahl) erreicht war. */
  readonly cut?: number;
}

/** 2026-10-25 — wie tief und wie viel die Struktura höchstens zeichnet: je Wurzel, und für alle zusammen. */
const OUTLINE_DEPTH = 24;
const OUTLINE_NODES = 2000;
const OUTLINE_ALL = 10000;

/**
 * DIE STRUKTUR EINES WIDOKS: die Einträge seiner Quellen (alles vor dem ersten „Idź po…") als
 * Wurzeln; jeder weitere Schritt „Idź po odwołaniu" ist eine Ebene darunter, nach Feldern gruppiert.
 * So zeigt ein Widok über „Komentarz biblijny → Komentarz → wszystkie odwołania" den Fragment, den
 * Komentarz und darunter seine Argumenty za und Zarzuty. Was gewählt wird, sagen die Schritte;
 * dass es so erscheint, sagt nur der Modus.
 *
 * 2026-10-25 (Wywód) — „Idź po strukturze" folgt den Strukturfeldern der Rodzaje, bis zum Ende
 * (oder eine Ebene): Geschwister nach der Stelle im Werk, dann nach dem Feld für Gleichstand
 * (`outline.tie`), dann nach der Liste eines `down`-Feldes, dann nach dem Namen. Was nach einem
 * solchen Schritt steht (etwa „Idź po odwołaniu" rückwärts über „O czym": die Kommentare), gilt an
 * JEDEM Knoten der Struktur. Wurzeln mit einer Stelle im Werk stehen in der Reihenfolge des Werks.
 */
export function viewOutline(lib: ViewLib, view: ViewDoc, limit = 50): { roots: OutlineNode[]; more: boolean; count: number; capped: boolean } {
  const ctx = lib.selectContext();
  const cut = view.steps.findIndex(leadsOn);
  const listed = viewList(lib, cut < 0 ? view : { ...view, steps: view.steps.slice(0, cut) });
  const order = { tie: view.outline?.tie ?? '', ...(view.outline?.by === undefined ? {} : { by: view.outline.by }), label: (e: Entity) => lib.label(e) };
  const src = { entity: ctx.entity, look: ctx.look, pointing: ctx.pointing };
  /* Wurzeln mit einer Stelle im Werk in dessen Reihenfolge (ohne eigene Sortierung des Widoku). */
  const roots = view.sort === null && listed.some((e) => placeOf(e, src) !== null)
    ? orderByPlace(listed.map((e) => ({ id: e.id })), src, order).map((id) => ctx.entity(id)).filter((e): e is Entity => e !== undefined)
    : listed;
  const follows = cut < 0 ? [] : view.steps.slice(cut).filter(leadsOn);
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  /* Jede Wurzel hat ihr eigenes Mass (eine grosse nimmt den anderen nichts weg), alle zusammen ein grösseres. */
  let count = 0;
  let total = 0;
  let capped = false;
  const room = () => { if (count >= OUTLINE_NODES || total >= OUTLINE_ALL) { capped = true; return false; } return true; };

  /** Ein Knoten in einer Gruppe — schon auf dem Weg (Kreis), über der Grenze, oder weiter wachsend. */
  const node = (x: string, s: number, path: ReadonlySet<string>): OutlineNode => {
    count += 1;
    if (path.has(x)) return { id: x, groups: [], again: true };
    return grow(x, s, new Set([...path, x]));
  };

  /**
   * Die Gruppen eines Schritts „Idź po odwołaniu" an einem Eintrag; die Kinder wachsen mit dem nächsten Schritt.
   * 2026-10-25 — mit dem, was die Grenze abschnitt (`cut`): ein Knoten ohne Struktur trägt es als `cut` und sagt es
   * (vorher stand bei einer verhungerten Wurzel nur „← O czym" ohne etwas darunter); eine Gruppe, für die nichts
   * mehr Platz hatte, entfällt.
   */
  const followGroups = (id: string, s: number, path: ReadonlySet<string>): { groups: OutlineGroup[]; cut: number } => {
    const step = follows[s];
    const entity = ctx.entity(id);
    if (step === undefined || step.type !== 'follow' || entity === undefined) return { groups: [], cut: 0 };
    const field = str(step.config.field);
    const groups: OutlineGroup[] = [];
    let cut = 0;
    const add = (label: string, ids: readonly string[]) => {
      const unique = [...new Set(ids)].filter((x) => x !== id && ctx.entity(x) !== undefined);
      if (unique.length === 0) return;
      const nodes: OutlineNode[] = [];
      for (const x of unique) { if (!room()) break; nodes.push(node(x, s + 1, path)); }
      cut += unique.length - nodes.length;
      if (nodes.length > 0) groups.push({ label, nodes });
    };
    if (step.config.back === true) {
      const pointers = [...ctx.pointing(id)].map((x) => ctx.entity(x)).filter((e): e is Entity => e !== undefined);
      const byField = new Map<string, string[]>();
      for (const pointer of pointers) {
        for (const f of fieldsOf(pointer, ctx.look)) {
          if (f.type !== 'ref' || (field !== '' && f.key !== field)) continue;
          if (!valuesOf(pointer, f).some((v) => v.value === id)) continue;
          const label = `← ${f.label}`;
          byField.set(label, [...(byField.get(label) ?? []), pointer.id]);
        }
      }
      for (const [label, ids] of byField) add(label, ids);
    } else {
      for (const f of fieldsOf(entity, ctx.look)) {
        if (f.type !== 'ref' || (field !== '' && f.key !== field)) continue;
        add(f.label, valuesOf(entity, f).map((v) => v.value).filter((v): v is string => typeof v === 'string'));
      }
    }
    return { groups, cut };
  };

  function grow(id: string, s: number, path: ReadonlySet<string>): OutlineNode {
    const step = follows[s];
    if (step === undefined || ctx.entity(id) === undefined) return { id, groups: [] };
    if (path.size > OUTLINE_DEPTH) { capped = true; return { id, groups: [], cut: 1 }; }
    if (step.type !== 'structure') {
      const own = followGroups(id, s, path);
      /* 2026-10-25 — unter einer Struktur (auch „Tylko jeden poziom") ist das Abgeschnittene ein Kommentar eines Schritts, kein Schritt darunter: kein `cut` — die Grenze sagt `capped`. */
      const underStructure = follows.slice(0, s).some((x) => x.type === 'structure');
      return own.cut > 0 && !underStructure ? { id, groups: own.groups, cut: own.cut } : { id, groups: own.groups };
    }
    const up = step.config.dir === 'up';
    const deep = !(step.config.one === true || step.config.deep === false);
    const kids = up ? parentsOf(id, src).map((x) => ({ id: x })) : childrenOf(id, src);
    const sorted = orderByPlace(kids, src, order);
    const groups: OutlineGroup[] = [];
    if (sorted.length > 0) {
      const nodes: OutlineNode[] = [];
      for (const x of sorted) { if (!room()) break; nodes.push(node(x, deep ? s : s + 1, path)); }
      groups.push({ label: '', nodes, structure: true });
      if (nodes.length < sorted.length) return { id, groups, cut: sorted.length - nodes.length };
    }
    /*
      Was nach einer Struktur „bis zum Ende" steht, gilt an jedem ihrer Knoten (die Kommentare eines Schritts).
      2026-10-25 — ihr Abgeschnittenes zählt hier nicht als `cut` (das sind an einem Schritt die Schritte darunter);
      dass die Grenze erreicht war, sagt `capped`.
    */
    if (deep) groups.push(...followGroups(id, s + 1, path).groups);
    return { id, groups };
  }

  const shown = roots.slice(0, limit).map((e) => { total += count; count = 1; return grow(e.id, 0, new Set([e.id])); });
  return { roots: shown, more: roots.length > limit, count: total + count, capped };
}
