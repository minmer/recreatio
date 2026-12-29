/**
 * COGITA ALS JSON — hinaus und herein, mit Beschreibung und einem Auftrag
 * für die eigene KI (COGITA.md §14, [P13, F34, B12]).
 *
 * <code>
 *   recreatio.cogita.course     alles: Schema, Vorlagen, Einträge, Wiederholungen, Abläufe, Zbiory, Wygląd, Zasady, Wartości
 *   recreatio.cogita.schema     Rodzaje, ihre Kartenvorlagen und Formularze dodawania — als unabhängige Kopie für eine andere Bibliothek [B12]
 *   recreatio.cogita.entities   Einträge (auch Aussagen — Rodzaje mit Feld blocks — und Pytania)
 *   recreatio.cogita.flow       ein Ablauf MIT dem, was er zeigt [F34]
 * </code>
 *
 * <b>Verweise mit `@name`</b>: ein Eintrag trägt `ref` („@dawid"), ein Feld
 * verweist mit `"@dawid"` darauf — so lässt sich ein Dokument schreiben (von
 * Hand oder von einer KI), ohne Kennungen zu kennen. Rodzaje werden an ihrer
 * Kennung erkannt, an der eingebauten (`person`, `knowledge` …) oder an ihrem
 * Namen. Der Import ändert Bestehendes an Ort und Stelle und löscht nichts.
 *
 * <b>Die KI bleibt draussen</b>: die App ruft keine KI. Sie gibt einen
 * Auftrag zum Kopieren; was zurückkommt, wird hier geprüft, gezeigt und erst
 * dann gespeichert.
 */

import { newId } from '../core/ids';
import { appLang, t } from '../core/i18n';
import { addFormDoc, COLUMN_SEPARATORS, KEY_ACTIONS, mapFormRefs, readAddForm, VALUE_SEPARATORS } from './addForm';
import { readTemplate } from './cards';
import { migratePrerequisites, readFlow } from './flow';
import { adaptiveProblems, branchSummaries, branchWords, checkContext } from './adaptive';
import { isPredict, modeProblems, readUse } from './modes';
import { isEpisodeUse } from './modeWords';
import { episodeBindings, isEpisodeFlow } from './story/storyCore';
import { readDrawingAt, readTransition } from './slideTransition';
import { flowProblems } from './flowCheck';
import { unitProblems } from './unit/unitModel';
import { levelsChange, levelsChangeWords } from './worldmap/levelsChange';
import { readLevelsSetup } from './worldmap/wmRuns';
import { detourProblems } from './detour';
import { mountainProblems, type MountainContext } from './mountain';
import { graphJson, readGraph, type Graph, type GraphNode } from './graph';
import { migrateRevision, MODES, PICKS } from './revision';
import { readRewards, rewardsData } from './rewards';
import { DOC_KINDS, DOC_LABEL, isBaseKind, kindDoc, QUESTION, type DocKind } from './kinds';
import { QUESTION_SHARED, QUESTION_TYPES, SHOW_MAX } from './questionTypes';
import { anchorData, readAnchor } from './anchors';
import { FIELD_TYPE_LABEL, FIELD_TYPES, fieldOf as entityFieldOf, fieldsOf, labelOf, readKind, valuesOf, type Entity, type FieldDef, type KindDef, type Lookup } from './schema';
import { childrenOf, isStructured, parentsOf, placeOf, rootsAbove, structureFields, structureTree, type StructNode, type StructureSource } from './structure';
import type { BatchItem, CogitaLibrary } from './store';
import { saveTogether, type LibraryStore, type PreparedSave } from '../library/libraryStore';
import { AXIS_COLUMN, readView, viewJson } from './views';
import { landscapeImportWarnings } from './landscapeImport';
import { generatorImportWarnings, noCardReason } from './generatorImport';
import { readingImportWarnings } from './reading/readingImport';
import { slideImportWarnings } from './slideLint';
import { placeImportWarnings, withPlaceNames } from './placeImport';
import { interactiveImportWarnings } from './interactiveCheck';
import { questionDrawingImportWarnings } from './questionDrawingCheck';
import { kitImportWarnings } from '../pages/motion/scene/kitCheck';
import { benchKitProblems, drawingsOf, takeKits } from '../importCheck/benchKitCheck';
import { kitName } from '../pages/motion/scene/kitRefs';
import { drawingLayoutImportWarnings } from './drawingLayoutImport';
import { crossImportProblems, crossImportWarnings } from './worldsImport';
import { homeImportProblems } from './worlds/homeChecks';
import { settingsIn, settingsOut } from './worlds/settingsFile';
import { impliedImportWarnings, impliedSettingsIn } from './impliedImport';
import { hintRefs, mapHintsProblems } from './worldmap/regions/rgHints';
import { mapViewImportWarnings } from './worldmap/regions/rgImport';
import { misplacedNotes } from './lesson/teacherNotes';
import { readModelSettings } from './worldmap/model/settings';
import { variantImportWarnings } from './variantsImport';
import { coversImportWarnings } from './coversImport';
import { readGroup, refList } from './variants';
import { blocksImport, layerProblems, stampsFor, type LayerMedia } from './layers/layerChecks';
import { LAYER_DOC_KINDS, OWNER_DOC_KINDS, mediaIn, mediaOut } from './layers/layersImport';
import { layersDescription } from './layers/layersFormat';
import type { OwnerKind } from './layers/layers';
import { readMap } from '../ui/geo/mapSpec';
import { FACTOR_MAX, FACTOR_MIN, readFactor } from './rules';
import { IMPLIED_DEFAULTS } from './implied';
import { IMPLIED_EXAMPLE } from './impliedExample';
export { IMPLIED_EXAMPLE } from './impliedExample';
import { VARIANTS_EXAMPLE } from './variantsExample';
export { VARIANTS_EXAMPLE } from './variantsExample';
import { feedbackLeftOpen, feedbackResolutions } from './feedbackImport';
import { isCross } from './worlds';
import { quantitiesDescription } from '../core/quantities';
import { mergeBoard } from './boards/boardModel';
import { withoutRefused } from './boards/refused';
import { boardWithout, checkBoards } from './boards/boardCheck';
import { tryDrawings } from './boards/trialDrawing';
import { boardsDescription } from './boards/boardFormat';
import { proposedState } from './boards/proposal';
import { generatorExprDescription } from '../pages/motion/expr';
import { THESIS_LIMIT } from '../library/blocks';
import { isOrbisFormat } from '../orbis/import/formats';
import { isObject, trimmed as str } from '../core/jsonKit';
import { foldLanguages, liftLanguages, type Speaks } from './lexicon/languages';
import { docLang, sureLang } from './lang';

export const COURSE_FORMAT = 'recreatio.cogita.course';
const SCHEMA_FORMAT = 'recreatio.cogita.schema';
const ENTITIES_FORMAT = 'recreatio.cogita.entities';
const FLOW_FORMAT = 'recreatio.cogita.flow';

/** Unter welchem Namen eine Art Dokumente im JSON steht. */
const LIST_OF: Record<DocKind, string> = {
  kind: 'kinds', template: 'templates', revision: 'revisions', flow: 'flows', look: 'looks', rules: 'rules',
  values: 'values', collection: 'collections', view: 'views', settings: 'settings', merge: 'merges', contribution: 'contributions', feedback: 'feedback',
  addform: 'forms',
  /* 2026-10-25 (Wywód) — die Wejścia z Biblioteki: Werk und Stellen → Eintrag und Widok. */
  anchor: 'anchors',
  /* 2026-11-02 — Nagrody: punkty, seria, cel dnia, poziomy, odznaki (`rewards.ts`). */
  reward: 'rewards',
  /* 2026-11-09 — die Lage der Weltkarte: gerechnet, nie exportiert oder eingespielt (spec §9.7). */
  worldmap: 'worldmaps',
  /* 2026-12-10 — das Verzeichnis einer Welt in Teilen: gerechnet, nie exportiert oder eingespielt (`worldIndex.ts`). */
  worldindex: 'worldindexes',
  /* 2026-12-21 — learners' benches shown in a debrief (`benchShare.ts`): never exported or imported. */
  benchshow: 'benchshows',
  /* Abgeschafft am 2026-12-20 (Drogi do pytań, `kinds.ts`): der Import liest aus dieser Liste nur noch Zeilen mit "remove". */
  qpath: 'paths',
  /* 2026-11-22 (Homer) — Unterrichtseinheiten (`unit/unitModel.ts`). */
  unit: 'units',
  /* 2026-11-26 — Grafiken, die mehrere Folien zeigen (`slideGraphics.ts`). */
  graphic: 'graphics',
  /* 2026-12-20 — kits of scenes (`pages/motion/scene/kitRefs.ts`). */
  kit: 'kits',
  /* 2026-12-11 (Schichten, `layers/layers.ts`) — Medien, Odcinki, Arkusze, Zajęcia. */
  media: 'media', episode: 'episodes', worksheet: 'worksheets', classsession: 'classSessions',
  /* 2026-12-27 — boards that arrange cards (`boards/boardModel.ts`); what waits for the author is never a list of its own in a file. */
  board: 'boards', proposal: 'proposals'
};

/** 2026-12-26 — a list under a word no import reads ("entites", "towers"): what stands in it would be lost without a word. A note ("_…") is none. */
const KNOWN_LISTS: ReadonlySet<string> = new Set(['entities', ...Object.values(LIST_OF)]);
const unknownLists = (doc: Readonly<Record<string, unknown>>): { key: string; count: number }[] => Object.entries(doc)
  .flatMap(([key, v]) => (Array.isArray(v) && v.some(isObject) && !KNOWN_LISTS.has(key) && !/^[_$]/.test(key) ? [{ key, count: v.length }] : []));

/** Wie ein Dokument in Meldungen heisst: seine Art und sein Name. */
const docTitle = (kind: DocKind, data: Readonly<Record<string, unknown>>): string => t('cogitaData.import.docTitle', { doc: DOC_LABEL[kind], name: (kind === 'kit' ? kitName(data) : str(data.name)) || '—' });
/** Höchstens fünf Namen in Anführungszeichen, dazu, wie viele noch fehlen. */
const listedNames = (names: readonly string[]): string => {
  const list = names.slice(0, 5).map((l) => t('cogitaData.import.quoted', { name: l.slice(0, 60) })).join(', ');
  return names.length > 5 ? t('cogitaData.import.listedMore', { list, count: names.length - 5 }) : list;
};

/* -- Hinaus ---------------------------------------------------------------------------- */

/**
 * 2026-10-25 — DER NAME EINES EIGENEN EINTRAGS IM JSON: sein bleibender Name aus einem Import
 * (`_ref`, etwa `kowalski2020/pytanie`), sonst seine Kennung. So lässt sich ein Export wieder
 * einlesen — auch in einer anderen Baza — und ändert dort beim zweiten Mal dieselben Einträge.
 */
export const nameIn = (lib: CogitaLibrary) => (id: string): string => {
  const r = lib.isOwn(id) ? lib.entry(id)?.data._ref : undefined;
  return typeof r === 'string' && r !== '' ? r : id;
};

/** Ein Eintrag als JSON: sein Name als `ref`, Verweise als `@name`. */
function entityJson(lib: CogitaLibrary, entity: Entity): Record<string, unknown> {
  const name = nameIn(lib);
  const data = refsOut(lib, entity, name);
  /* 2026-12-11 (Schichten, D47) — der Besitzer einer gebundenen Frage (die Kennung eines Odcinek, Arkusz, einer Zajęcia) als @name. */
  if (entity.kinds.includes('question') && typeof data.owner === 'string' && data.owner !== '' && !data.owner.startsWith('@') && lib.isOwn(data.owner)) data.owner = `@${name(data.owner)}`;
  return {
    ref: `@${name(entity.id)}`,
    kinds: entity.kinds.map((k) => (isBaseKind(k) ? k : lib.kind(k)?.name ?? k)),
    data: foldLanguages(data, (key) => entityFieldOf(entity, lib.look, key))
  };
}

function refsOut(lib: CogitaLibrary, entity: Entity, name: (id: string) => string = (id) => id): Record<string, unknown> {
  const fields = new Map(lib.kinds.flatMap((k) => k.fields).map((f) => [f.key, f]));
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(entity.data)) {
    const field = fields.get(key);
    if (field?.type !== 'ref') { out[key] = value; continue; }
    /* 2026-11-05 (Prompt 24) — ein Verweis in eine andere Baza ("@@historia:@…") geht hinaus, wie er steht. */
    const swap = (one: unknown): unknown => (typeof one === 'string' && one !== '' ? (isCross(one) ? one : `@${name(one)}`) : isObject(one) && typeof one.value === 'string' && !isCross(one.value) ? { ...one, value: `@${name(one.value)}` } : one);
    out[key] = Array.isArray(value) ? value.map(swap) : swap(value);
  }
  return out;
}

/**
 * 2026-10-25 — KENNUNGEN EIGENER EINTRÄGE, RODZAJE UND DOKUMENTE gehen als `@name` hinaus (der
 * bleibende Name oder die Kennung) — in Widokach, Vorlagen, Powtórki, Przebiegi, Zbiory, Formularzen:
 * beim Import in eine andere Baza werden sie deren Kennungen. Eingebaute Rodzaje, Werke der
 * Bibliothek und alles andere bleiben, wie sie sind. (2026-10-19: so schon der Rodzaj in „Wpisy rodzaju".)
 */
const idsOut = (lib: CogitaLibrary, name: (id: string) => string) => {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return v !== '' && !v.startsWith('@') && !isBaseKind(v) && lib.isOwn(v) ? `@${name(v)}` : v;
    if (Array.isArray(v)) return v.map(walk);
    if (isObject(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk;
};

/** Ein Graf hinaus: die Knoten mit `@name` statt eigener Kennungen. */
const graphOut = (graph: Graph, walk: (v: unknown) => unknown): Record<string, unknown> => {
  const g = graphJson(graph);
  return { ...g, nodes: (g.nodes as GraphNode[]).map((n) => ({ ...n, config: walk(n.config) as GraphNode['config'] })) };
};

/** Ohne die Buchhaltung mit `_` (der bleibende Name steht im `ref`). */
const plainData = (data: Readonly<Record<string, unknown>>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(data).filter(([key]) => !key.startsWith('_')));

const docJson = (lib: CogitaLibrary, kind: DocKind, id: string, data: Readonly<Record<string, unknown>>, keepFiles = false): Record<string, unknown> => {
  const name = nameIn(lib);
  const walk = idsOut(lib, name);
  const { public: _public, ...rest } = plainData(data);
  if (kind === 'addform') return formJson(lib, id, data);
  if (kind === 'kit') { const { ref: own, ...kit } = rest; return { ref: `@${str(data._ref) || str(own) || id}`, ...kit }; }
  /* 2026-12-11 (Schichten) — ein Medium: sein Pfad im ZIP-Paket ("package") statt der Datei dieser Baza (die Abschrift für MCP behält sie). */
  if (kind === 'media') return { ref: `@${name(id)}`, ...(walk(plainData(mediaOut(id, data, keepFiles))) as Record<string, unknown>) };
  /* 2026-10-25 (Wywód) — ein Wejście: sein Eintrag und sein Widok unter ihren Namen, das Werk unter seiner Kennung. */
  if (kind === 'anchor') {
    const a = readAnchor(id, data);
    const { _ref: lastingRef, ...plain } = anchorData(a) as Record<string, unknown> & { _ref?: string };
    return {
      ref: `@${typeof data._ref === 'string' && data._ref !== '' ? data._ref : id}`, ...plain,
      ...(a.entry === '' ? {} : { entry: `@${name(a.entry)}` }), ...(a.view === '' ? {} : { view: `@${name(a.view)}` }), work: `@${a.work}`
    };
  }
  /* 2026-10-22 (Schritt 9) — ein Widok geht immer in der neuen Gestalt hinaus (Schritte statt Art und Filter); 2026-10-25: seine Schritte mit `@name`. */
  if (kind === 'view') {
    const v = viewJson(readView(data));
    /* Auch die Gruppen und Achsen (Rodzaje, die Liste einer Ordnung) und Spalten „#axis:<rodzaj>". */
    const axis = (c: unknown): unknown => (typeof c === 'string' && c.startsWith(AXIS_COLUMN) && lib.isOwn(c.slice(AXIS_COLUMN.length)) ? `${AXIS_COLUMN}@${name(c.slice(AXIS_COLUMN.length))}` : c);
    return {
      ref: `@${name(id)}`, ...v,
      steps: (v.steps as { type: string; config: unknown }[]).map((st) => ({ type: st.type, config: walk(st.config) })),
      ...(v.group === undefined ? {} : { group: walk(v.group) }),
      ...(v.matrix === undefined ? {} : { matrix: walk(v.matrix) }),
      columns: (v.columns as unknown[]).map(axis),
      ...(isObject(v.sort) ? { sort: { ...v.sort, key: axis(v.sort.key) } } : {}),
      /* 2026-11-24 — die Teilwelt (`landscape.only`): Tags und Türme mit `@name`. */
      ...(isObject(v.landscape) && isObject(v.landscape.only) ? { landscape: { ...v.landscape, only: walk(v.landscape.only) } } : {})
    };
  }
  /* 2026-10-30 — eine Powtórka mit dem alten Knoten „Najpierw podstawy" geht in der neuen Gestalt hinaus (`migrateRevision`). */
  const graph = kind === 'template' ? { graph: graphOut(readGraph(data.graph), walk) }
    : kind === 'revision' ? { graph: graphOut(migrateRevision(readGraph(data.graph)), walk) }
    : kind === 'flow' ? { graph: graphOut(migratePrerequisites(readGraph(data.graph, true)), walk) } : {};
  return { ref: `@${name(id)}`, ...(walk(kind === 'settings' ? settingsOut(lib, rest) : rest) as Record<string, unknown>), ...graph };
};

/** 2026-10-17 — ein Formularz dodawania: seine Rodzaje und voreingestellten Einträge als `@name`, damit er auch in einer anderen Baza wiedzy gilt. */
function formJson(lib: CogitaLibrary, id: string, data: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const form = readAddForm(id, data);
  const name = nameIn(lib);
  return { ref: `@${name(id)}`, ...addFormDoc(form), graph: mapFormRefs(form.graph, (k) => `@${name(k)}`, (e) => `@${name(e)}`) };
}

/** Ein Rodzaj hinaus: sein Name im Dokument ist sein bleibender Name (aus einem Import) oder seine Kennung. */
const kindJson = (lib: CogitaLibrary, k: KindDef): Record<string, unknown> => ({ ref: `@${nameIn(lib)(k.id)}`, ...kindDoc({ ...k, fields: k.fields.map((f) => (f.to === undefined ? f : { ...f, to: f.to.map((t) => (isBaseKind(t) || !lib.isOwn(t) ? t :`@${nameIn(lib)(t)}`)) })) }) });

/**
 * Die ganze Baza wiedzy als Kurs — oder, mit `only`, ein Teil davon. 0110:
 * nur, was ihr selbst gehört; ihre Quellen stehen als Verweise in den
 * Einstellungen (`settings.sources`), nicht als Kopie.
 *
 * 2026-12-11 (Schichten, P5) — Medien tragen "package" (den Pfad im ZIP), ihre Datei nicht (sie gehört dieser Baza); `keepFiles`
 * behält sie (die Abschrift für die KI, das ZIP-Paket `packCourse`), `docIds` gibt Medien und Besitzer-Dokumenten ihre Kennung.
 */
export function exportCourse(lib: CogitaLibrary, name: string, only?: { entities?: ReadonlySet<string>; docs?: ReadonlySet<DocKind>; keepFiles?: boolean; docIds?: boolean }): Record<string, unknown> {
  const docs: Record<string, unknown[]> = {};
  for (const kind of DOC_KINDS) {
    /* 2026-11-09 — die Lage der Weltkarte ist gerechnet (nie im JSON eines Kurses, spec §9.7). */
    if (kind === 'kind' || kind === 'merge' || kind === 'contribution' || kind === 'worldmap' || kind === 'worldindex' || kind === 'benchshow' || kind === 'feedback' || kind === 'qpath' || kind === 'proposal') continue;
    if (only?.docs !== undefined && !only.docs.has(kind)) continue;
    /* 2026-12-11 (Schichten) — in der Abschrift (`docIds`) tragen Odcinki, Arkusze, Zajęcia auch ihre Kennung: der "owner" ihrer Fragen nennt sie (`restoreBase`); Medien ebenso — der Dienst kennt ihre Dateien nach der Kennung. */
    const withId = only?.docIds === true && (kind === 'media' || kind === 'board' || (OWNER_DOC_KINDS as readonly DocKind[]).includes(kind));
    docs[LIST_OF[kind]] = lib.docs(kind).filter((e) => lib.isOwn(e.id)).map((e) => ({ ...docJson(lib, kind, e.id, e.data, only?.keepFiles === true), ...(withId ? { id: e.id } : {}), ...(kind === 'board' && only?.docIds === true && proposedState(e.data) !== null ? { proposed: true } : {}) }));
  }
  return {
    format: COURSE_FORMAT,
    version: 1,
    name,
    kinds: lib.kinds.filter((k) => (!isBaseKind(k.id) && lib.isOwn(k.id)) || lib.docs('kind').some((e) => e.data.builtin === k.id)).map((k) => kindJson(lib, k)),
    entities: lib.entities().filter((e) => lib.isOwn(e.id) && (only?.entities === undefined || only.entities.has(e.id))).map((e) => entityJson(lib, e)),
    ...docs
  };
}

/** 2026-10-30 — wie viele Karten eine Vorlage tatsächlich gibt (für MCP: `get_knowledge_setup`). */
interface TemplateCards {
  readonly ref: string;
  readonly name: string;
  readonly kinds: readonly string[];
  /** Die Vorlage gehört einer Quelle (einer anderen Baza wiedzy), nicht dieser. */
  readonly source?: true;
  readonly cards: number;
  /** Aus wie vielen Einträgen. */
  readonly entries: number;
  /** Die ersten Gründe, warum für einen Eintrag keine Karte entstand. */
  readonly problems?: readonly string[];
}

export interface KnowledgeSetup {
  /** Ein `recreatio.cogita.course` ohne Einträge: Schema, Vorlagen, Powtórki, Widoki, Przebiegi, Zbiory, Wejścia, Formularze, Einstellungen. */
  readonly course: Record<string, unknown>;
  readonly cards: { readonly total: number; readonly questions: number; readonly templates: readonly TemplateCards[]; readonly failed?: string; readonly implied?: ImpliedSetupInfo; readonly variants?: VariantSetupInfo };
}

/**
 * 2026-12-06 — DIE GRUPPEN VON FASSUNGEN IN DER ABSCHRIFT (`get_knowledge_setup`, `variants.ts`): je Gruppe ihr Name, ihre Fragen und ihre
 * Themen ("about" aller Fassungen) als @namen; `units`: wie viele Einheiten alle Karten zusammen sind (eine Gruppe eine).
 */
export interface VariantSetupInfo {
  readonly groups: readonly { readonly name: string; readonly members: readonly string[]; readonly about: readonly string[] }[];
  readonly units: number;
}

/**
 * 2026-12-04 — MITGEWUSST IN DER ABSCHRIFT (`get_knowledge_setup`): die Einstellung (mit den Vorgaben für Fehlendes), die Kanten mit
 * eigenem Gewicht, und die Fragen, die kein Zeugnis sind ("evidence": false) oder immer gefragt werden ("alwaysAsk": true) — als @namen.
 * Steht unter `cards`, weil der Dienst von den Ustawienia nur bekannte Schlüssel weitergibt.
 */
export interface ImpliedSetupInfo {
  readonly settings: Readonly<Record<string, unknown>> | null;
  readonly links: readonly { readonly parent: string; readonly child: string; readonly weight: number }[];
  readonly noEvidence: readonly string[];
  readonly alwaysAsk: readonly string[];
}

/**
 * 2026-10-31 — NIE ETWAS VOM LERNEN EINES MENSCHEN: Schlüssel, die Antworten, Kenntnis oder Fortschritt tragen könnten,
 * fallen überall weg — heute steht keiner davon in einem Dokument der Baza; das bleibt so, auch wenn einmal einer
 * hineingerät. Derselbe Filter im Dienst (`AiMcpTools.Private`). Werte wie die Spalte „#knowness" eines Widoku bleiben:
 * sie sind Bau, kein Stand.
 */
const PRIVATE_KEYS: ReadonlySet<string> = new Set(['marks', 'correctness', 'knowness', 'dueAt', 'progress', 'learners', 'accountId', 'answeredAt']);

/** Die Einstellungen einer Baza, die zu ihrem Bau gehören (nicht: wohin Antworten gehen, wohin Vorschläge). */
/* 2026-11-05 (Prompt 24) — dazu der bleibende Name der Baza ("handle") und die anderen Welten, auf die sie verweist ("worlds"). */
/* 2026-11-15 — dazu "purpose": eine Baza als Wissen eines Werks (scriptorium/work/). */
/* 2026-12-04 — dazu "implied" (Mitgewusst, `implied.ts`). 2026-12-26 — dazu "groups" (zu welchen Gruppen von Welten sie gehört, `worlds/groups.ts`) und "description" (was diese Welt ist, ein Satz an ihrem Eingang). */
const SETUP_SETTINGS = ['sources', 'dependencies', 'tags', 'motivation', 'dailyGoal', 'rewards', 'offline', 'joinPage', 'language', 'handle', 'worlds', 'levelsSetup', 'purpose', 'implied', 'audience', 'description', 'mapHints', 'ranks', 'helpers', 'figures', 'groups'] as const;

/** Die Schlüssel eines Objekts unter „fields" sind Feldnamen eines Rodzaju (ein Formularz: „answers") — Bau, sie bleiben. */
const withoutPrivate = (v: unknown, named = false): unknown => {
  if (Array.isArray(v)) return v.map((x) => withoutPrivate(x));
  if (isObject(v)) return Object.fromEntries(Object.entries(v).filter(([k]) => named || !PRIVATE_KEYS.has(k)).map(([k, x]) => [k, withoutPrivate(x, !named && k === 'fields' && isObject(x))]));
  return v;
};

/**
 * 2026-10-30 — WAS DAS LERNEN STEUERT, ohne Einträge und ohne eine einzige Antwort: die Baza wiedzy als Kurs ohne
 * `entities` (dieselbe Gestalt und dieselben `@namen` wie der Export) und je Vorlage, wie viele Karten aus ihr
 * entstehen. Für die Abschrift des Links (`aiAccess/aiSnapshot.ts`) — ein Assistent vergleicht es mit dem Importformat.
 */
export async function exportSetup(lib: CogitaLibrary, name: string): Promise<KnowledgeSetup> {
  /* 2026-12-11 (Schichten) — die Medien behalten hier ihre Datei: der Dienst prüft, ob es sie gibt (`layer.mediaMissing`). */
  const course = exportCourse(lib, name, { entities: new Set(), keepFiles: true, docIds: true });
  const { entities: _none, settings, ...others } = course;
  const kept = (Array.isArray(settings) ? settings : []).map((one) => (isObject(one)
    ? Object.fromEntries(Object.entries(one).filter(([k]) => k === 'ref' || (SETUP_SETTINGS as readonly string[]).includes(k)))
    : one));
  const rest = withoutPrivate({ ...others, ...(Array.isArray(settings) ? { settings: kept } : {}) }) as Record<string, unknown>;
  /* Die Karten zu rechnen darf die Abschrift nicht kosten: misslingt es, kommt der Rest — mit dem Grund. */
  let made: Awaited<ReturnType<CogitaLibrary['cards']>>;
  let failed: string | undefined;
  try { made = await lib.cards(); } catch (e) { made = { cards: [], problems: new Map(), context: [] }; failed = e instanceof Error && e.message !== '' ? e.message : t('cogitaData.import.cardsFailed'); }
  const named = nameIn(lib);
  const kindName = (k: string): string => (isBaseKind(k) ? k : lib.kind(k)?.name ?? k);
  const templates = lib.templates().map((t): TemplateCards => {
    const cards = made.cards.filter((c) => c.template === t.id);
    const problems = made.problems.get(t.id) ?? [];
    return {
      ref: `@${named(t.id)}`, name: t.name, kinds: t.kinds.map(kindName),
      ...(lib.isOwn(t.id) ? {} : { source: true as const }),
      cards: cards.length, entries: new Set(cards.map((c) => c.entity ?? c.key)).size,
      ...(problems.length === 0 ? {} : { problems: [...new Set(problems)].slice(0, 5) })
    };
  });
  /* 2026-12-04 (Mitgewusst) — nur, wenn etwas davon da ist (sonst bleibt die Abschrift, wie sie war). */
  const rawImplied = lib.settingsEntry()?.data.implied;
  const links = lib.settings().dependencies.filter((d) => d.weight !== undefined).map((d) => ({ parent: `@${named(d.parent)}`, child: `@${named(d.child)}`, weight: d.weight! }));
  const questions = lib.entities().filter((e) => e.kinds.includes('question') && lib.isOwn(e.id));
  const noEvidence = questions.filter((e) => e.data.evidence === false).map((e) => `@${named(e.id)}`);
  const alwaysAsk = questions.filter((e) => e.data.alwaysAsk === true).map((e) => `@${named(e.id)}`);
  const implied: ImpliedSetupInfo | null = isObject(rawImplied) || links.length > 0 || noEvidence.length > 0 || alwaysAsk.length > 0
    ? { settings: isObject(rawImplied) ? { ...IMPLIED_DEFAULTS, ...lib.settings().implied } : null, links, noEvidence, alwaysAsk } : null;
  /* 2026-12-06 (Fassungen, `variants.ts`) — jede Gruppe mit ihren Fassungen als @namen, damit sich ein Import nachprüfen lässt. */
  const byGroup = new Map<string, Entity[]>();
  for (const e of questions) { const g = readGroup(e.data.group); if (g === undefined) continue; const l = byGroup.get(g); if (l === undefined) byGroup.set(g, [e]); else l.push(e); }
  const variants: VariantSetupInfo | null = byGroup.size === 0 ? null : {
    groups: [...byGroup].map(([name, list]) => ({ name, members: list.map((e) => `@${named(e.id)}`), about: [...new Set(list.flatMap((e) => refList(e.data.about)))].map((id) => `@${named(id)}`) })),
    units: new Set(made.cards.map((c) => c.group ?? c.key)).size
  };
  return { course: rest, cards: { total: made.cards.length, questions: made.cards.filter((c) => c.template === undefined).length, templates, ...(failed === undefined ? {} : { failed }), ...(implied === null ? {} : { implied }), ...(variants === null ? {} : { variants }) } };
}

/** Das Schema mit seinen Vorlagen — eine unabhängige Kopie für eine andere Bibliothek [B12]. */
export function exportSchema(lib: CogitaLibrary, name: string, kinds: readonly KindDef[]): Record<string, unknown> {
  const ids = new Set(kinds.map((k) => k.id));
  return {
    format: SCHEMA_FORMAT,
    version: 1,
    name,
    kinds: kinds.map((k) => kindJson(lib, k)),
    templates: lib.templates().filter((t) => t.kinds.some((k) => ids.has(k))).map((t) => ({
      ref: `@${nameIn(lib)(t.id)}`, name: t.name, kinds: t.kinds.map((k) => `@${nameIn(lib)(k)}`), direction: t.direction, graph: graphOut(t.graph, idsOut(lib, nameIn(lib))),
      /* 2026-10-30 — was ihre Karten prüfen, und wie stark; 2026-11-01 — welchen Fakt sie fragen (geteilte Antworten). */
      ...(t.tests.length === 0 ? {} : { tests: t.tests }),
      ...(t.asks.length === 0 ? {} : { asks: t.asks })
    })),
    /* 2026-10-17 — die Formularze dodawania gehören zum Schema: sie sagen, wie man seine Einträge anlegt. */
    forms: lib.docs('addform').filter((e) => lib.isOwn(e.id)).map((e) => formJson(lib, e.id, e.data))
  };
}

/**
 * 2026-10-19 — FORMULARZE DODAWANIA ALS JSON, für sich: die Formulare und die
 * eigenen Rodzaje, die sie brauchen (die ihrer Knoten und, Schritt für
 * Schritt, die, auf die deren Verweisfelder zeigen). So trägt man einen
 * Formularz in eine andere Baza wiedzy — oder ändert ihn im Text und holt ihn
 * zurück: derselbe `ref` ändert ihn an Ort und Stelle. Das Format ist das des
 * Schemas; der Import dort nimmt dasselbe Dokument.
 */
export function exportForms(lib: CogitaLibrary, forms: readonly { readonly id: string; readonly data: Readonly<Record<string, unknown>> }[], name: string): Record<string, unknown> {
  const used = new Set<string>();
  for (const f of forms) {
    for (const n of readAddForm(f.id, f.data).graph.nodes) {
      if (typeof n.config.kind === 'string') used.add(n.config.kind);
      if (Array.isArray(n.config.kinds)) for (const k of n.config.kinds) if (typeof k === 'string') used.add(k);
    }
  }
  for (let grew = true; grew;) {
    grew = false;
    for (const id of [...used]) {
      for (const f of lib.kind(id)?.fields ?? []) {
        for (const t of f.type === 'ref' ? f.to ?? [] : []) if (!used.has(t)) { used.add(t); grew = true; }
      }
    }
  }
  const kinds = lib.refKinds.filter((k) => used.has(k.id) && ((!isBaseKind(k.id) && lib.isOwn(k.id)) || lib.docs('kind').some((e) => e.data.builtin === k.id)));
  return {
    format: SCHEMA_FORMAT,
    version: 1,
    name,
    kinds: kinds.map((k) => kindJson(lib, k)),
    forms: forms.map((f) => formJson(lib, f.id, f.data))
  };
}

/**
 * Was der Import EINES FORMULARS nimmt: Rodzaje, Formulare und Kartenvorlagen
 * (ein Formular kommt oft mit den Vorlagen, die aus seinen Einträgen Karten
 * machen) — keine Einträge, keine Wiederholungen. Ohne Formular kein Import.
 */
export function planFormImport(lib: CogitaLibrary, doc: unknown): ImportPlan | { error: string } {
  if (!isObject(doc)) return { error: t('cogitaData.import.notJson') };
  if (!Array.isArray(doc.forms) || doc.forms.length === 0) return { error: t('cogitaData.import.noForms') };
  const extra = ['entities', 'revisions', 'flows', 'collections', 'looks', 'rules', 'values', 'views', 'settings', 'rewards'].filter((k) => doc[k] !== undefined);
  /* 2026-11-03 — die Kennungen des ganzen Dokuments: die Vorschau und das Speichern geben Neuem dieselben (`importIds`). */
  const plan = planImport(lib, { format: doc.format, version: doc.version, name: doc.name, kinds: doc.kinds, templates: doc.templates, forms: doc.forms }, { ids: importIds(lib, doc) });
  if ('error' in plan || extra.length === 0) return plan;
  return { ...plan, warnings: [...plan.warnings, t('cogitaData.import.skippedElsewhere', { list: extra.join(', ') })] };
}

/** Ein Ablauf mit allem, was er zeigt [F34]. */
export function exportFlow(lib: CogitaLibrary, flowId: string): Record<string, unknown> | null {
  const entry = lib.docs('flow').find((e) => e.id === flowId);
  if (entry === undefined) return null;
  const flow = readFlow(entry.id, entry.data);
  const shown = new Set<string>();
  for (const n of flow.graph.nodes) for (const v of Object.values(n.config)) if (typeof v === 'string' && lib.entity(v) !== undefined) shown.add(v);
  for (const l of flow.lines) { shown.add(l.character); shown.add(l.of); }
  /* 2026-10-22 (Schritt 12) — die Erzähler gehen mit; 2026-11-03 (G) — und die Einheit, die die Erzählung ist. */
  for (const one of flow.narrators) shown.add(one.character);
  if (flow.unit !== undefined && lib.entity(flow.unit) !== undefined) shown.add(flow.unit);
  return {
    format: FLOW_FORMAT,
    version: 1,
    flow: docJson(lib, 'flow', entry.id, entry.data),
    entities: [...shown].map((id) => lib.entity(id)).filter((e): e is Entity => e !== undefined).map((e) => entityJson(lib, e))
  };
}

/* -- Herein ------------------------------------------------------------------------------ */

/** 2026-12-26 — the checkers of `planImport`, by what they look at ("file": reading the file itself — names, kinds, entries, documents, deletions). */
export type WarnSource = 'file' | 'lists' | 'wholeWorld' | 'feedback' | 'names' | 'structure' | 'flow' | 'unit' | 'landscape' | 'mapView' | 'generator' | 'reading' | 'slides' | 'places' | 'kits'
  | 'bench' | 'interactive' | 'questionDrawing' | 'drawingLayout' | 'cross' | 'implied' | 'variants' | 'covers' | 'notes' | 'questionMap' | 'factors' | 'levels' | 'boards';
export interface WarnMark { readonly at: number; readonly source: WarnSource }

export interface ImportPlan {
  /** `marks`: was mit dem Rodzaj gespeichert wird, ohne Feld zu sein (2026-10-25: `_ref`, der bleibende Name aus dem Import). */
  readonly kinds: { readonly id: string; readonly def: KindDef; readonly isNew: boolean; readonly marks?: Record<string, unknown> }[];
  /** `marks`: was mit dem Eintrag gespeichert wird, ohne Feld zu sein (2026-10-25: `_ref`, der bleibende Name, und `_refDoc`, das Dokument, aus dem er kam). */
  readonly entities: { readonly id: string; readonly kinds: string[]; readonly data: Record<string, unknown>; readonly isNew: boolean; readonly marks?: Record<string, unknown> }[];
  readonly docs: { readonly id: string; readonly kind: DocKind; readonly data: Record<string, unknown>; readonly isNew: boolean }[];
  readonly lines: string[];
  readonly warnings: string[];
  /** 2026-12-26 — which checker the warnings from index `at` on come from (up to the next mark): their weight on the import page (`importPage/warnWeight.ts`). */
  readonly warningMarks?: readonly WarnMark[];
  /**
   * 2026-11-03 — Neues aus dem Dokument, das dieser Plan NICHT speichert (in der Durchsicht abgewählt), mit seinem Namen:
   * zeigt etwas, das gespeichert wird, darauf, geht der Zapis nicht (`importProblems`).
   */
  readonly unsaved?: ReadonlyMap<string, string>;
  /** 2026-11-03 — wie die Vorschau die Einträge nannte (ein Eintrag eines abgewählten Rodzaj hat sonst kein Etikett). */
  readonly titles?: ReadonlyMap<string, string>;
  /**
   * 2026-11-03 — WAS DERSELBE ZAPIS LÖSCHT (`{"ref": "<kennung>", "remove": true}` in "entities" oder einer Liste von
   * Dokumenten): eigene Einträge und Dokumente dieser Baza, jedes mit seinem Namen. Verweise darauf: `removalEffects`.
   */
  readonly removals?: readonly ImportRemoval[];
}

/** 2026-12-10 — ändert der Plan die Daten eines Eintrags (ohne die Buchhaltung `_…`)? */
const changedData = (before: Readonly<Record<string, unknown>> | undefined, after: Readonly<Record<string, unknown>>): boolean => {
  const plain = (d: Readonly<Record<string, unknown>> | undefined) => JSON.stringify(Object.entries(d ?? {}).filter(([k]) => !k.startsWith('_')).sort(([x], [y]) => (x < y ? -1 : 1)));
  return plain(before) !== plain(after);
};

/** 2026-11-03 — eine Löschung eines Imports. */
export interface ImportRemoval {
  readonly id: string;
  readonly target: 'entity' | 'doc';
  /** Bei einem Dokument: seine Art. */
  readonly kind?: DocKind;
  readonly title: string;
  /** 2026-12-25 (package 2) — only because the whole world (`"wholeWorld": true`) does not contain it; not asked for by name. */
  readonly world?: true;
  /** 2026-12-25 (package 2) — how many texts of the Scriptorium point at it (only when the UI gave `pointedBy`, `planImport`). */
  readonly texts?: number;
}

/**
 * 2026-12-25 (package 2) — WHAT TEXTS POINT AT, given by the UI (`cogita/importTexts.ts`, joint 2 `textsAbout`): for these ids,
 * how many texts point at each (only those with at least one). This file stays pure — the service's import check plans without it.
 */
export type PointedBy = (ids: readonly string[]) => ReadonlyMap<string, number>;

/**
 * 2026-11-03 — DIESELBEN KENNUNGEN FÜR DASSELBE DOKUMENT. Die Vorschau, die Durchsicht und das Speichern planen ein
 * Dokument je für sich. Vorher bekam dabei jedes Neue jedes Mal eine neue Kennung: was die Durchsicht als angenommen
 * vermerkte (`k:<kennung>`, `e:<kennung>`), fand das Speichern nicht wieder — alles Neue fiel still weg, und die
 * angenommenen Änderungen an Bestehendem zeigten auf Kennungen, die nie gespeichert wurden. Jetzt merkt sich jedes
 * Dokument (dasselbe Objekt) je Baza, welche Kennung es welchem Neuen gab (je Stelle im Dokument), und jede Planung
 * gibt dieselbe — ausser, es gibt sie inzwischen (das Dokument ist schon gespeichert: ein Neues ohne bleibenden Namen
 * wird dann wieder neu, wie bisher).
 */
export type ImportIds = Map<string, string>;
const MINTED = new WeakMap<object, Map<string, ImportIds>>();

/** Die Kennungen, die dieses Dokument in dieser Baza vergibt (dasselbe Objekt — dieselbe Liste). */
export function importIds(lib: CogitaLibrary, doc: unknown): ImportIds {
  if (typeof doc !== 'object' || doc === null) return new Map();
  let per = MINTED.get(doc);
  if (per === undefined) { per = new Map(); MINTED.set(doc, per); }
  let ids = per.get(lib.libraryId);
  if (ids === undefined) { ids = new Map(); per.set(lib.libraryId, ids); }
  return ids;
}

/**
 * 2026-10-25 — EIN BLEIBENDER NAME: ein `ref` mit „/" (`@kowalski2020/calosc/pytanie`, `@wywod/widok`)
 * bleibt am Eintrag, am Dokument, am Rodzaj (`_ref`, klein geschrieben). Dasselbe Dokument ein zweites
 * Mal ändert sie an Ort und Stelle, statt neue anzulegen — so kann ein Wywód aus der eigenen KI
 * verbessert und neu eingelesen werden. Namen ohne „/" (`@q`) gelten nur in ihrem Dokument.
 */
const lasting = (r: string): boolean => r.includes('/');
/** Ein bleibender Name gilt ohne Rücksicht auf Gross und klein — im Dokument wie in `byImportRef`. */
const refKey = (r: string): string => (lasting(r) ? r.toLowerCase() : r);
/** Hat der Eintrag schon einen bleibenden Namen? Dann bleibt er (auch einer, der über `_refs` gefunden wurde). */
const hasLastingName = (data: Readonly<Record<string, unknown>> | undefined): boolean => typeof data?._ref === 'string' && data._ref !== '';
/** Ein leerer Wert — den darf eine Zeile füllen, die einen zusammengeführten Eintrag nur über seinen alten Namen trifft. */
const isEmptyValue = (v: unknown): boolean => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
const fillEmpty = (base: Readonly<Record<string, unknown>>, extra: Readonly<Record<string, unknown>>): Record<string, unknown> => {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(extra)) if (isEmptyValue(out[key])) out[key] = value;
  return out;
};

/** Die Rodzaje einer Vorlage oder eines Formulars, sortiert — woran ein gleichnamiges wiedererkannt wird. */
function docKindsOf(kind: DocKind, data: Readonly<Record<string, unknown>>, map: (k: string) => string): string {
  const out = new Set<string>();
  if (kind === 'template') for (const k of readTemplate('', data).kinds) out.add(map(k));
  if (kind === 'addform') {
    for (const n of readAddForm('', data).graph.nodes) {
      if (typeof n.config.kind === 'string' && n.config.kind !== '') out.add(map(n.config.kind));
      if (Array.isArray(n.config.kinds)) for (const k of n.config.kinds) if (typeof k === 'string' && k !== '') out.add(map(k));
    }
  }
  return [...out].sort().join('|');
}

/**
 * 2026-10-25 — WORAUF EIN `@name` IN EINEM DOKUMENT ZEIGT, nach dem Schlüssel, unter dem er steht:
 * „collection" ein Zbiór, „view" ein Widok, … — erst in diesem Raum, dann wie sonst (Rodzaje und
 * Einträge zuerst). Seit jede Art Dokument ihre eigenen Namen hat, darf ein Zbiór „@q" neben einem
 * Eintrag „@q" stehen; der Schritt „source.collection" meint dann den Zbiór.
 */
const PREFER: Readonly<Record<string, DocKind>> = {
  board: 'board', collection: 'collection', collections: 'collection', view: 'view', views: 'view', revision: 'revision', flow: 'flow',
  template: 'template', templates: 'template', look: 'look', rules: 'rules', form: 'addform', addform: 'addform',
  /* 2026-11-01 — die nächste Lektion einer Powtórka („Następna lekcja"). */
  next: 'revision',
  /* 2026-11-02 — die Nagrody der Nauka (Ustawienia `rewards`). */
  reward: 'reward', rewards: 'reward',
  /* 2026-11-26 — die Grafik einer Folie ("drawing": "@atom" oder { "graphic": "@atom", … }). */
  graphic: 'graphic', drawing: 'graphic',
  /* 2026-12-20 — the kits of a scene ("world": { "kits": ["@lab/kit"] }). */
  kits: 'kit', kit: 'kit',
  /* 2026-12-11 (Schichten) — das Medium eines Odcinek/Segments, ein Odcinek oder Arkusz in Zajęcia. */
  media: 'media', episode: 'episode', worksheet: 'worksheet',
  /* 2026-12-13 (Geschichten, P4) — die Medien eines Schrittes (und einer Folie): Erzählung, Musik, Film, Bild. */
  audio: 'media', music: 'media', video: 'media', image: 'media',
};
/** 2026-12-27 — a board may be written with "key", like the entries of the Scriptorium beside it. */
const boardRow = (raw: unknown): unknown => { if (!isObject(raw) || raw.ref !== undefined || typeof raw.key !== 'string') return raw; const { key, ...rest } = raw; return { ref: key, ...rest }; };
/** 2026-12-27 — where a board points somewhere; everything else in it is words, places and ids of its own. */
const BOARD_REFS = new Set(['card', 'board', 'about']);
/** Wo in einem Dokument freier Text steht — ein „@a/b" dort ist Text, kein Verweis. */
/* 2026-12-13 (Geschichten) — "alt": was ein Bild zeigt; "syncFile": ein Pfad im Paket. */
const FREE_TEXT = new Set(['name', 'query', 'says', 'note', 'label', 'text', 'title', 'summary', 'description', 'prompt', 'direction', 'hint', 'promise', 'why', 'poll', 'alt', 'syncFile']);
/** 2026-12-13 (Geschichten, P4) — ein Medium eines Schrittes, das es nicht gibt, bleibt als "@name" stehen: `story.mediaMissing` meldet es (statt still zu fallen). */
const STEP_MEDIA_REF = new Set(['audio', 'music', 'video', 'image']);

/**
 * 2026-11-22 (A2) — WELCHE DOKUMENTE „DIE GANZE WELT" MITLÖSCHT: genau die, die ein Kurs trägt und `exportCourse`
 * hinausgibt — ohne die Ustawienia (eines je Baza, sie werden ergänzt, nie gelöscht). Nie: Rodzaje, Zusammenführungen,
 * Vorschläge, die Lage der Weltkarte (gerechnet), Uwagi (`feedback`) — und nie, was Lernende tun (das liegt nicht in der Baza).
 * Ein Export, als ganze Welt wieder eingelesen, löscht darum nichts — ausser alten Wegen zu einer Frage (`qpath`, seit 2026-12-20
 * abgeschafft): die trägt kein Export mehr, also gehen sie mit dem ersten Import der ganzen Welt.
 */
export const WHOLE_WORLD_DOCS: readonly DocKind[] = ['template', 'revision', 'flow', 'look', 'rules', 'values', 'collection', 'view', 'addform', 'anchor', 'reward', 'qpath', 'unit', 'graphic', 'kit', 'media', 'episode', 'worksheet', 'classsession', 'board'];
/** Wie lang der Name eines Teils höchstens ist. */
const PART_MAX = 100;

/**
 * 2026-11-22 (A2) — DIE GANZE WELT IN EINER DATEI (`"wholeWorld": true` im Kopf eines Kurses): was die Datei enthält,
 * behält seine Kennung (wie immer); jeder andere eigene Eintrag und jedes Dokument der Arten `WHOLE_WORLD_DOCS` wird im
 * selben Zapis gelöscht (alle oder keiner, über `removals` — die Vorschau nennt jedes, abwählbar).
 *
 * Mit `"part": "<name>"` (auch ohne „wholeWorld") bekommt alles, was die Datei anlegt oder ändert, den Teil `_part`;
 * „wholeWorld" löscht dann nur, was zu DIESEM Teil gehört. Was nie mit einem Teil kam, gehört keinem und bleibt — die
 * Vorschau sagt, wie viele das sind. So ist die Zuordnung eindeutig: ein Eintrag gehört dem Teil, mit dem er zuletzt kam.
 *
 * Bleibt, mit Hinweis: was die Datei nicht enthält, aber nennt (eine Kennung oder ein bleibender Name in einem Wert) —
 * sonst verlöre die Datei still, worauf sie selbst zeigt.
 *
 * 2026-12-25 (package 2) — A SECOND, DIFFERENT REASON: what TEXTS of the Scriptorium point at (`planImport` option `pointedBy`,
 * given by the UI). Such a removal stays in the list, marked `world` with its `texts`, and the review starts it unticked
 * („17 texts point here"; `importReview.ts` `defaultDecisions`) — the owner may still tick it. What the FILE points at never
 * becomes a removal at all (above). The service's import check has no texts and plans as before.
 */
function wholeWorldOf(
  lib: CogitaLibrary, doc: Readonly<Record<string, unknown>>, format: string,
  plan: { readonly entities: ImportPlan['entities']; readonly docs: ImportPlan['docs']; readonly removals: readonly ImportRemoval[] },
  warnings: string[]
): { part: string; removals: ImportRemoval[]; line: string } {
  const wanted = doc.wholeWorld === true;
  const rawPart = typeof doc.part === 'string' ? doc.part.trim() : '';
  if (doc.wholeWorld !== undefined && typeof doc.wholeWorld !== 'boolean') warnings.push(t('cogitaData.import.wholeWorldNotBool'));
  if (doc.part !== undefined && rawPart === '') warnings.push(t('cogitaData.import.partEmpty'));
  if (format !== COURSE_FORMAT) {
    if (wanted || rawPart !== '') warnings.push(t('cogitaData.import.wholeWorldCourseOnly', { course: COURSE_FORMAT }));
    return { part: '', removals: [], line: '' };
  }
  const part = rawPart.slice(0, PART_MAX);
  if (!wanted) return { part, removals: [], line: '' };
  const named = new Set([...plan.entities.map((e) => e.id), ...plan.docs.map((d) => d.id), ...plan.removals.map((r) => r.id)]);
  /* Nur, was die DATEI nennt (nicht, was ein ergänzter Eintrag schon trug): eine Kennung oder ein bleibender Name. */
  const pointed = new Set<string>();
  const scan = (v: unknown): void => {
    if (typeof v === 'string') {
      const r = v.trim().replace(/^@/, '');
      if (r === '') return;
      if (lib.entry(r) !== undefined) pointed.add(r);
      else if (lasting(r)) { const hit = lib.byImportRef(r.toLowerCase(), 'entity') ?? lib.byImportRef(r.toLowerCase()); if (hit !== undefined) pointed.add(hit.id); }
      return;
    }
    if (Array.isArray(v)) { for (const x of v) scan(x); return; }
    if (isObject(v)) for (const [k, x] of Object.entries(v)) if (!k.startsWith('_')) scan(x);
  };
  /* Die abgeschaffte Liste "paths" zählt nicht: was nur sie nennt, hält nichts in der Baza. */
  scan({ ...doc, paths: undefined });
  const out: ImportRemoval[] = [];
  const kept: string[] = [];
  let loose = 0;
  /* 2026-12-27 — cards, issues and boards are no part of the learning world: a file without a list "boards" (a world written before, or by somebody who only knows its towers) never takes them away. */
  const boardsToo = Array.isArray(doc.boards);
  const ofBoards = (kinds: readonly string[]): boolean => kinds.some((k) => lib.kind(k)?.boards !== undefined);
  let boardsLeft = 0;
  /* Gehört es zu dem, was hier gelöscht werden darf? Ohne Teil: alles Eigene. Mit Teil: nur, was diesen Teil trägt. */
  const belongs = (data: Readonly<Record<string, unknown>> | undefined): boolean => {
    if (part === '') return true;
    if (typeof data?._part !== 'string' || data._part === '') { loose += 1; return false; }
    return data._part === part;
  };
  for (const e of lib.entities()) {
    if (!lib.isOwn(e.id) || named.has(e.id)) continue;
    if (!boardsToo && ofBoards(e.kinds)) { boardsLeft += 1; continue; }
    if (!belongs(lib.entry(e.id)?.data ?? e.data)) continue;
    const title = lib.label(e) || e.id;
    if (pointed.has(e.id)) { kept.push(title); continue; }
    out.push({ id: e.id, target: 'entity', title, world: true });
  }
  for (const kind of WHOLE_WORLD_DOCS) {
    for (const d of lib.docs(kind)) {
      if (!lib.isOwn(d.id) || named.has(d.id)) continue;
      if (kind === 'board' && !boardsToo) { boardsLeft += 1; continue; }
      if (!belongs(d.data)) continue;
      const title = docTitle(kind, d.data);
      if (kind !== 'qpath' && pointed.has(d.id)) { kept.push(title); continue; }
      out.push({ id: d.id, target: 'doc', kind, title, world: true });
    }
  }
  if (kept.length > 0) warnings.push(t('cogitaData.import.wholeWorldKept', { count: kept.length, list: listedNames(kept) }));
  if (loose > 0) warnings.push(t('cogitaData.import.partLoose', { count: loose, part }));
  if (boardsLeft > 0) warnings.push(t('cogitaBoards.check.wholeWorldLeft', { count: boardsLeft }));
  const entries = out.filter((r) => r.target === 'entity').length;
  const structures = out.length - entries;
  return {
    part, removals: out,
    line: part === '' ? t('cogitaData.import.wholeWorldLine', { entries, docs: structures }) : t('cogitaData.import.wholeWorldPartLine', { part, entries, docs: structures })
  };
}

/**
 * EIN DOKUMENT PLANEN — was angelegt, was geändert würde, und was nicht geht.
 * Nichts wird gespeichert; das tut `applyImport` nach der Rückfrage.
 */
export function planImport(lib: CogitaLibrary, given: unknown, opts: { readonly ids?: ImportIds; readonly pointedBy?: PointedBy } = {}): ImportPlan | { error: string } {
  if (!isObject(given)) return { error: t('cogitaData.import.notJson') };
  /* 2026-11-03 — eine neue Kennung je Stelle im Dokument, bei jeder Planung dieselbe (`importIds`). */
  const memo = opts.ids ?? importIds(lib, given);
  /* 2026-12-27 — what the author did not want is not asked again (`boards/refused.ts`). */
  const { doc, left: refusedRows } = withoutRefused(lib.refusedNames(), given, lib.joinedNames());
  const mint = (slot: string): string => {
    const had = memo.get(slot);
    if (had !== undefined && lib.entry(had) === undefined && lib.kind(had) === undefined) return had;
    const id = newId();
    memo.set(slot, id);
    return id;
  };
  const format = str(doc.format);
  if (format === 'recreatio/source-text') {
    return { error: t('cogitaData.import.sourceText') };
  }
  /* 2026-12-29 — a document of Orbis is imported in its world (`orbis/import/`). */
  if (isOrbisFormat(format)) return { error: t('orbisImport.refused', { format }) };
  if (![COURSE_FORMAT, SCHEMA_FORMAT, ENTITIES_FORMAT, FLOW_FORMAT].includes(format)) {
    return { error: t('cogitaData.import.unknownFormat', { format: format || '—', course: COURSE_FORMAT, schema: SCHEMA_FORMAT, entities: ENTITIES_FORMAT, flow: FLOW_FORMAT }) };
  }
  const warnings: string[] = [];
  if (refusedRows.length > 0) warnings.push(t('cogitaBoards.check.refused', { count: refusedRows.length, list: refusedRows.slice(0, 12).join(', ') }));
  const warningMarks: WarnMark[] = [{ at: 0, source: 'lists' }];
  const from = (source: WarnSource): void => { warningMarks.push({ at: warnings.length, source }); };
  /* 2026-12-26 — a file of a newer format: read as far as this app knows it, and said. */
  if (Number(doc.version) > 1) warnings.push(t('cogitaData.import.newerVersion', { version: String(doc.version).slice(0, 20) }));
  for (const { key, count } of unknownLists(doc)) warnings.push(t('cogitaData.import.unknownList', { key: key.slice(0, 60), count }));
  from('file');
  /*
    2026-10-25 — NAMEN IM DOKUMENT: Rodzaje und Einträge in einem Raum (`refs`), jede Art von
    Dokument in einem eigenen (`docRefs`) — ein Wejście „@x" ändert nie den Eintrag „@x".
  */
  const refs = new Map<string, string>();
  const docRefs = new Map<DocKind, Map<string, string>>();
  const docRefsOf = (kind: DocKind): Map<string, string> => {
    let m = docRefs.get(kind);
    if (m === undefined) { m = new Map(); docRefs.set(kind, m); }
    return m;
  };
  const ref = (raw: unknown): string | null => {
    const r = str(raw).replace(/^@/, '');
    return r === '' ? null : r;
  };
  const idFor = (raw: unknown, exists: (id: string) => boolean, slot: string): { id: string; isNew: boolean } => {
    const r = ref(raw);
    if (r !== null && exists(r)) { refs.set(refKey(r), r); return { id: r, isNew: false }; }
    if (r !== null && refs.has(refKey(r))) return { id: refs.get(refKey(r))!, isNew: false };
    const id = mint(slot);
    if (r !== null) refs.set(refKey(r), id);
    return { id, isNew: true };
  };
  /*
    2026-10-25 — WESSEN NAME ES IST: ein Dokument mit Einträgen (das, was eine KI für ein Werk
    vorbereitet) gibt seinen Einträgen und Dokumenten seinen Namen mit (`_refDoc`). Trifft ein anderes
    Dokument dieselben bleibenden Namen, sagt die Vorschau, dass es fremde Einträge ändern würde —
    meist eine zweite Rekonstruktion mit denselben Namen. Ein Kurs (Export) tut das nicht.
  */
  const docName = format === ENTITIES_FORMAT ? str(doc.name).slice(0, 200) : '';
  const foreign = new Map<string, string[]>();
  /*
    Nur was an einem Werk hängt (ein Verweis auf ein Werk der Bibliothek, wie ein Krok, ein Element,
    ein Wejście): ein Begriff ÜBER den Werken („@pojecie/wolnosc") gehört allen Dokumenten zugleich.
  */
  const tiedToWork = (data: Readonly<Record<string, unknown>>): boolean => Object.entries(data).some(([key, value]) => !key.startsWith('_')
    && (Array.isArray(value) ? value : [value]).some((x) => {
      const id = typeof x === 'string' ? x : typeof x === 'object' && x !== null && typeof (x as { value?: unknown }).value === 'string' ? (x as { value: string }).value : undefined;
      return id !== undefined && lib.entity(id)?.kinds.includes('work') === true;
    }));
  const noteOwner = (data: Readonly<Record<string, unknown>>, r: string) => {
    const owner = typeof data._refDoc === 'string' ? data._refDoc : '';
    if (docName === '' || owner === '' || owner === docName || !tiedToWork(data)) return;
    foreign.set(owner, [...(foreign.get(owner) ?? []), r]);
  };
  const ownerMark = docName === '' ? {} : { _refDoc: docName };

  /* Rodzaje: eingebaute an ihrer Kennung, eigene an Kennung, bleibendem Namen oder Namen — erst alle Kennungen, dann die Felder. */
  const kinds: ImportPlan['kinds'] = [];
  /* Auch die eingebauten, die hier (noch) nicht stehen: „Pytanie" im JSON fügt sie hinzu. */
  const byName = new Map(lib.refKinds.map((k) => [k.name.toLowerCase(), k.id]));
  const docNames = new Map<string, string>();
  const placed: { raw: Record<string, unknown>; id: string; isNew: boolean; marks?: Record<string, unknown> }[] = [];
  let kindAt = -1;
  for (const raw of Array.isArray(doc.kinds) ? doc.kinds : []) {
    kindAt += 1;
    if (!isObject(raw)) continue;
    /* 2026-11-03 — ein Rodzaj samt seinen Einträgen geht nur in Schematy → „Usuń rodzaj" (dort steht, was alles mitgeht). */
    if (raw.remove === true) { warnings.push(t('cogitaData.import.kindNoRemove', { name: str(raw.name) || str(raw.ref) || '—' })); continue; }
    const builtin = str(raw.builtin);
    if (builtin !== '' && isBaseKind(builtin)) {
      placed.push({ raw, id: builtin, isNew: false });
      refs.set(refKey(ref(raw.ref) ?? builtin), builtin);
      continue;
    }
    /* 2026-10-23 — eine Änderung eines eingebauten Rodzaj, den es nicht mehr gibt (Temat, Wiedza, Komentarz): nicht als neuer Rodzaj. */
    if (builtin !== '') { warnings.push(t('cogitaData.import.builtinGone', { builtin })); continue; }
    const named = byName.get(str(raw.name).toLowerCase());
    const r = ref(raw.ref);
    /* 2026-10-25 — ein bleibender Name findet den Rodzaj wieder, auch wenn er inzwischen anders heisst. */
    const lastingRef = r !== null && lasting(r) ? r.toLowerCase() : undefined;
    const byLasting = lastingRef === undefined ? undefined : lib.byImportRef(lastingRef, 'kind');
    const known = r !== null && lib.kind(r) !== undefined ? r : byLasting?.id ?? named;
    const id = known ?? idFor(raw.ref, () => false, `k:${kindAt}`).id;
    if (r !== null) refs.set(refKey(r), id);
    if (str(raw.name) !== '') docNames.set(str(raw.name).toLowerCase(), id);
    const stamp = lastingRef !== undefined && (known === undefined || !hasLastingName(lib.entry(id)?.data));
    placed.push({ raw, id, isNew: known === undefined, ...(stamp ? { marks: { _ref: lastingRef } } : {}) });
  }
  const kindId = (raw: unknown): string | null => {
    const r = ref(raw);
    if (r === null) return null;
    if (isBaseKind(r) || lib.kind(r) !== undefined) return r;
    if (refs.has(refKey(r))) return refs.get(refKey(r))!;
    /* 2026-10-25 — auch an seinem bleibenden Namen („@wywod/krok"): ein Dokument mit Einträgen nennt ihn so, auch wenn der Besitzer ihn umbenannt hat. */
    if (lasting(r)) { const known = lib.namedAnywhere(r, 'kind'); if (known !== undefined) return known.id; }
    return byName.get(r.toLowerCase()) ?? docNames.get(r.toLowerCase()) ?? null;
  };
  /*
    2026-10-17 — WOHIN EIN VERWEISFELD ZEIGT („to") gilt wie jeder andere
    Rodzaj im Dokument: als `@ref`, Kennung oder Name, auch auf einen weiter
    unten. Vorher blieb es wörtlich stehen — in einer anderen Baza wiedzy
    zeigte „Słowo → Język" dann auf eine Kennung, die es dort nicht gibt.
  */
  for (const { raw, id, isNew, marks } of placed) {
    const fields = Array.isArray(raw.fields)
      ? raw.fields.map((f) => (isObject(f) && Array.isArray(f.to) ? { ...f, to: f.to.map((t) => kindId(t) ?? t) } : f))
      : raw.fields;
    const def = readKind(id, { ...raw, fields });
    const withMarks = marks === undefined ? {} : { marks };
    /*
      2026-10-25 — EIN RODZAJ, DEN ES SCHON GIBT, WIRD ERGÄNZT, NICHT ERSETZT: die Felder, die das
      Dokument nennt, in seiner Reihenfolge (ein anderer Typ wird genannt); die übrigen bleiben, jedes
      hinter dem Feld, hinter dem es stand. Name, Muster des Etiketts, Unterscheidung und feste Art
      bleiben, wenn das Dokument sie nicht nennt — und was es ändert, sagt die Vorschau. Vorher löschte
      `komentarz-biblijny.json` nach `komentarz.json` das Feld „O czym" des Komentarz.
    */
    const before = isNew || isBaseKind(id) ? undefined : lib.kind(id);
    if (before === undefined) { kinds.push({ id, def, isNew, ...withMarks }); continue; }
    const name = str(raw.name) !== '' ? def.name : before.name;
    const incoming = new Set(def.fields.map((f) => f.key));
    for (const f of def.fields) {
      const old = before.fields.find((x) => x.key === f.key);
      if (old !== undefined && old.type !== f.type) warnings.push(t('cogitaData.import.fieldTypeChange', { kind: name, field: f.label, from: FIELD_TYPE_LABEL[old.type], to: FIELD_TYPE_LABEL[f.type] }));
    }
    const merged = [...def.fields];
    before.fields.forEach((f, i) => {
      if (incoming.has(f.key)) return;
      let at = 0;
      for (let j = i - 1; j >= 0; j -= 1) {
        const k = merged.findIndex((x) => x.key === before.fields[j]!.key);
        if (k >= 0) { at = k + 1; break; }
      }
      merged.splice(at, 0, f);
    });
    const kept = before.fields.filter((f) => !incoming.has(f.key));
    if (kept.length > 0) warnings.push(t('cogitaData.import.fieldsKept', { kind: name, fields: kept.map((f) => f.label).join(', ') }));
    const label = str(raw.label) !== '' ? def.label : before.label;
    const wantTells = str(raw.tells);
    const tells = 'tells' in raw
      ? (merged.some((f) => f.key === wantTells) ? wantTells : undefined)
      : (before.tells !== undefined && merged.some((f) => f.key === before.tells) ? before.tells : undefined);
    const system = 'system' in raw ? def.system : before.system;
    /* 2026-10-31 — der Wzór tekstu bleibt, wenn das Dokument ihn nicht nennt; "reading": "" nimmt ihn ab. */
    const reading = 'reading' in raw ? def.reading : before.reading;
    /* 2026-12-27 — "boards" (this kind serves the boards) stays when the document does not name it. */
    const boards = 'boards' in raw ? def.boards : before.boards;
    if (name !== before.name) warnings.push(t('cogitaData.import.kindRenamed', { from: before.name, to: name }));
    if (label !== before.label) warnings.push(t('cogitaData.import.labelChanged', { kind: name, from: before.label, to: label }));
    if (tells !== before.tells) warnings.push(t('cogitaData.import.tellsChanged', { kind: name, from: before.tells ?? '—', to: tells ?? '—' }));
    if (system !== before.system) warnings.push(t('cogitaData.import.systemChanged', { kind: name, from: before.system ?? '—', to: system ?? '—' }));
    if (reading !== before.reading) warnings.push(reading === undefined ? t('cogitaData.import.readingRemoved', { kind: name }) : t('cogitaData.import.readingNew', { kind: name }));
    const { reading: _named, boards: _boards, ...rest } = def;
    kinds.push({ id, isNew, ...withMarks, def: { ...rest, name, fields: merged, label, tells, system, ...(reading === undefined ? {} : { reading }), ...(boards === undefined ? {} : { boards }) } });
  }
  /* Wie ein Feld eines Eintrags seine Werte meint: aus den Rodzajen dieses Dokuments, sonst der Baza. */
  const planKinds = new Map(kinds.map((k) => [k.id, k.def]));
  const fieldOf = (entityKinds: readonly string[], key: string): FieldDef | undefined => {
    for (const k of entityKinds) {
      const f = (planKinds.get(k) ?? lib.kind(k))?.fields.find((x) => x.key === key);
      if (f !== undefined) return f;
    }
    return undefined;
  };

  /* Einträge: zuerst die Kennungen, dann die Verweise (sie dürfen nach vorn zeigen). */
  const allRows = Array.isArray(doc.entities) ? doc.entities.filter(isObject) : [];
  /* 2026-11-03 — `"remove": true`: dieser Eintrag wird gelöscht (unten aufgelöst, mit seinem Namen in der Vorschau). */
  const removeRows = allRows.filter((raw) => raw.remove === true);
  const rawEntities = allRows.filter((raw) => raw.remove !== true);
  /* Welcher bleibende Name einen vorhandenen Eintrag schon genommen hat — zwei, die zu einem führen (zusammengeführt), werden genannt. */
  const takenBy = new Map<string, string>();
  /*
    2026-10-25 — ein bleibender Name (mit „/") findet den Eintrag eines früheren Imports wieder. `alias`:
    gefunden nur über einen mitgetragenen Namen (`_refs`) — der Eintrag wurde zusammengeführt, und was
    der Bleibende hat, gilt; diese Zeile füllt nur, was bei ihm leer ist.
  */
  const entityId = (raw: unknown, at: number): { id: string; isNew: boolean; marks?: Record<string, unknown>; alias?: true } => {
    const r = ref(raw);
    if (r !== null && lasting(r) && lib.entity(r) === undefined) {
      const lastingRef = r.toLowerCase();
      if (refs.has(lastingRef)) { warnings.push(t('cogitaData.import.nameTwice', { name: r })); return { id: refs.get(lastingRef)!, isNew: false }; }
      const had = lib.byImportRef(lastingRef, 'entity');
      if (had !== undefined) {
        const other = takenBy.get(had.id);
        if (other !== undefined) warnings.push(t('cogitaData.import.merged', { a: other, b: r }));
        takenBy.set(had.id, r);
        refs.set(lastingRef, had.id);
        const own = typeof had.data._ref === 'string' && had.data._ref.toLowerCase() === lastingRef;
        if (!own && Array.isArray(had.data._refs)) return { id: had.id, isNew: false, alias: true };
        noteOwner(had.data, r);
        return { id: had.id, isNew: false, marks: { ...(hasLastingName(had.data) ? {} : { _ref: lastingRef }), ...ownerMark } };
      }
      const id = mint(`e:${at}`);
      refs.set(lastingRef, id);
      return { id, isNew: true, marks: { _ref: lastingRef, ...ownerMark } };
    }
    return idFor(raw, (id) => lib.entity(id) !== undefined, `e:${at}`);
  };
  const ids = rawEntities.map((raw, at) => entityId(raw.ref ?? raw.id, at));
  /*
    2026-10-25 — WORAUF EIN WERT ZEIGT: ein Name aus dem Dokument, eine Kennung, ein bleibender Name
    eines früheren Imports, ein Schlüssel dieser Baza oder ihrer ERKLÄRTEN Quellen (ein Werk der
    Bibliothek: `@kowalski2020`) — nie einer Bibliothek, die nur in diesem Tab offen ist.
  */
  const resolveRef = (r: string): string | null =>
    refs.get(refKey(r)) ?? (lib.entity(r) !== undefined ? r : null) ?? (lasting(r) ? lib.namedAnywhere(r, 'entity')?.id ?? null : null) ?? lib.resolveDeclared(r) ?? null;
  /* 2026-12-26 — a place in a text names its entry (`[[Kock|map:@kock]]`): a name of this document only becomes its id. */
  const withPlaces = <T,>(v: T): T => withPlaceNames(v, (name) => (lasting(name) ? name : resolveRef(name) ?? name));
  for (const raw of rawEntities) {
    const r = ref(raw.ref);
    const declared = r === null || lasting(r) ? undefined : lib.resolveDeclared(r);
    if (r !== null && declared !== undefined && declared !== refs.get(r)) warnings.push(t('cogitaData.import.nameIsLibraryKey', { name: r }));
  }
  /* Was nicht aufgeht, sagt, wo es fehlen könnte: ein Schlüssel ohne „/" ist meist ein Werk einer Bibliothek, die die Baza nicht nennt. */
  const missingWhy = (name: string): string => lasting(name)
    ? t('cogitaData.import.refNowhere', { name })
    : t('cogitaData.import.refNowhereLibrary', { name });
  const entities: ImportPlan['entities'] = [];
  const planned = new Map<string, number>();
  /* Der rohe "owner" je Eintrag (gebundene Fragen) — `null` nimmt ihn ab. */
  const owners = new Map<string, unknown>();
  /* Welche geplanten Einträge eine Zeile mit ihrem eigenen Namen haben (nicht nur über einen mitgetragenen). */
  const primary = new Set<string>();
  /* 2026-12-29 — texts in several languages (`lexicon/languages.ts`): what language an unmarked text is in, the base has said, or it is not touched. */
  const { language: before } = lib.settings();
  const after = docLang(doc.settings) ?? before;
  const unsure = new Set<string>();
  rawEntities.forEach((raw, i) => {
    let entityKinds = (Array.isArray(raw.kinds) ? raw.kinds : [raw.kind]).map(kindId).filter((k): k is string => k !== null);
    /* 2026-11-03 — eine Änderung an einem bestehenden Eintrag (an seiner Kennung) muss seine Rodzaje nicht nennen: er behält sie. */
    const existing = ids[i]!.isNew ? undefined : lib.entity(ids[i]!.id);
    if (entityKinds.length === 0 && !('kinds' in raw) && !('kind' in raw) && existing !== undefined) entityKinds = [...existing.kinds];
    if (entityKinds.length === 0) { warnings.push(t('cogitaData.import.noKind', { entry: str(raw.ref) || i + 1 })); return; }
    /* 2026-10-25 — dzieła, osoby, cytaty, teksty należą do Biblioteki i Skryptorium: tu się na nie wskazuje. */
    const foreignKind = entityKinds.find((k) => lib.isForeignKind(k));
    if (foreignKind !== undefined) warnings.push(t('cogitaData.import.foreignKind', { entry: str(raw.ref) || i + 1, kind: lib.kind(foreignKind)?.name ?? foreignKind }));
    /*
      2026-10-25 — Ein Name mit „/" ist nur dort ein Verweis, wo das Feld einer ist (ein Verweisfeld, der
      Verweis einer Zelle in einer Aussage); in einem Textfeld ist „@autor/rok" Text und bleibt.
    */
    const modeAt = (path: readonly string[]): RefMode => {
      const f = path[0] === undefined ? undefined : fieldOf(entityKinds, path[0]);
      return f?.type === 'ref' || (f?.type === 'blocks' && path[path.length - 1] === 'ref') ? 'all' : 'short';
    };
    /* 2026-11-03 — was wegfällt, mit dem Eintrag UND dem Feld (auf dem Bildschirm nach dem Zapis steht es so). */
    const fieldName = (path: readonly string[]) => { const f = path[0] === undefined ? undefined : fieldOf(entityKinds, path[0]); return f === undefined ? path.join('.') : `${f.label} (${f.key})`; };
    /* 2026-12-11 (Schichten, D47) — "owner" einer gebundenen Frage nennt ein Dokument (Odcinek, Arkusz, Zajęcia): aufgelöst, wenn die Dokumente geplant sind. */
    const { owner: rawOwner, _ref: _fileName, _refs: _fileNames, ...rawData } = (isObject(raw.data) ? raw.data : {}) as Record<string, unknown>;
    const inPlan = planned.get(ids[i]!.id);
    const already = inPlan === undefined ? undefined : entities[inPlan]!.data;
    const speaks: Speaks = { before: already === undefined ? before : after, after, sure: sureLang, unsure: (key) => unsure.add(`${str(raw.ref) || i + 1}: ${fieldName([key])}`) };
    const data = liftLanguages((key) => fieldOf(entityKinds, key), isObject(raw.data) ? refsIn(withPlaces(rawData), (r) => resolveRef(r), (missing, path) => warnings.push(t('cogitaData.import.entryFieldMissing', { entry: str(raw.ref) || i + 1, field: fieldName(path), why: missingWhy(missing) })), modeAt) : {}, already ?? existing?.data, speaks);
    const { id, isNew, marks, alias } = ids[i]!;
    if (rawOwner !== undefined) owners.set(id, rawOwner);
    /* Zwei Zeilen, ein Eintrag (derselbe Name zweimal, zusammengeführte): einer — die Zeile mit dem eigenen Namen gilt, die anderen füllen nur Leeres. */
    const at = planned.get(id);
    if (at !== undefined) {
      const was = entities[at]!;
      const next = alias === true ? fillEmpty(was.data, data) : primary.has(id) ? { ...was.data, ...data } : fillEmpty(data, was.data);
      if (alias !== true) primary.add(id);
      entities[at] = { ...was, kinds: [...was.kinds, ...entityKinds.filter((k) => !was.kinds.includes(k))], data: next, ...(marks === undefined ? {} : { marks: { ...(was.marks ?? {}), ...marks } }) };
      return;
    }
    planned.set(id, entities.length);
    if (alias !== true) primary.add(id);
    /*
      2026-10-25 — EIN EINTRAG, DEN ES SCHON GIBT, WIRD ERGÄNZT, NICHT ERSETZT: was das Dokument nennt,
      gilt; was es nicht nennt, bleibt; `null` entfernt ein Feld. So kann eine Korrektur (von der eigenen
      KI oder von Hand) nur die Felder nennen, die sie ändert — und die Vorschau zeigt jede Änderung einzeln.
      Seine Rodzaje bleiben, die des Dokuments kommen dazu.
    */
    const had = isNew ? undefined : lib.entity(id);
    const start = alias === true ? fillEmpty(had?.data ?? {}, data) : had === undefined ? data : { ...had.data, ...data };
    const startKinds = had === undefined ? entityKinds : [...had.kinds, ...entityKinds.filter((k) => !had.kinds.includes(k))];
    entities.push({ id, kinds: startKinds, data: start, isNew, ...(marks === undefined ? {} : { marks }) });
  });

  if (unsure.size > 0) warnings.push(t('cogitaData.import.languageUnsure', { count: unsure.size, list: listedNames([...unsure]) }));
  /* `null` heisst: dieses Feld entfernen (erst jetzt, nachdem alle Zeilen eines Eintrags beisammen sind). */
  entities.forEach((e, i) => {
    if (Object.values(e.data).some((v) => v === null)) entities[i] = { ...e, data: Object.fromEntries(Object.entries(e.data).filter(([, v]) => v !== null)) };
  });

  /* Dokumente: Vorlagen, Wiederholungen, Abläufe, … */
  const docs: ImportPlan['docs'] = [];
  const docLists: [DocKind, unknown][] = [
    /* 2026-12-20 — the kits before all: a graphic, a question, a slide names them. */
    /* 2026-12-22 (KITS, K17) — `{ "take": "electronics" }` puts a copy of the app's original into the world (once; `benchKitCheck.ts`). */
    ['kit', takeKits(doc.kits, lib.docs('kit').map((e) => e.data as Record<string, unknown>), warnings)],
    /* 2026-11-26 — zuerst die Grafiken: ein Schritt nennt sie beim Namen ("drawing": "@atom"). */
    ['graphic', doc.graphics],
    ['template', doc.templates], ['revision', doc.revisions], ['flow', format === FLOW_FORMAT ? [doc.flow] : doc.flows],
    ['look', doc.looks], ['rules', doc.rules], ['values', doc.values], ['collection', doc.collections], ['view', doc.views], ['settings', doc.settings],
    ['addform', doc.forms],
    /* 2026-10-25 (Wywód) — nach den Widokach: ein Wejście nennt seinen Widok auch beim Namen. */
    ['anchor', doc.anchors],
    /* 2026-11-02 — Nagrody: Punkte, Serie, Tagesziel, Stufen, Abzeichen (`rewards.ts`). */
    ['reward', doc.rewards],
    /* Abgeschafft (2026-12-20): von "paths" zählen nur Zeilen mit "remove"; der Rest wird mit einer Warnung übergangen. */
    ['qpath', doc.paths],
    /* 2026-11-22 (Homer) — zuletzt: eine Einheit nennt Erzählungen und Fragen beim Namen. */
    ['unit', doc.units],
    /* 2026-12-11 (Schichten) — zuerst die Medien, dann Odcinki und Arkusze (sie nennen Medien, Fragen, Türme), zuletzt Zajęcia (sie nennen alles). */
    ['media', doc.media], ['episode', doc.episodes], ['worksheet', doc.worksheets],
    /* 2026-12-13 (Arbeitsräume, P3) — "workspaces" ist ein anderer Name für "worksheets" (derselbe Doc `worksheet`; der Export schreibt "worksheets"). */
    ['worksheet', doc.workspaces],
    ['classsession', doc.classSessions],
    /* 2026-12-27 — boards last: they name entries and each other. */
    ['board', Array.isArray(doc.boards) ? doc.boards.map(boardRow) : doc.boards]
  ];
  type Incoming = { kind: DocKind; raw: Record<string, unknown>; r: string | null; at: number; lastingRef?: string; id?: string; isNew?: boolean; byName?: true };
  const incoming: Incoming[] = [];
  const docRemoveRows: { kind: DocKind; raw: Record<string, unknown> }[] = [];
  let retiredPaths = 0;
  let retiredExplores = 0;
  for (const [kind, list] of docLists) {
    for (const raw of Array.isArray(list) ? list : isObject(list) ? [list] : []) {
      if (!isObject(raw)) continue;
      if (raw.remove === true) { docRemoveRows.push({ kind, raw }); continue; }
      if (kind === 'qpath') { retiredPaths += 1; continue; }
      /* 2026-12-26 — the former placement test: such a step goes in and out as it is, the app passes over it; one note for all of them. */
      if (kind === 'flow' && isObject(raw.graph) && Array.isArray(raw.graph.nodes) && raw.graph.nodes.some((n) => isObject(n) && n.type === 'explore')) retiredExplores += 1;
      const r = ref(raw.ref ?? raw.id);
      incoming.push({ kind, raw, r, at: incoming.length, ...(r !== null && lasting(r) ? { lastingRef: r.toLowerCase() } : {}) });
    }
  }
  if (retiredPaths > 0) warnings.push(t('cogitaData.import.pathsRetired', { count: retiredPaths }));
  if (retiredExplores > 0) warnings.push(t('cogitaData.import.exploreRetired', { count: retiredExplores }));
  /*
    2026-10-25 — WELCHES DOKUMENT GEMEINT IST, in zwei Durchgängen. Zuerst nimmt jedes eingehende
    Dokument, was es BEIM NAMEN nennt: eine Kennung, einen Namen aus diesem Dokument (je Art von
    Dokument), einen bleibenden Namen (mit „/") eines früheren Imports. Erst danach werden Vorlagen und
    Formulare ohne solchen Treffer an Namen UND Rodzajen erkannt — nur ein vorhandenes, das noch keiner
    nahm und (für ein Dokument mit bleibendem Namen) selbst keinen trägt, und nur, wenn es genau eines
    gibt. So nimmt eine gleichnamige Kopie im Dokument nie das Original, und ein Name wird nie doppelt.
  */
  /* 2026-11-05 (Prompt 23, C2) — ein unbekannter Wert in „Sposób pytania" fiele still auf die Vorgabe: der Import sagt es. */
  for (const d of incoming) {
    if (d.kind !== 'revision' || !isObject(d.raw.graph) || !Array.isArray(d.raw.graph.nodes)) continue;
    for (const n of d.raw.graph.nodes) {
      if (!isObject(n) || n.type !== 'strategy' || !isObject(n.config)) continue;
      const c = n.config;
      if (c.mode !== undefined && !(MODES as readonly unknown[]).includes(c.mode)) warnings.push(t('cogitaData.import.revisionMode', { name: str(d.raw.name) || d.r || '—', value: String(c.mode), list: MODES.join(', ') }));
      if (c.pick !== undefined && !(PICKS as readonly unknown[]).includes(c.pick)) warnings.push(t('cogitaData.import.revisionPick', { name: str(d.raw.name) || d.r || '—', value: String(c.pick), list: PICKS.join(', ') }));
    }
  }
  const claimed = new Set<string>();
  for (const d of incoming) {
    const own = docRefsOf(d.kind);
    if (d.r === null) continue;
    if (own.has(refKey(d.r))) {
      warnings.push(t('cogitaData.import.docTwice', { doc: DOC_LABEL[d.kind], name: d.r }));
      Object.assign(d, { id: own.get(refKey(d.r))!, isNew: false });
      continue;
    }
    const exists = lib.docs(d.kind).find((e) => e.id === d.r);
    /* 2026-12-20 — a kit keeps the name it was given, also a short one (scenes in questions call it by it). */
    const had = exists ?? (d.lastingRef !== undefined ? lib.byImportRef(d.lastingRef, d.kind) : d.kind === 'kit' ? lib.docs('kit').find((e) => lib.isOwn(e.id) && str(e.data.ref).toLowerCase() === d.r!.toLowerCase()) : undefined);
    if (had !== undefined && !claimed.has(had.id)) {
      claimed.add(had.id);
      own.set(refKey(d.r), had.id);
      if (d.lastingRef !== undefined) noteOwner(had.data, d.r);
      Object.assign(d, { id: had.id, isNew: false });
    }
  }
  for (const d of incoming) {
    if (d.id !== undefined) continue;
    const own = docRefsOf(d.kind);
    if (d.r !== null && own.has(refKey(d.r))) {
      warnings.push(t('cogitaData.import.docTwice', { doc: DOC_LABEL[d.kind], name: d.r }));
      Object.assign(d, { id: own.get(refKey(d.r))!, isNew: false });
      continue;
    }
    if ((d.kind === 'template' || d.kind === 'addform') && str(d.raw.name) !== '') {
      const want = docKindsOf(d.kind, d.raw, (k) => kindId(k) ?? k);
      const same = lib.docs(d.kind).filter((e) => lib.isOwn(e.id) && !claimed.has(e.id)
        && (d.lastingRef === undefined || !hasLastingName(e.data))
        && str(e.data.name).toLowerCase() === str(d.raw.name).toLowerCase() && docKindsOf(d.kind, e.data, (k) => k) === want);
      if (same.length === 1) {
        claimed.add(same[0]!.id);
        if (d.r !== null) own.set(refKey(d.r), same[0]!.id);
        Object.assign(d, { id: same[0]!.id, isNew: false, byName: true });
        continue;
      }
    }
    const id = mint(`d:${d.kind}:${d.at}`);
    if (d.r !== null) own.set(refKey(d.r), id);
    Object.assign(d, { id, isNew: true });
  }
  const docRef = (r: string): string | null => {
    for (const m of docRefs.values()) { const hit = m.get(refKey(r)); if (hit !== undefined) return hit; }
    return null;
  };
  /* Worauf ein Dokument zeigt: der Raum, den der Schlüssel nennt; dann Rodzaje und Einträge, Dokumente (aus diesem Import oder schon in der Baza), bleibende Namen, Schlüssel. */
  const resolveDocRef = (r: string, path: readonly string[]): string | null => {
    const prefer = PREFER[path[path.length - 1] ?? ''];
    const preferred = prefer === undefined ? undefined : docRefsOf(prefer).get(refKey(r)) ?? (lasting(r) ? lib.namedAnywhere(r, prefer)?.id : undefined);
    return preferred ?? refs.get(refKey(r)) ?? docRef(r) ?? (lib.entity(r) !== undefined || lib.kind(r) !== undefined || DOC_KINDS.some((k) => lib.docs(k).some((e) => e.id === r)) ? r : null)
      ?? (lasting(r) ? (lib.namedAnywhere(r, 'entity') ?? lib.namedAnywhere(r, 'kind') ?? lib.namedAnywhere(r))?.id ?? null : null) ?? lib.resolveDeclared(r) ?? null;
  };
  const docModeAt = (path: readonly string[]): RefMode => (FREE_TEXT.has(path[path.length - 1] ?? '') ? 'none' : 'all');
  for (const d of incoming) {
    const { kind, raw, lastingRef, byName } = d;
    const id = d.id!;
    const isNew = d.isNew!;
    /* 2026-12-25 (package 2) — names are given by "ref" only: a "_ref" / "_refs" the file writes itself never replaces the stored ones (`keepNames`). */
    const { ref: _ref, id: _id, _ref: _fileName, _refs: _fileNames, ...plain } = raw;
    /* 2026-12-26 — where a world comes from and whose addition it is, a file only tells (`worlds/settingsFile.ts`). */
    const rest = kind === 'settings' ? settingsIn(lib, plain, warnings, mint) : plain;
    const label = docTitle(kind, rest);
    let data: Record<string, unknown>;
    if (kind === 'anchor') {
      /* Ein Wejście löst seinen Eintrag, seinen Widok und sein Werk selbst auf — jedes in seinem eigenen Raum. */
      data = planAnchor(lib, rest, {
        entity: (r) => { const hit = refs.get(refKey(r)); const at = hit === undefined ? undefined : planned.get(hit); return at === undefined ? null : { id: entities[at]!.id, kinds: entities[at]!.kinds }; },
        view: (r) => docRefsOf('view').get(refKey(r)) ?? null,
        planned: docs
      }, warnings);
    } else if (kind === 'kit') {
      /* 2026-12-20 — a kit is taken as it is (its words are expressions, "@" in them is text); what is wrong with it says `kitImportWarnings`. */
      data = { ...rest, ...(d.r === null ? {} : { ref: d.r }) };
    } else if (kind === 'board') {
      /* 2026-12-27 — merged, not replaced (`mergeBoard`); what points nowhere stays as "@name" and stops the import (`boardCheck.ts`). */
      const { proposed: _waits, ...file } = refsIn(rest, resolveDocRef, () => 'keep', (path) => (BOARD_REFS.has([...path].reverse().find((p) => !/^\d+$/.test(p)) ?? '') ? 'all' : 'none'));
      const had = isNew ? undefined : docs.find((x) => x.id === id && x.kind === kind)?.data ?? lib.docs('board').find((x) => x.id === id)?.data;
      data = mergeBoard(had === undefined ? undefined : plainData(had), file);
    } else if (LAYER_DOC_KINDS.includes(kind)) {
      /* 2026-12-11 (Schichten, D37) — ein Verweis ins Leere bleibt als "@name" stehen: die Prüfung nennt ihn (layer.linkGone), und der Zapis geht nicht. */
      data = refsIn(withPlaces(rest), resolveDocRef, () => 'keep', docModeAt);
      if (kind === 'media') data = mediaIn(isNew ? undefined : lib.docs('media').find((x) => x.id === id)?.data, data);
    } else {
      /* 2026-12-18 — a reference in settings.mapHints that names nothing is reported with its exact path below (`rgHints.ts` hintRefs), not here. */
      data = refsIn(withPlaces(rest), resolveDocRef, (missing, path) => (kind === 'flow' && path.includes('config') && STEP_MEDIA_REF.has(path[path.length - 1] ?? '') ? 'keep'
        : kind === 'settings' && path[0] === 'mapHints' ? undefined
        : warnings.push(t('cogitaData.import.docFieldMissing', { label, path: path.filter((p) => !/^\d+$/.test(p)).join('.') || '—', why: missingWhy(missing) }))), docModeAt);
    }
    if (kind === 'template') {
      const t = readTemplate(id, data);
      data = { ...data, kinds: t.kinds.map((k) => kindId(k) ?? k), graph: graphJson(t.graph), tests: t.tests.length === 0 ? undefined : t.tests, asks: t.asks.length === 0 ? undefined : t.asks };
    }
    /* 2026-10-30 — der alte Knoten „Najpierw podstawy" kommt als die allgemeinen Schritte an, die dasselbe tun (in einem Ablauf: ein „Warunek"). */
    if (kind === 'revision') data = { ...data, graph: graphJson(migrateRevision(readGraph(data.graph))) };
    if (kind === 'flow' && isObject(data.graph)) data = { ...data, graph: graphJson(migratePrerequisites(readGraph(data.graph, true))) };
    /* 2026-11-02 — Nagrody in der Gestalt, die `readRewards` liest: was fehlt, aus der eingebauten Regel. */
    if (kind === 'reward') data = rewardsData(readRewards(data));
    if (kind === 'addform') {
      /* Ein Rodzaj darf auch beim Namen stehen; einer aus demselben Dokument hat schon seine neue Kennung. */
      const kindOf = (k: string) => (kinds.some((x) => x.id === k) ? k : kindId(k));
      data = addFormDoc(readAddForm(id, { ...data, graph: mapFormRefs(data.graph, kindOf, (e) => e) }));
    }
    if (kind === 'view') {
      /* 2026-10-25 — eine Achse als Spalte („#axis:@rodzaj") wie jeder andere Rodzaj im Dokument. */
      const axis = (c: unknown): unknown => {
        if (typeof c !== 'string' || !c.startsWith(`${AXIS_COLUMN}@`)) return c;
        const target = resolveDocRef(c.slice(AXIS_COLUMN.length + 1), ['kind']);
        if (target === null) { warnings.push(t('cogitaData.import.axisNowhere', { label, axis: c.slice(AXIS_COLUMN.length) })); return undefined; }
        return `${AXIS_COLUMN}${target}`;
      };
      const columns = Array.isArray(data.columns) ? data.columns.map(axis).filter((c) => c !== undefined) : data.columns;
      const sort = isObject(data.sort) && typeof data.sort.key === 'string' ? { ...data.sort, key: axis(data.sort.key) ?? data.sort.key } : data.sort;
      /* 2026-10-22 (Schritt 9) — ein Widok in der alten Gestalt (Art und Filter) kommt als Schritte an. */
      data = viewJson(readView({ ...data, columns, sort }));
    }
    /* Der bleibende Name zuletzt — die Gestalten oben (Widok, Formularz) kennen ihn nicht. */
    if (lastingRef !== undefined) data = { ...data, _ref: lastingRef, ...ownerMark };
    if (kind === 'settings') {
      /* 2026-12-04 (Mitgewusst) — "implied" nur mit bekannten Schlüsseln, begrenzt; Gewichte der Kanten begrenzt; Kanten ins Leere gemeldet. */
      const plannedIds = new Set(entities.map((e) => e.id));
      data = impliedSettingsIn(rest, data, (x) => plannedIds.has(x) || lib.entity(x) !== undefined, warnings);
      /* 2026-12-17 — "mapHints" (the regions view, `worldmap/regions/rgHints.ts`): kept as it is, unknown keys named. */
      for (const pr of mapHintsProblems(rest.mapHints)) warnings.push(pr.kind === 'notObject' ? t('cogitaData.import.mapHints.notObject') : pr.kind === 'badValue' ? t('cogitaData.import.mapHints.badValue', { key: pr.key, where: pr.where, value: pr.value }) : t('cogitaData.import.mapHints.unknownKey', { key: pr.key, where: pr.where }));
      /* 2026-12-18 — "@name" in mapHints that names nothing (at any depth, with its path); a wrong kind is said by `rgImport.ts` after the plan. */
      for (const hr of hintRefs(rest.mapHints)) if (hr.ref.startsWith('@') && !isCross(hr.ref) && resolveDocRef(hr.ref.slice(1), [hr.path.slice(hr.path.lastIndexOf('.') + 1).replace(/\[\d+\]$/, '')]) === null) warnings.push(t('cogitaMapView.check.unknownRef', { ref: hr.ref, path: hr.path, want: t(`cogitaMapView.want.${hr.want}`) }));
      /* 2026-12-18 — the world model's keys (`worldmap/model/settings.ts`): ranks, helpers, figures. All optional; every problem is named with its path (an unresolved "@name" is said above). */
      for (const pr of readModelSettings(rest).problems) warnings.push(t(`cogitaData.import.worldModel.${pr.code}`, { path: `settings.${pr.path}` }));
      const had = lib.settingsEntry();
      docs.push({ id: had?.id ?? id, kind, data: { ...(had?.data ?? {}), ...data }, isNew: had === undefined });
      continue;
    }
    if (byName === true) warnings.push(t('cogitaData.import.docReplaced', { doc: DOC_LABEL[kind], name: str(rest.name) }));
    const twice = docs.findIndex((x) => x.id === id && x.kind === kind);
    if (twice >= 0) docs[twice] = { ...docs[twice]!, data };
    else docs.push({ id, kind, data, isNew });
  }

  /*
    2026-12-11 (Schichten, D47) — DER BESITZER EINER GEBUNDENEN FRAGE: "@name" eines Odcinek / Arkusz / einer Zajęcia aus diesem Dokument,
    ein bleibender Name eines früheren Imports oder die Kennung eines Dokuments dieser Baza → seine Kennung. Was nicht aufgeht, bleibt
    stehen (die Prüfung sagt `layer.boundNoOwner`, der Zapis geht nicht); `null` nimmt den Besitzer ab.
  */
  for (const [id, raw] of owners) {
    const at = planned.get(id);
    if (at === undefined) continue;
    const e = entities[at]!;
    if (raw === null) { const { owner: _gone, ...without } = e.data; entities[at] = { ...e, data: without }; continue; }
    const r = ref(raw);
    let hit: string | undefined;
    for (const kind of r === null ? [] : OWNER_DOC_KINDS) {
      hit = docRefsOf(kind).get(refKey(r!)) ?? lib.docs(kind).find((d) => d.id === r)?.id ?? (lasting(r!) ? lib.byImportRef(r!.toLowerCase(), kind)?.id : undefined);
      if (hit !== undefined) break;
    }
    entities[at] = { ...e, data: { ...e.data, owner: hit ?? str(raw) } };
  }

  /*
    2026-11-03 — LÖSCHEN: `{"ref": "<kennung>" | "@bleibender/name", "remove": true}`. Nur was es in DIESER Baza gibt;
    was dasselbe Dokument zugleich ändert, wird nur gelöscht (die Änderung fällt weg, mit Warnung). Was darauf zeigt,
    rechnet `removalEffects` (Vorschau und Speichern).
  */
  const removals: ImportRemoval[] = [];
  const removing = new Set<string>();
  const label = (raw: Record<string, unknown>) => str(raw.ref) || str(raw.id) || '—';
  for (const raw of removeRows) {
    const r = ref(raw.ref ?? raw.id);
    const byName = r !== null && lasting(r) ? lib.byImportRef(r.toLowerCase(), 'entity')?.id : undefined;
    const hit = r === null ? undefined : lib.entity(r) ?? (byName === undefined ? undefined : lib.entity(byName));
    if (r === null || hit === undefined) { warnings.push(t('cogitaData.import.removeNoEntry', { name: label(raw) })); continue; }
    if (!lib.isOwn(hit.id)) { warnings.push(t('cogitaData.import.removeForeignEntry', { name: lib.label(hit) })); continue; }
    if (removing.has(hit.id)) continue;
    removing.add(hit.id);
    removals.push({ id: hit.id, target: 'entity', title: lib.label(hit) || hit.id });
  }
  for (const { kind, raw } of docRemoveRows) {
    const r = ref(raw.ref ?? raw.id);
    const hit = r === null ? undefined : lib.docs(kind).find((d) => d.id === r) ?? (lasting(r) ? lib.byImportRef(r.toLowerCase(), kind) : undefined);
    if (r === null || hit === undefined) { if (kind !== 'qpath') warnings.push(t('cogitaData.import.removeNoDoc', { doc: DOC_LABEL[kind], name: label(raw) })); continue; }
    if (!lib.isOwn(hit.id)) { warnings.push(t('cogitaData.import.removeForeignDoc', { doc: DOC_LABEL[kind], name: str(hit.data.name) || hit.id })); continue; }
    if (removing.has(hit.id)) continue;
    removing.add(hit.id);
    removals.push({ id: hit.id, target: 'doc', kind, title: docTitle(kind, hit.data) });
  }
  for (const list of [entities, docs] as const) {
    for (let at = list.length - 1; at >= 0; at -= 1) {
      const one = list[at]!;
      if (!removing.has(one.id)) continue;
      warnings.push(t('cogitaData.import.changedAndRemoved', { name: removals.find((x) => x.id === one.id)?.title ?? one.id }));
      list.splice(at, 1);
    }
  }

  /* 2026-11-22 (A2) — „part": was dieses Dokument anlegt oder ändert, gehört zu diesem Teil; „wholeWorld": der Rest geht. */
  from('wholeWorld');
  const whole = wholeWorldOf(lib, doc, format, { entities, docs, removals }, warnings);
  for (const r of whole.removals) { removing.add(r.id); removals.push(r); }
  if (whole.part !== '') {
    entities.forEach((e, i) => { entities[i] = { ...e, marks: { ...(e.marks ?? {}), _part: whole.part } }; });
    docs.forEach((d, i) => { if (d.kind !== 'settings') docs[i] = { ...d, data: { ...d.data, _part: whole.part } }; });
  }

  /* 2026-11-22 (I6) — Uwagi erledigen: "feedback": [{id, state, note}] (`feedbackImport.ts`) — im selben Zapis, nach dem Teil (eine Uwaga gehört keinem). */
  const resolved = feedbackResolutions(lib, doc, format === COURSE_FORMAT);
  docs.push(...resolved.docs);
  from('feedback');
  warnings.push(...resolved.warnings);
  /* 2026-12-10 — "state": "remove": die Uwaga geht im selben Zapis; offene Uwagi an Geändertem/Gelöschtem, die die Datei nicht nennt: Warnung. */
  for (const r of resolved.removals) if (!removing.has(r.id)) { removing.add(r.id); removals.push(r); }
  /* 2026-12-25 (package 2) — how many texts point at each removal (the UI's `pointedBy`): a whole-world one then starts unticked. */
  if (opts.pointedBy !== undefined && removals.length > 0) {
    const counts = opts.pointedBy(removals.map((r) => r.id));
    removals.forEach((r, i) => { const n = counts.get(r.id) ?? 0; if (n > 0) removals[i] = { ...r, texts: n }; });
  }
  if (format === COURSE_FORMAT) warnings.push(...feedbackLeftOpen(lib, new Set([...removing, ...entities.filter((e) => !e.isNew && changedData(lib.entry(e.id)?.data, e.data)).map((e) => e.id)]), resolved.named));

  /* 2026-10-25 — fremde Namen: ein anderes Dokument hat diese Einträge angelegt. */
  from('names');
  for (const [owner, names] of foreign) {
    warnings.push(t('cogitaData.import.namesOwned', { count: names.length, owner, example: names[0] ?? '' }));
  }

  /* 2026-10-25 (Wywód) — Einträge einer Struktur, die kein Baum zeigt: in einem Kreis — oder nach oben auf sich selbst oder ins Leere. */
  const loose = unrootedOf(lib, { kinds, entities });
  from('structure');
  if (loose.circle.length > 0) {
    warnings.push(t('cogitaData.import.circle', { list: listedNames(loose.circle) }));
  }
  if (loose.dangling.length > 0) {
    warnings.push(t('cogitaData.import.dangling', { list: listedNames(loose.dangling) }));
  }
  /* 2026-11-04 — die Ścieżka jedes Ablaufs: ein Anfang, ein Ende, keine Sackgassen (`flowCheck.ts`; ohne Anfang oder Ende geht der Zapis nicht). */
  from('flow');
  warnings.push(...flowWarnings(lib, docs, entities, noCardReason(lib, { kinds, entities, docs })));
  from('unit');
  warnings.push(...unitIssues(lib, docs, entities).map((p) => (p.error ? t('cogitaData.import.unitError', { text: p.text }) : p.text)));
  /* 2026-11-03 — der Krajobraz: Kreise in der Reihenfolge des Lernens, unbekannte Achsen, keine Reihenfolge (`landscapeImport.ts`). */
  from('landscape');
  warnings.push(...landscapeImportWarnings(lib, { kinds, entities, docs }));
  /* 2026-12-18 — „Sprawdzenie widoku": why something would not appear in the regions view (`worldmap/regions/rgChecks.ts`). */
  from('mapView');
  warnings.push(...mapViewImportWarnings(lib, { kinds, entities, docs }));
  /* 2026-11-03 — die Generatoren: übersetzen ihre Ausdrücke, gelingen Proben (mit den Einträgen nach dem Import)? */
  from('generator');
  warnings.push(...generatorImportWarnings(lib, { kinds, entities, docs }));
  /* 2026-11-22 (Homer-Einheit) — Lektüre-Fragen: Werk und Stelle, Zeilen, Rollen, Bereiche, Tags je Zeilen (`reading/readingImport.ts`). */
  from('reading');
  warnings.push(...readingImportWarnings({ entities }));
  /* 2026-11-05 (Prompt 23, A6) — die Folien: alte Zitate „Cytat (…):“, handgeschriebene „Przypisy“, „kliknij dalej“, Zitate ohne „> — Autor“, [@…] in Fragen. */
  from('slides');
  warnings.push(...slideImportWarnings(lib, { kinds, entities }));
  /* 2026-12-26 — places in the texts (`[[Kock|map:…]]`): coordinates nobody can read, an entry that does not exist or has no coordinates. */
  from('places');
  warnings.push(...placeImportWarnings(lib, { entities, docs }));
  /* 2026-11-05 (Prompt 23, D3) — die Rysunki do poruszania: unbekannte Namen in Ausdrücken, eine Lösung, die ihr Ziel verfehlt. */
  /* 2026-12-20 — the kits themselves: words that do not compile, kinds that come twice, names that belong to a kit of the app. */
  from('kits');
  warnings.push(...kitImportWarnings(docs, lib.docs('kit').filter((e) => !docs.some((d) => d.id === e.id)).map((e) => e.data as Record<string, unknown>)));
  /* 2026-12-22 (KITS, K10) — the kits of the bench read as a bench reads them; worksheets that use a lab (what blocks: `importProblems`). */
  from('bench');
  warnings.push(...benchImportCheck(lib, { docs, entities }).warnings);
  from('interactive');
  warnings.push(...interactiveImportWarnings({ entities, docs, graphic: (ref) => lib.namedGraphic(ref, false), kit: (name) => lib.kit(name) }));
  /* 2026-12-10 — the pictures of questions (`questionDrawingCheck.ts`): broken JSON, option pictures, layout like a slide, the answer shown as text. */
  from('questionDrawing');
  warnings.push(...questionDrawingImportWarnings({ entities, docs, kit: (name) => lib.kit(name) }));
  /* 2026-12-06 — die Lage der Rysunki auf Folien (`drawingLayoutImport.ts`): Texte übereinander, über den Rand, zu viel Bedienung fürs Telefon, langer Text. */
  from('drawingLayout');
  warnings.push(...drawingLayoutImportWarnings(lib, { entities, docs }));
  /* 2026-11-05 (Prompt 24) — Verweise in andere Bazy: angenommen; hier nur ein "@@…" in einem Verweisfeld ohne "external": true (der Rest nach dem Öffnen jener Bazy, `crossCheckFor`). */
  from('cross');
  warnings.push(...crossImportWarnings(lib, { kinds, entities, docs }));
  /* 2026-12-04 (Mitgewusst) — Kanten der Ustawienia, die einen Kreis schlössen; Schalter je Frage; was erst mit "implied" wirkt. */
  from('implied');
  warnings.push(...impliedImportWarnings(lib, { kinds, entities, docs }));
  /* 2026-12-06 (Fassungen) — Gruppen mit einer Fassung, mit verschiedenen Themen, verschiedenem "core" / "evidence" / "alwaysAsk". */
  from('variants');
  warnings.push(...variantImportWarnings(lib, { kinds, entities }));
  /* 2026-12-24 (guardians order §5) — "covers": a target that is not a question, a question covering itself, circles (A → B → … → A). */
  from('covers');
  warnings.push(...coversImportWarnings(lib, { kinds, entities }));
  /* 2026-12-27 — boards, their cards and issues (`boards/boardCheck.ts`; what stops the import: `importProblems`). */
  from('boards');
  warnings.push(...checkBoards(lib, { kinds, entities, docs, removals }).warnings, ...tryDrawings(lib, { kinds, entities, docs, removals }));
  /* 2026-12-26 — the teacher's notes at a wrong place, where they would be lost or everybody would see them (`lesson/teacherNotes.ts`). */
  from('notes');
  warnings.push(...misplacedNotes(doc));
  /* 2026-12-06 — die Karte einer Frage ("map", `ui/geo/mapSpec.ts`): was nicht stimmt, je Frage höchstens fünf Sätze. */
  from('questionMap');
  for (const e of entities) {
    if (!e.kinds.includes('question') || e.data.map === undefined) continue;
    for (const w of readMap(e.data.map).warnings.slice(0, 5)) warnings.push(t('cogitaData.import.questionMap', { name: str(e.data.prompt).slice(0, 60) || e.id, warning: w }));
  }
  /* 2026-12-07, 2026-12-21 — die Faktoren einer Frage ("time", "difficulty", `rules.ts` `readFactor`): keine Zahl > 0 — übergangen; ausserhalb 0,2–10 — begrenzt. */
  from('factors');
  for (const e of entities) {
    if (!e.kinds.includes('question')) continue;
    for (const key of ['time', 'difficulty'] as const) {
      const raw = e.data[key];
      if (raw === undefined || raw === null || raw === '') continue;
      const name = str(e.data.prompt).slice(0, 60) || e.id;
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.replace(',', '.')) : Number.NaN;
      if (!Number.isFinite(n) || n <= 0) warnings.push(t('cogitaData.import.questionFactor', { name, key, value: JSON.stringify(raw) }));
      else if (n < FACTOR_MIN || n > FACTOR_MAX) warnings.push(t('cogitaData.import.questionFactorClamped', { name, key, value: String(n), used: String(readFactor(n) ?? 1) }));
    }
  }
  /*
    2026-11-22 (guide-good-world §1.3, I7) — ANDERE STUFEN DER EROBERUNG (z. B. 3 → 2): klar gesagt, und was das für die Lernenden
    heisst (`levelsChange.ts`: Stufen werden aus den Durchgängen gerechnet — was die neuen Regeln geben, geht nie verloren).
  */
  /*
    2026-12-11 (Schichten, D31) — DER STEMPEL BEIM VERFASSEN: ein neues oder geändertes Odcinek, Arkusz, Zajęcia bekommt `_authored` (Gruppen
    und Türme, wie sie nach diesem Zapis sind); ein unverändertes behält seinen — so meldet `layer.baseChanged` eine Änderung der Basis
    auch dann, wenn dieselbe Datei sie bringt.
  */
  const authoredKinds: readonly DocKind[] = OWNER_DOC_KINDS;
  const toStamp: { id: string; kind: OwnerKind; data: Record<string, unknown> }[] = [];
  docs.forEach((d, i) => {
    if (!authoredKinds.includes(d.kind)) return;
    const before = d.isNew ? undefined : lib.docs(d.kind).find((x) => x.id === d.id)?.data;
    if (before !== undefined && !changedData(before, d.data)) { if (before._authored !== undefined) docs[i] = { ...d, data: { ...d.data, _authored: before._authored } }; return; }
    toStamp.push({ id: d.id, kind: d.kind as OwnerKind, data: d.data });
  });
  if (toStamp.length > 0) {
    const stamps = stampsFor(lib, { entities, docs, removals }, toStamp);
    docs.forEach((d, i) => { const s = stamps.get(d.id); if (s !== undefined && toStamp.some((x) => x.id === d.id)) docs[i] = { ...d, data: { ...d.data, _authored: s } }; });
  }

  const settingsPlanned = docs.find((d) => d.kind === 'settings');
  const levelsChanged = settingsPlanned === undefined ? null : levelsChange(lib.settings().levelsSetup, readLevelsSetup(settingsPlanned.data.levelsSetup));
  const levelsSaid = levelsChanged === null ? null : levelsChangeWords(levelsChanged, t);
  from('levels');
  if (levelsSaid !== null) warnings.push(levelsSaid.learners);

  const lines = [
    /* 2026-11-22 (A2) — zuerst, unübersehbar: was die ganze Welt löscht. */
    whole.line,
    resolved.line,
    levelsSaid?.line ?? '',
    kinds.length === 0 ? '' : t('cogitaData.import.summaryKinds', { fresh: kinds.filter((k) => k.isNew).length, changed: kinds.filter((k) => !k.isNew).length }),
    entities.length === 0 ? '' : t('cogitaData.import.summaryEntries', { fresh: entities.filter((e) => e.isNew).length, changed: entities.filter((e) => !e.isNew).length }),
    ...DOC_KINDS.map((k) => {
      const n = docs.filter((d) => d.kind === k);
      return n.length === 0 ? '' : t('cogitaData.import.summaryDocs', { doc: DOC_LABEL[k], fresh: n.filter((d) => d.isNew).length, changed: n.filter((d) => !d.isNew).length });
    }),
    removals.length === 0 ? '' : t('cogitaData.import.summaryRemove', { count: removals.length }),
    /* 2026-11-20 (adaptive Abläufe) — je Frage eines Ablaufs, was sie verzweigt: Tags, teilweise, zweiter Versuch, Nachhilfe. */
    ...docs.filter((d) => d.kind === 'flow').flatMap((d) => {
      const authored = readFlow(d.id, d.data, { authored: true });
      const named = (id: string) => { const n = authored.graph.nodes.find((x) => x.id === id); const of = str(n?.config.of); const e = entities.find((x) => x.id === of); return str(n?.config.title) || (e === undefined ? (lib.entity(of) === undefined ? id : lib.label(lib.entity(of)!)) : str(e.data.prompt).slice(0, 60) || id); };
      return branchSummaries(authored.graph).map((s) => t('cogitaData.import.branchLine', { flow: authored.name, step: named(s.step), what: branchWords(s) }));
    })
  ].filter(Boolean);
  /* 2026-12-26 — and why: a name that is not there, a kind nobody knows, a list under a wrong word. */
  if (lines.length === 0) return { error: [t('cogitaData.import.nothingToImport'), ...new Set(warnings)].slice(0, 6).join(' ') };
  return { kinds, entities, docs, lines, warnings, warningMarks, ...(removals.length === 0 ? {} : { removals }) };
}

/**
 * 2026-10-25 (Wywód) — EIN WEJŚCIE AUS DEM DOKUMENT, aus seinen rohen Werten aufgelöst (nicht im
 * allgemeinen Durchgang, damit jeder Wert in seinem eigenen Raum gesucht wird):
 * <code>
 *   entry   ein Eintrag DIESER Baza (aus dem Dokument, eine Kennung, ein bleibender Name) — kein Werk, keine Person der Bibliothek
 *   view    ein Widok: aus dem Dokument, eine Kennung, ein bleibender Name — oder sein Name, mit oder ohne „@"
 *   work    ein Werk der Bibliothek: eine Kennung oder ein Schlüssel einer ERKLÄRTEN Quelle (Więcej → Ustawienia → Źródła)
 * </code>
 * Was fehlt, wird genannt; gespeichert wird die Gestalt aus `anchors.ts`.
 */
function planAnchor(
  lib: CogitaLibrary, raw: Record<string, unknown>,
  ctx: { entity: (r: string) => { id: string; kinds: readonly string[] } | null; view: (r: string) => string | null; planned: ImportPlan['docs'] },
  warnings: string[]
): Record<string, unknown> {
  const name = str(raw.name) || t('cogitaData.import.anchorDefault');
  const bare = (v: unknown) => str(v).replace(/^@/, '');
  /* Der Eintrag: aus dem Dokument, sonst einer, den es schon gibt. */
  let entry = bare(raw.entry);
  if (entry !== '') {
    /* Auch ein Schlüssel — meist ein Werk, und das wird unten als „nicht aus dieser Baza" genannt. */
    const known = lib.entity(entry) !== undefined ? entry : lasting(entry) ? lib.byImportRef(entry, 'entity')?.id : lib.resolveDeclared(entry);
    const existing = known === undefined ? undefined : lib.entity(known);
    const found = ctx.entity(entry) ?? (existing === undefined ? null : { id: existing.id, kinds: existing.kinds });
    if (found === null) { warnings.push(t('cogitaData.import.anchorNoEntry', { name, entry: str(raw.entry) })); entry = ''; }
    else if (found.kinds.some((k) => lib.isForeignKind(k))) { warnings.push(t('cogitaData.import.anchorForeignEntry', { name, entry: str(raw.entry) })); entry = ''; }
    else entry = found.id;
  }
  /* Der Widok: aus dem Dokument, eine Kennung, ein bleibender Name, sein Name. */
  let view = bare(raw.view);
  if (view !== '') {
    const wanted = view.toLowerCase();
    const found = ctx.view(view) ?? (lib.docs('view').some((e) => e.id === view) ? view : null) ?? (lasting(view) ? lib.byImportRef(view, 'view')?.id ?? null : null)
      ?? ctx.planned.find((d) => d.kind === 'view' && str(d.data.name).toLowerCase() === wanted)?.id
      ?? lib.docs('view').find((e) => str(e.data.name).toLowerCase() === wanted)?.id ?? null;
    if (found === null) warnings.push(t('cogitaData.import.anchorNoView', { name, view: str(raw.view) }));
    view = found ?? '';
  }
  /* Das Werk: aus einer Bibliothek, die diese Baza nennt. */
  let work = bare(raw.work);
  if (work !== '') {
    const found = lib.entity(work) !== undefined ? work : lib.resolveDeclared(work) ?? null;
    const target = found === null ? undefined : lib.entity(found);
    if (found === null) { warnings.push(t('cogitaData.import.anchorNoWork', { name, work: str(raw.work) })); work = ''; }
    else if (target !== undefined && !target.kinds.includes('work')) { warnings.push(t('cogitaData.import.anchorNotWork', { name, work: str(raw.work) })); work = ''; }
    else work = found;
  }
  if (work === '') warnings.push(t('cogitaData.import.anchorWithoutWork', { name }));
  return anchorData(readAnchor('', { ...raw, entry, view, work }));
}

/**
 * Was ein `@name` an einer Stelle ist (2026-10-25): `all` — ein Verweis, auch mit „/" (ein Verweisfeld,
 * der Verweis einer Zelle, die Gestalt eines Dokuments); `short` — nur ein Name ohne „/" ist ein Verweis,
 * „@autor/rok" bleibt Text (die übrigen Felder eines Eintrags, wie bisher); `none` — freier Text (Name,
 * Suche, Hinweis eines Dokuments), nichts wird aufgelöst.
 */
type RefMode = 'all' | 'short' | 'none';

/**
 * `@name` in den Daten zu Kennungen — in Werten, Listen und den Hüllen unsicherer Werte; was nicht
 * aufgeht, fällt weg (mit Hinweis). Wo was ein Verweis ist, sagt `modeAt`; `resolve` bekommt den Weg
 * der Schlüssel dorthin (der letzte sagt, welche Art gemeint ist).
 */
function refsIn(
  data: Record<string, unknown>, resolve: (ref: string, path: readonly string[]) => string | null,
  missing: (ref: string, path: readonly string[]) => unknown, modeAt: (path: readonly string[]) => RefMode
): Record<string, unknown> {
  const walk = (v: unknown, path: readonly string[]): unknown => {
    if (typeof v === 'string' && /^@[A-Za-z0-9_.:/-]{1,120}$/.test(v)) {
      const name = v.slice(1);
      const mode = modeAt(path);
      if (mode === 'none' || (mode === 'short' && lasting(name))) return v;
      const id = resolve(name, path);
      if (id !== null) return id;
      /* 2026-12-11 — `keep`: der Wert bleibt, wie er steht (die Schichten melden ihn selbst, `layerChecks.ts`). */
      if (missing(name, path) === 'keep') return v;
      return undefined;
    }
    if (Array.isArray(v)) return v.map((x) => walk(x, path)).filter((x) => x !== undefined);
    if (isObject(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, [...path, k])]).filter(([, x]) => x !== undefined));
    return v;
  };
  return walk(data, []) as Record<string, unknown>;
}

/** Die geplanten Einträge über dem, was schon in der Baza steht — für die Vorschau und die Prüfung der Struktur. */
function plannedSource(lib: CogitaLibrary, plan: Pick<ImportPlan, 'kinds' | 'entities'>): { look: Lookup; src: StructureSource; planned: Map<string, Entity>; structured: Entity[] } {
  const planned = new Map(plan.entities.map((e) => [e.id, { id: e.id, kinds: e.kinds, data: e.data } as Entity]));
  const kindDefs = new Map(plan.kinds.map((k) => [k.id, k.def]));
  const look: Lookup = { kind: (id) => kindDefs.get(id) ?? lib.kind(id), entity: (id) => planned.get(id) ?? lib.entity(id) };
  const structured = [...planned.values()].filter((e) => isStructured(e, look));
  /* Wer auf wen zeigt — die geplanten Einträge statt ihrer alten Fassung, dazu, was schon dasteht; erst, wenn jemand fragt. */
  const memo: { map: Map<string, Set<string>> | null } = { map: null };
  const pointing = (id: string): ReadonlySet<string> => {
    if (memo.map === null) {
      const map = new Map<string, Set<string>>();
      for (const e of [...planned.values(), ...lib.entities().filter((x) => !planned.has(x.id))]) {
        for (const f of fieldsOf(e, look)) {
          if (f.type !== 'ref') continue;
          for (const v of valuesOf(e, f)) if (typeof v.value === 'string') { const set = map.get(v.value) ?? new Set<string>(); set.add(e.id); map.set(v.value, set); }
        }
      }
      memo.map = map;
    }
    return memo.map.get(id) ?? new Set();
  };
  return { look, src: { entity: (id) => look.entity(id), look, pointing }, planned, structured };
}

/**
 * 2026-10-25 (Wywód) — WAS KEIN BAUM ZEIGT, unter den geplanten Einträgen einer Struktur:
 * <code>
 *   circle    über ihnen (Schritt um Schritt nach oben) kommt kein Eintrag ohne Oberen — ein Kreis („A unter B, B unter A") oder etwas unter einem Kreis
 *   dangling  ihr Feld nach oben nennt nur sich selbst oder einen Eintrag, den es nicht gibt: im Baum ein Anfang, doch ein Widok mit „Feld leer" als Anfang (wie „Wywód") zeigt sie nicht
 * </code>
 * Gibt ihre Etiketten.
 */
function unrootedOf(lib: CogitaLibrary, plan: Pick<ImportPlan, 'kinds' | 'entities'>, cap = 20000): { circle: string[]; dangling: string[] } {
  const { look, src, structured } = plannedSource(lib, plan);
  if (structured.length === 0) return { circle: [], dangling: [] };
  const parents = new Map<string, string[]>();
  const up = (id: string): string[] => { let p = parents.get(id); if (p === undefined) { p = parentsOf(id, src); parents.set(id, p); } return p; };
  const seen = new Set(structured.map((e) => e.id));
  let layer = [...seen];
  while (layer.length > 0) {
    if (seen.size > cap) return { circle: [], dangling: [] };
    const next: string[] = [];
    for (const id of layer) for (const p of up(id)) if (!seen.has(p)) { seen.add(p); next.push(p); }
    layer = next;
  }
  const reached = new Set([...seen].filter((id) => up(id).length === 0));
  let down = [...reached];
  while (down.length > 0) {
    const next: string[] = [];
    for (const id of down) for (const c of childrenOf(id, src)) if (seen.has(c.id) && !reached.has(c.id)) { reached.add(c.id); next.push(c.id); }
    down = next;
  }
  const declaresUp = (e: Entity): boolean => structureFields(e, look).some((f) => f.structure === 'up' && valuesOf(e, f).some((v) => typeof v.value === 'string' && v.value !== ''));
  return {
    circle: structured.filter((e) => !reached.has(e.id)).map((e) => labelOf(e, look)),
    dangling: structured.filter((e) => up(e.id).length === 0 && declaresUp(e)).map((e) => labelOf(e, look))
  };
}

/**
 * 2026-10-25 (Wywód) — WAS EIN IMPORT ALS STRUKTUR ERGIBT, bevor etwas gespeichert ist: die Bäume
 * über den Strukturfeldern (mit dem, was schon in der Baza steht), jede Zeile mit ihrer Stelle im
 * Werk und einem Zeichen — „+" neu, „~" geändert —, und die Wejścia z Biblioteki. Höchstens `max` Zeilen.
 */
export function structurePreview(lib: CogitaLibrary, plan: ImportPlan, max = 80, changed?: ReadonlySet<string>): string[] {
  /* 2026-11-03 — `changed`: was sich wirklich ändert (die Durchsicht weiss es) — sonst trüge jedes Bestehende im Dokument ein „~“. */
  const isNew = new Map(plan.entities.filter((e) => e.isNew || changed === undefined || changed.has(e.id)).map((e) => [e.id, e.isNew]));
  const { look, src, structured } = plannedSource(lib, plan);
  const out: string[] = [];
  if (structured.length > 0) {
    const roots = new Set<string>();
    for (const e of structured) for (const r of parentsOf(e.id, src).length === 0 ? [e.id] : rootsAbove(e.id, src)) roots.add(r);
    const line = (id: string, depth: number) => {
      const e = look.entity(id);
      if (e === undefined) return;
      const mark = isNew.get(id) === true ? '+' : isNew.has(id) ? '~' : ' ';
      const place = placeOf(e, src);
      out.push(`${mark} ${'  '.repeat(depth)}${labelOf(e, look).slice(0, 110)}${place !== null && place.locator !== '' ? `  [${place.locator}]` : ''}`);
    };
    const walk = (n: StructNode, depth: number) => {
      if (out.length >= max) return;
      line(n.id, depth);
      for (const c of n.children) walk(c, depth + 1);
    };
    out.push(t('cogitaData.import.preview.structure'));
    for (const r of roots) walk(structureTree(r, src, { label: (e) => labelOf(e, look) }, { nodes: max }).root, 0);
    if (out.length >= max) out.push(t('cogitaData.import.preview.more'));
  }
  const anchors = plan.docs.filter((d) => d.kind === 'anchor').map((d) => readAnchor(d.id, d.data));
  if (anchors.length > 0) {
    out.push(t('cogitaData.import.preview.anchors'));
    for (const a of anchors) {
      const work = lib.entity(a.work);
      const entry = a.entry === '' ? undefined : look.entity(a.entry);
      out.push(`  ${t('cogitaData.import.quoted', { name: a.name })} — ${work === undefined ? t('cogitaData.import.preview.workMissing') : labelOf(work, look).slice(0, 80)}, ${a.locator === '' ? t('cogitaData.import.preview.wholeWork') : a.locator}${entry === undefined ? '' : ` → ${labelOf(entry, look).slice(0, 80)}`}`);
    }
  }
  return out;
}

/**
 * 2026-11-03 — EIN IMPORT, DER NICHT GEHT, SAGT WARUM: jede Zeile ein Element und sein Feld. Gespeichert ist nichts.
 */
export class ImportBlocked extends Error {
  constructor(readonly problems: readonly string[], lead = t('cogitaData.import.blockedLead')) {
    super([lead, ...problems].join('\n'));
  }
}

/**
 * 2026-11-11 — wie lang der Hinweis einer Möglichkeit sein darf, bevor der Import warnt. 2026-11-22 (guide-good-world §1.6): 100
 * Zeichen (vorher 120), und der Name einer Möglichkeit — der Name der Linie auf der Weltkarte — höchstens 32.
 */
export const HINT_MAX = 100;
export const OPTION_LABEL_MAX = 32;

/* 2026-11-22 (I2) — auch für die Kontrolle der Welt (`worldChecks.ts`): je Meldung der Ablauf (und der Schritt, wo bekannt). */
/* 2026-12-28 — `noCard` (`generatorImport.ts` `noCardReason`): with it every step that asks a question without a card is named; without it nobody tries the cards. */
export function flowIssues(lib: CogitaLibrary, docs: ImportPlan['docs'], entities: ImportPlan['entities'] = [], noCard?: (id: string) => string | null): { level: 'error' | 'warning'; text: string; flow?: string; step?: string }[] {
  /*
    2026-12-10 (Fizyka, Bericht Punkt 7) — DER NAME AUS DEM DOKUMENT: ein Eintrag, den der Import mitbringt, heisst in den Warnungen
    so, wie er NACH dem Zapis heissen wird (seine neuen Daten mit dem Muster seiner Art — eine Frage mit ihrem neuen "prompt"), nicht
    nach dem gespeicherten alten Text; ohne bekanntes Muster (eine neue Art): "prompt", sonst der erste Text. Sonst: gespeichert.
  */
  /* 2026-12-26 — looked up by id, not searched for each step (a world of 10 000 entries: 6 s became 1). */
  const plannedEntry = new Map(entities.map((e) => [e.id, e] as const));
  const planTitle = (id: string): string | undefined => {
    const p = plannedEntry.get(id);
    if (p === undefined) return undefined;
    if (p.kinds.some((k) => lib.kinds.some((x) => x.id === k && x.label !== ''))) {
      const text = lib.label({ id: p.id, kinds: p.kinds, data: p.data });
      if (text !== '') return text;
    }
    if (str(p.data.prompt) !== '') return str(p.data.prompt).slice(0, 80);
    for (const [k, v] of Object.entries(p.data)) if (!k.startsWith('_') && k !== 'form' && typeof v === 'string' && v.trim() !== '') return v.trim().slice(0, 80);
    return undefined;
  };
  const label = (id: string) => { const planned = planTitle(id); if (planned !== undefined) return planned; const e = lib.entity(id); return e === undefined ? id : lib.label(e); };
  /*
    2026-11-04 (Prompt 13) — die Abstecher: gegen alle Abläufe nach dem Zapis (die des Dokuments ersetzen die der Baza). Eine
    andere Erzählung, die es nicht gibt: Warnung; ein Kreis A → B → A: blockiert, beide beim Namen (einmal je Kreis).
  */
  const planned = docs.filter((d) => d.kind === 'flow').map((d) => readFlow(d.id, d.data));
  const all = [...planned, ...lib.docs('flow').filter((e) => !planned.some((f) => f.id === e.id)).map((e) => readFlow(e.id, e.data))];
  const resolve = (ref: string): string | null => {
    const r = ref.trim();
    if (all.some((f) => f.id === r)) return r;
    const name = r.startsWith('@') ? r.slice(1) : r;
    return all.find((f) => f.ref !== undefined && f.ref.toLowerCase() === name.toLowerCase())?.id ?? lib.byImportRef(name, 'flow')?.id ?? null;
  };
  const said = new Set<string>();
  /*
    2026-12-13 (Geschichten, P4) — DIE ABLÄUFE EINES ODCINEK (gebunden oder "use": "episode"): ihre eigenen Prüfungen (`layers/storyChecks.ts`)
    melden Unerreichbares; Modi, Einheit und „Nachhilfe neben dem Thema / wiederholt den Hauptweg" gelten für Pfade eines Turms — eine
    Reaktion der Geschichte darf eine Folie wiederholen und von einer Gestalt gesprochen sein.
  */
  const plannedEpisodes = docs.filter((d) => d.kind === 'episode');
  const episodeDocs = [...plannedEpisodes, ...lib.docs('episode').filter((e) => !plannedEpisodes.some((p) => p.id === e.id))];
  const bindings = episodeBindings(episodeDocs, [...docs.filter((d) => d.kind === 'flow'), ...lib.docs('flow').filter((e) => !planned.some((f) => f.id === e.id))], (name) => lib.byImportRef(name, 'flow')?.id);
  /* 2026-11-06 — ein Sechseck mit inneren Wegen (`mountain.ts`): Einträge aus dem Plan und der Baza, beim Kennung oder @Namen. */
  const entityOf = (ref: string): string | null => {
    const r = ref.trim();
    if (r === '') return null;
    if (plannedEntry.has(r) || lib.entity(r) !== undefined) return r;
    const name = r.startsWith('@') ? r.slice(1).toLowerCase() : null;
    if (name === null) return null;
    return entities.find((e) => typeof e.marks?._ref === 'string' && e.marks._ref.toLowerCase() === name)?.id ?? lib.byImportRef(name, 'entity')?.id ?? null;
  };
  const refsOf = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]).flatMap((x) => {
    const r = typeof x === 'string' ? x : typeof x === 'object' && x !== null && typeof (x as { value?: unknown }).value === 'string' ? (x as { value: string }).value : '';
    const id = entityOf(r);
    return id === null ? [] : [id];
  });
  const mountain: MountainContext = {
    flow: (ref) => { const id = resolve(ref); return id === null ? undefined : all.find((f) => f.id === id); },
    entity: entityOf,
    question: (id) => {
      const planned = plannedEntry.get(id);
      const kinds = planned?.kinds ?? lib.entity(id)?.kinds ?? [];
      if (!kinds.includes('question')) return null;
      const data = planned?.data ?? lib.entry(id)?.data ?? {};
      return { about: refsOf(data.about), explain: refsOf(data.explain) };
    },
    label
  };
  /* 2026-11-22 (I4) — der Wert "use" eines Eintrags (aus dem Plan oder der Baza; Kennung oder @name). */
  const useOf = (ref: string): unknown => { const id = entityOf(ref); return id === null ? undefined : (plannedEntry.get(id)?.data ?? lib.entry(id)?.data ?? {}).use; };
  /*
    2026-11-22 (I3) — EINE FRAGE, DIE IRGENDWO VORHERSAGE IST UND ANDERSWO ZÄHLT: so zählt die Vorhersage doch (dieselbe Karte) —
    eine Vorhersage braucht ihre eigene Frage, die Prüfung des Verstehens eine andere. Einmal je Frage, nur wenn der Plan beteiligt ist.
  */
  const plannedIds = new Set(planned.map((f) => f.id));
  const predicted = new Map<string, Set<string>>();
  const counted = new Map<string, Set<string>>();
  for (const f of all) for (const n of f.graph.nodes) {
    if (n.type !== 'question') continue;
    const q = str(n.config.of) || str(n.config.card);
    if (q === '') continue;
    const id = entityOf(q) ?? q;
    const into = isPredict(n) ? predicted : counted;
    into.set(id, new Set([...(into.get(id) ?? []), f.id]));
  }
  const predictWarnings = [...predicted].flatMap(([q, where]) => {
    const also = counted.get(q);
    if (also === undefined || ![...where, ...also].some((f) => plannedIds.has(f))) return [];
    const names = (ids: ReadonlySet<string>) => [...ids].map((f) => all.find((x) => x.id === f)?.name ?? f).join(', ');
    return [{ level: 'warning' as const, text: t('cogitaData.modes.predictCounted', { question: label(q), predicted: names(where), counted: names(also) }) }];
  });
  /*
    2026-12-28 — A STEP THAT ASKS A QUESTION WITHOUT A CARD (no "correct", an unfinished answer, a generator without a draw): the learner
    reads „Tego pytania tu nie ma." and the story goes on as if the answer were right. Every such step by its flow, its id and its question —
    predictions, lessons and episodes too, and the steps of stories the plan does not carry when it changes the question they ask.
  */
  const cardless = noCard === undefined ? [] : all.flatMap((f) => f.graph.nodes.flatMap((n) => {
    if (n.type !== 'question') return [];
    const q = entityOf(str(n.config.of) || str(n.config.card));
    if (q === null || (!plannedIds.has(f.id) && !plannedEntry.has(q))) return [];
    const why = noCard(q);
    return why === null ? [] : [{ level: 'warning' as const, flow: f.id, step: n.id, text: t('cogitaData.import.flowIssue', { name: f.name, text: t('cogitaData.import.stepNoCard', { step: n.id, question: label(q), why }) }) }];
  }));
  return [...docs.filter((d) => d.kind === 'flow').flatMap((d) => {
    const flow = readFlow(d.id, d.data);
    const episodic = isEpisodeFlow(bindings, d.id);
    /* 2026-12-26 (guide-good-world 1.7) — a lesson is a story played with a teacher: no rule for the paths of towers holds for it. */
    const free = episodic || flow.use === 'lesson';
    const detours = detourProblems(flow, all, resolve).filter((p) => { if (p.step !== undefined) return true; if (said.has(p.text)) return false; said.add(p.text); return true; });
    /* 2026-11-11 — "hint" einer Möglichkeit: eine kurze Zeile (über HINT_MAX Zeichen: Warnung); 2026-11-22 — ihr Name höchstens OPTION_LABEL_MAX. */
    const hints = flow.graph.nodes.filter((n) => n.type === 'choice').flatMap((n) => (Array.isArray(n.config.options) ? n.config.options : []).flatMap((o) => {
      const h = isObject(o) && typeof o.hint === 'string' ? o.hint.trim() : '';
      const name = isObject(o) ? str(o.label) : '';
      return [
        ...(h.length > HINT_MAX ? [{ level: 'warning' as const, text: t('cogitaData.import.hintLong', { label: name, count: h.length, max: HINT_MAX }), step: n.id }] : []),
        /* 2026-12-13 (Geschichten) — die Möglichkeiten eines Odcinek-Ablaufs sind nie Linien der Karte: ihre Länge ist frei. */
        ...(name.length > OPTION_LABEL_MAX && !free ? [{ level: 'warning' as const, text: t('cogitaData.import.labelLong', { label: name, count: name.length, max: OPTION_LABEL_MAX }), step: n.id }] : [])
      ];
    }));
    /* 2026-11-20 (adaptive Abläufe) — die Nachhilfe: Tags ohne Weg, Wege zu fehlenden Tags, kein Rückweg, mehr als zwei Versuche, Folien neben dem Thema. */
    const dataOf = (id: string): Readonly<Record<string, unknown>> | null => plannedEntry.get(id)?.data ?? lib.entry(id)?.data ?? null;
    const isQuestion = (id: string): boolean => (plannedEntry.get(id)?.kinds ?? lib.entity(id)?.kinds ?? []).includes('question');
    const authored = readFlow(d.id, d.data, { authored: true });
    const stepLabel = (id: string) => { const n = flow.graph.nodes.find((x) => x.id === id); const of = str(n?.config.of); return str(n?.config.title) || (of === '' ? id : label(of)); };
    const adaptive = adaptiveProblems(authored.graph, flow.graph, checkContext(dataOf, isQuestion)).filter((p) => !free || (p.key !== 'offTopic' && p.key !== 'repeatsMain')).map((p) => ({ level: 'warning' as const, text: t(`cogitaData.adaptive.${p.key}`, { ...p.params, step: stepLabel(p.step), ...(p.params.slide === undefined ? {} : { slide: label(String(p.params.slide)) }) }) }));
    /* 2026-11-22 (I4) — die Modi: ein unbekannter Wert "use" oder "is", ein Zweig, in den kein Modus kommt, ein Modus, in dem nichts bleibt. */
    const branchName = (step: string, exit: string): string => {
      const n = flow.graph.nodes.find((x) => x.id === step);
      const list = n === undefined ? [] : Array.isArray(n.config.options) ? n.config.options : Array.isArray(n.config.chapters) ? n.config.chapters : [];
      const one: unknown = list[Number(exit.slice(1))];
      return (isObject(one) ? str(one.label) || str(one.title) : str(one)) || exit;
    };
    const modes = (episodic ? [] : modeProblems(flow.graph, flow.start, useOf)).filter((p) => !free || p.key === 'useUnknown' || p.key === 'modeUnknown').map((p) => ({ level: 'warning' as const, ...(p.step === undefined ? {} : { step: p.step }), text: t(`cogitaData.modes.${p.key}`, {
      step: p.step === undefined ? '' : stepLabel(p.step), value: p.params.value ?? '',
      branch: p.step === undefined || p.params.exit === undefined ? '' : branchName(p.step, p.params.exit),
      mode: p.params.mode === undefined ? '' : t(`cogitaData.logic.mode.${p.params.mode}`)
    }) }));
    /* 2026-11-26 — für wen der Pfad ist ("use": self | lesson) und wie seine Folien kommen ("transition"): unbekannte Werte. */
    const rawUse = d.data.use;
    const rawTr = d.data.transition;
    const looks = [
      /* 2026-12-13 (Geschichten) — "use": "episode" ist der Ablauf eines Odcinek (`modeWords.ts` `isEpisodeUse`). */
      ...(rawUse !== undefined && rawUse !== null && rawUse !== '' && readUse(rawUse) === null && !isEpisodeUse(rawUse) ? [{ level: 'warning' as const, text: t('cogitaData.import.flowUseUnknown', { value: String(rawUse) }) }] : []),
      ...(rawTr !== undefined && rawTr !== null && rawTr !== '' && readTransition(rawTr) === null ? [{ level: 'warning' as const, text: t('cogitaData.import.transitionUnknown', { value: String(rawTr), step: '—' }) }] : []),
      ...flow.graph.nodes.filter((n) => n.config.transition !== undefined && readTransition(n.config.transition) === null)
        .map((n) => ({ level: 'warning' as const, step: n.id, text: t('cogitaData.import.transitionUnknown', { value: String(n.config.transition), step: stepLabel(n.id) }) })),
      /* 2026-12-06 — where a step's drawing stands on a phone ("drawingAt": above | below). */
      ...flow.graph.nodes.filter((n) => n.config.drawingAt !== undefined && readDrawingAt(n.config.drawingAt) === null)
        .map((n) => ({ level: 'warning' as const, step: n.id, text: t('cogitaData.import.drawingAtUnknown', { value: String(n.config.drawingAt), step: stepLabel(n.id) }) })),
      /* 2026-12-28 — the line over the options of a choice ("ask": a text, false) and what waits behind them ("hideWork": true). */
      ...flow.graph.nodes.filter((n) => n.type === 'choice').flatMap((n) => [
        ...(n.config.ask === undefined || n.config.ask === null || n.config.ask === false || typeof n.config.ask === 'string' ? [] : ['askUnknown'] as const),
        ...(n.config.hideWork === undefined || n.config.hideWork === null || typeof n.config.hideWork === 'boolean' ? [] : ['hideWorkUnknown'] as const)
      ].map((key) => ({ level: 'warning' as const, step: n.id, text: t(`cogitaData.import.${key}`, { value: JSON.stringify(key === 'askUnknown' ? n.config.ask : n.config.hideWork), step: stepLabel(n.id) }) })))
    ];
    /* Ein Odcinek: was der Anfang nicht erreicht, sagt `story.unreachable` (must) — hier nicht noch einmal als Warnung. */
    const lost = episodic ? unreachedSteps(flow) : new Set<string>();
    const basic = flowProblems(flow, label, d.data).filter((p) => !(p.level === 'warning' && p.step !== undefined && lost.has(p.step)));
    return [...basic, ...detours, ...(free ? [] : mountainProblems(flow, mountain)), ...hints, ...adaptive, ...modes, ...looks].map((p) => {
      const step = (p as { step?: unknown }).step;
      return { level: p.level, text: t('cogitaData.import.flowIssue', { name: flow.name, text: p.text }), flow: d.id, ...(typeof step === 'string' && step !== '' ? { step } : {}) };
    });
  }), ...cardless, ...predictWarnings];
}
/** 2026-12-13 (Geschichten, P4) — die Schritte, zu denen vom Anfang über die Kanten kein Weg führt. */
function unreachedSteps(flow: ReturnType<typeof readFlow>): Set<string> {
  const seen = new Set<string>();
  const stack = flow.start === null ? [] : [flow.start];
  while (stack.length > 0) { const id = stack.pop()!; if (seen.has(id)) continue; seen.add(id); for (const e of flow.graph.edges) if (e.from === id) stack.push(e.to); }
  return new Set(flow.graph.nodes.map((n) => n.id).filter((id) => !seen.has(id)));
}

/**
 * 2026-11-22 (Homer) — DIE UNTERRICHTSEINHEITEN prüfen (`unit/unitModel.ts` `unitProblems`): Etapy mit Kennung, Erzählungen und Fragen,
 * die es nach dem Zapis gibt, ein Abschluss je Stunde, der Kern höchstens ~40 Minuten. Fehler blockieren.
 */
export function unitIssues(lib: CogitaLibrary, docs: ImportPlan['docs'], entities: ImportPlan['entities'] = []): { error: boolean; text: string }[] {
  const planned = docs.filter((d) => d.kind === 'unit');
  if (planned.length === 0) return [];
  const flows = new Set([...lib.docs('flow').map((e) => e.id), ...docs.filter((d) => d.kind === 'flow').map((d) => d.id)]);
  const has = { flow: (id: string) => flows.has(id), question: (id: string) => entities.some((e) => e.id === id) || lib.entity(id) !== undefined };
  return planned.flatMap((d) => unitProblems(d.data, has).map((p) => ({ error: p.error, text: t('cogitaData.import.unitIssue', { name: str(d.data.name) || '—', text: t(`cogitaData.import.unit.${p.key}`, p.vars) }) })));
}

/** 2026-11-04 — die Probleme der Ścieżka jedes Ablaufs eines Plans, beim Namen des Ablaufs und des Schrittes. */
const flowWarnings = (lib: CogitaLibrary, docs: ImportPlan['docs'], entities: ImportPlan['entities'], noCard: (id: string) => string | null): string[] => flowIssues(lib, docs, entities, noCard).map((p) => (p.level === 'error' ? t('cogitaData.import.flowError', { text: p.text }) : p.text));

/** Was ein Widok an Rodzajen nennt — nur, was dort sicher ein Rodzaj ist (Quelle, Gruppe, Achse). */
function viewKindRefs(data: Readonly<Record<string, unknown>>): { where: string; id: string }[] {
  const out: { where: string; id: string }[] = [];
  const steps = Array.isArray(data.steps) ? data.steps : [];
  steps.forEach((step, i) => {
    const kind = isObject(step) && isObject(step.config) ? step.config.kind : undefined;
    if (typeof kind === 'string' && kind !== '') out.push({ where: t('cogitaData.import.where.step', { n: i + 1 }), id: kind });
  });
  if (isObject(data.group) && typeof data.group.kind === 'string' && data.group.kind !== '') out.push({ where: t('cogitaData.import.where.group'), id: data.group.kind });
  for (const c of Array.isArray(data.columns) ? data.columns : []) {
    if (typeof c === 'string' && c.startsWith(AXIS_COLUMN)) out.push({ where: t('cogitaData.import.where.columns'), id: c.slice(AXIS_COLUMN.length) });
  }
  return out;
}

/**
 * 2026-11-03 — WORAUF DER ZAPIS ZEIGT, BEVOR ER GESCHIEHT. Gespeichert wird nie ein Verweis auf einen Rodzaj oder
 * Eintrag, den es danach nicht gäbe:
 * <code>
 *   ein Neues, das nicht mitgespeichert wird (in der Durchsicht abgewählt)        → blockiert, mit seinem Namen
 *   ein Rodzaj (Feld „to", Rodzaj eines Eintrags, Quelle/Gruppe/Achse eines Widok)  → blockiert, wenn es ihn nicht gibt
 *   ein Eintrag in einem Verweisfeld                                               → blockiert, wenn es ihn nicht gibt
 * </code>
 * Gezählt wird nur, was dieser Zapis NEU hineinschreibt; ein Verweis ins Leere, der schon vorher gespeichert war und
 * bleibt, steht als Hinweis da (`kept`). Ein Verweis, den diese Baza nicht kennen kann, weil eine erklärte Quelle noch
 * nicht geladen ist, wird nicht blockiert (`unchecked`).
 */
/** 2026-12-22 (KITS) — the static check of the bench kits, worksheets with `use` and drawings of one plan (`importCheck/benchKitCheck.ts`). */
function benchImportCheck(lib: CogitaLibrary, plan: Pick<ImportPlan, 'docs' | 'entities'>, titles?: ReadonlyMap<string, string>): { blocking: readonly string[]; warnings: readonly string[] } {
  const kits = plan.docs.filter((d) => d.kind === 'kit');
  if (kits.length === 0 && !plan.docs.some((d) => d.kind === 'worksheet' && typeof d.data.use === 'string') && lib.docs('kit').length === 0) return { blocking: [], warnings: [] };
  return benchKitProblems({
    kits: kits.map((d) => ({ id: d.id, data: d.data })),
    world: lib.docs('kit').filter((e) => !kits.some((d) => d.id === e.id)).map((e) => ({ id: e.id, data: e.data as Record<string, unknown> })),
    worksheets: plan.docs.filter((d) => d.kind === 'worksheet').map((d) => d.data),
    drawings: drawingsOf([
      ...plan.entities.map((e) => ({ title: titles?.get(e.id) || str(e.data.prompt) || str(e.data.name) || e.id, data: e.data })),
      ...plan.docs.filter((d) => d.kind === 'graphic').map((d) => ({ title: docTitle(d.kind, d.data), data: d.data }))
    ])
  });
}

export function importProblems(lib: CogitaLibrary, plan: ImportPlan, media?: LayerMedia): { blocked: string[]; kept: string[]; unchecked: number } {
  const blocked: string[] = [];
  const kept: string[] = [];
  let unchecked = 0;
  const unsaved = plan.unsaved ?? new Map<string, string>();
  const kinds = new Map(plan.kinds.map((k) => [k.id, k.def]));
  const planned = new Map(plan.entities.map((e) => [e.id, { id: e.id, kinds: e.kinds, data: e.data } as Entity]));
  const look: Lookup = { kind: (id) => kinds.get(id) ?? lib.kind(id), entity: (id) => planned.get(id) ?? lib.entity(id) };
  const sure = lib.sourcesLoaded();
  const kindKnown = (id: string) => isBaseKind(id) || kinds.has(id) || lib.kind(id) !== undefined;
  const entityKnown = (id: string) => planned.has(id) || lib.entity(id) !== undefined || lib.entry(id) !== undefined;
  const notChosen = (problem: string, name: string) => t('cogitaData.import.notChosen', { problem, name });
  /* Wer schon auf ein Abgewähltes zeigt (Element|Ziel) — die Suche unten nennt es nicht ein zweites Mal. */
  const reported = new Set<string>();
  /* Ein Ziel, das fehlt: was nicht mitgespeichert wird, beim Namen; sonst die Kennung. */
  const check = (owner: string, id: string, sort: 'rodzaj' | 'wpis', known: boolean, problem: string, wasBefore: boolean): void => {
    if (known) return;
    const name = unsaved.get(id);
    if (name !== undefined) { reported.add(`${owner}|${id}`); blocked.push(notChosen(problem, name)); return; }
    if (!sure) { unchecked += 1; return; }
    if (wasBefore) { kept.push(sort === 'rodzaj' ? t('cogitaData.import.missingBefore.kind', { problem, id }) : t('cogitaData.import.missingBefore.entry', { problem, id })); return; }
    blocked.push(sort === 'rodzaj' ? t('cogitaData.import.missing.kind', { problem, id }) : t('cogitaData.import.missing.entry', { problem, id }));
  };

  /* Was dieser Zapis an einem Bestehenden nicht anfasst (ein Feld, das bleibt, wie es war), prüft er nicht — er schreibt dort nichts Neues. */
  const untouched = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  for (const k of plan.kinds) {
    const before = lib.kind(k.id);
    for (const f of k.def.fields) {
      const old = before?.fields.find((x) => x.key === f.key);
      if (old !== undefined && untouched(old, f)) continue;
      const had = new Set(old?.to ?? []);
      for (const to of f.to ?? []) check(k.id, to, 'rodzaj', kindKnown(to), t('cogitaData.import.kindFieldTo', { kind: k.def.name, field: f.label }), had.has(to));
    }
  }
  for (const e of plan.entities) {
    const entity = planned.get(e.id)!;
    const before = lib.isOwn(e.id) ? lib.entity(e.id) : undefined;
    const title = t('cogitaData.import.entryTitle', { name: plan.titles?.get(e.id) || labelOf(entity, look) || e.id });
    for (const k of e.kinds) if (before?.kinds.includes(k) !== true) check(e.id, k, 'rodzaj', kindKnown(k), t('cogitaData.import.titleKind', { title }), false);
    for (const f of fieldsOf(entity, look)) {
      if (f.type !== 'ref') continue;
      if (before !== undefined && untouched(before.data[f.key], e.data[f.key])) continue;
      const had = new Set(before === undefined ? [] : valuesOf(before, f).map((v) => v.value).filter((v): v is string => typeof v === 'string'));
      for (const v of valuesOf(entity, f)) {
        /* 2026-11-05 (Prompt 24) — ein Verweis in eine andere Baza blockiert nie (geprüft wird er gegen jene: `worldsImport.ts`). */
        if (typeof v.value !== 'string' || v.value === '' || isCross(v.value)) continue;
        check(e.id, v.value, 'wpis', entityKnown(v.value), t('cogitaData.import.titleField', { title, field: f.label }), had.has(v.value));
      }
    }
  }
  /* 2026-11-04 — ein Ablauf ohne Anfang oder ohne Ende: kein Zapis (die Warnungen nennen die Schritte). */
  for (const p of flowIssues(lib, plan.docs, plan.entities)) if (p.level === 'error') blocked.push(p.text);
  /* 2026-11-22 (Homer) — eine Einheit, deren Etap ins Leere zeigt oder unlesbar ist: kein Zapis. */
  for (const p of unitIssues(lib, plan.docs, plan.entities)) if (p.error) blocked.push(p.text);
  /* 2026-12-11 (Schichten, D37) — dieselben Regeln wie die Kontrolle der Welt (`layerChecks.ts`): `must` blockiert, der Rest ist ein Hinweis. */
  for (const p of layerProblems(lib, plan, media)) (blocksImport(p) ? blocked : kept).push(p.message);
  /* 2026-12-22 (KITS) — a circle of kits, a sixth category, a fourth level, an unknown lab, a laboratory that changes how a kit works. */
  blocked.push(...benchImportCheck(lib, plan, plan.titles).blocking);
  /* 2026-12-26 — a "prerequisite": "down" that points into another world (`worldsImport.ts`): this world would say what the other needs. */
  blocked.push(...crossImportProblems(lib, plan));
  /* 2026-12-26 — a kind or template that lives in a source (the home of an addition), and a home that would name its addition (`worlds/homeChecks.ts`). */
  blocked.push(...homeImportProblems(lib, plan));
  /* 2026-12-27 — a board that points at a card, a board or an item that is not there. */
  blocked.push(...checkBoards(lib, plan).blocking);
  for (const d of plan.docs) {
    if (d.kind !== 'view') continue;
    const title = docTitle(d.kind, d.data);
    const before = lib.docs('view').find((x) => x.id === d.id);
    const had = new Set(before === undefined ? [] : viewKindRefs(before.data).map((r) => r.id));
    for (const r of viewKindRefs(d.data)) check(d.id, r.id, 'rodzaj', kindKnown(r.id), `${title}, ${r.where}`, had.has(r.id));
  }
  /* Was abgewählt ist, darf nirgends stehen — auch nicht an einer Stelle, die oben keiner prüft (Szablony, Powtórki, Zbiory …). */
  if (unsaved.size > 0) {
    const scan = (owner: string, value: unknown, where: string): void => {
      if (typeof value === 'string') {
        const name = unsaved.get(value);
        if (name === undefined || reported.has(`${owner}|${value}`)) return;
        reported.add(`${owner}|${value}`);
        blocked.push(notChosen(where, name));
        return;
      }
      if (Array.isArray(value)) { for (const x of value) scan(owner, x, where); return; }
      if (isObject(value)) for (const [key, x] of Object.entries(value)) if (!key.startsWith('_')) scan(owner, x, where);
    };
    for (const d of plan.docs) for (const [key, value] of Object.entries(d.data)) if (!key.startsWith('_')) scan(d.id, value, t('cogitaData.import.titleKey', { title: docTitle(d.kind, d.data), key }));
    for (const e of plan.entities) {
      const entity = planned.get(e.id)!;
      const fields = fieldsOf(entity, look);
      for (const [key, value] of Object.entries(e.data)) {
        if (key.startsWith('_')) continue;
        scan(e.id, value, t('cogitaData.import.entryField', { name: plan.titles?.get(e.id) || labelOf(entity, look) || e.id, field: fields.find((x) => x.key === key)?.label ?? key }));
      }
    }
  }
  return { blocked, kept, unchecked };
}

/**
 * 2026-11-03 — WAS EINE LÖSCHUNG MIT DEM MACHT, WAS DARAUF ZEIGT — gerechnet auf dem Stand NACH dem Zapis (was bleibt,
 * mit den Änderungen dieses Plans):
 * <code>
 *   Verweisfeld eines Eintrags   (wymaga, pole, about einer Frage, …) der Verweis wird herausgenommen — derselbe Zapis
 *                                schreibt den Eintrag; die Vorschau nennt jeden je Löschung
 *   Zbiór                        der gelöschte Eintrag fällt aus seiner Liste
 *   alles andere                 (ein Schritt eines Ablaufs, ein Widok, eine Powtórka, eine Vorlage, ein Wejście, eine
 *                                Zelle in einer Aussage …) blockiert: dort ein Stück herauszuschneiden, ändert, was es tut —
 *                                das Dokument ändert es selbst (im selben Import) oder löscht es mit, oder die Löschung wird
 *                                abgewählt
 * </code>
 * Rein; `withRemovals` wendet es auf einen Plan an.
 */
export function removalEffects(lib: CogitaLibrary, plan: Pick<ImportPlan, 'kinds' | 'entities' | 'docs'>, gone: ReadonlySet<string>, titles: ReadonlyMap<string, string> = new Map()): {
  readonly entities: ReadonlyMap<string, { readonly kinds: readonly string[]; readonly data: Record<string, unknown> }>;
  readonly docs: ReadonlyMap<string, { readonly kind: DocKind; readonly data: Record<string, unknown> }>;
  readonly blocked: string[];
  /** Je gelöschtem: wer seinen Verweis verliert („Etap 2 (Wymaga)"). */
  readonly unlinked: ReadonlyMap<string, string[]>;
  /** 2026-12-26 — per deleted thing: who points to it and blocks the deletion (a path that leads over a question). */
  readonly blockers: ReadonlyMap<string, string[]>;
} {
  const entities = new Map<string, { kinds: readonly string[]; data: Record<string, unknown> }>();
  const docs = new Map<string, { kind: DocKind; data: Record<string, unknown> }>();
  const blocked: string[] = [];
  const unlinked = new Map<string, string[]>();
  const blockers = new Map<string, string[]>();
  if (gone.size === 0) return { entities, docs, blocked, unlinked, blockers };
  const kinds = new Map(plan.kinds.map((k) => [k.id, k.def]));
  const look: Lookup = { kind: (id) => kinds.get(id) ?? lib.kind(id), entity: (id) => lib.entity(id) };
  const nameOf = (id: string) => titles.get(id) ?? (() => { const e = lib.entity(id); if (e !== undefined) return lib.label(e) || id; const d = DOC_KINDS.flatMap((k) => lib.docs(k)).find((x) => x.id === id); return d === undefined ? id : str(d.data.name) || id; })();
  const note = (target: string, who: string) => unlinked.set(target, [...(unlinked.get(target) ?? []), who]);
  const block = (target: string, who: string, text: string) => { blocked.push(text); blockers.set(target, [...new Set([...(blockers.get(target) ?? []), who])]); };
  /* Ein Wert, irgendwo darin, der auf ein Gelöschtes zeigt. */
  const hits = (v: unknown, out: Set<string>): void => {
    if (typeof v === 'string') { if (gone.has(v)) out.add(v); return; }
    if (Array.isArray(v)) { for (const x of v) hits(x, out); return; }
    if (isObject(v)) for (const [k, x] of Object.entries(v)) if (!k.startsWith('_')) hits(x, out);
  };
  const refValue = (one: unknown): unknown => (isObject(one) && 'value' in one ? one.value : one);

  /* Einträge nach dem Zapis: die eigenen, die bleiben, mit dem, was dieser Plan an ihnen ändert; dazu das Neue. */
  const after = new Map<string, Entity>();
  for (const e of lib.entities()) if (lib.isOwn(e.id) && !gone.has(e.id)) after.set(e.id, e);
  for (const e of plan.entities) if (!gone.has(e.id)) after.set(e.id, { id: e.id, kinds: e.kinds, data: e.data });
  for (const e of after.values()) {
    /* 2026-12-26 — nothing in it points at what goes: its fields and its label need not be worked out (10 000 entries, at every choice of the import page). */
    const any = new Set<string>();
    hits(e.data, any);
    if (any.size === 0) continue;
    const fields = fieldsOf(e, look);
    const title = titles.get(e.id) ?? (labelOf(e, look) || e.id);
    let data: Record<string, unknown> | null = null;
    for (const [key, value] of Object.entries(e.data)) {
      if (key.startsWith('_')) continue;
      const field = fields.find((x) => x.key === key);
      if (field?.type === 'ref') {
        const list = Array.isArray(value) ? value : [value];
        const kept = list.filter((one) => { const v = refValue(one); return !(typeof v === 'string' && gone.has(v)); });
        if (kept.length === list.length) continue;
        for (const one of list) { const v = refValue(one); if (typeof v === 'string' && gone.has(v)) note(v, `${title} (${field.label})`); }
        data ??= { ...e.data };
        if (kept.length === 0) delete data[key]; else data[key] = Array.isArray(value) ? kept : kept[0];
        continue;
      }
      const found = new Set<string>();
      hits(value, found);
      for (const g of found) block(g, title, t('cogitaData.import.removeBlockedField', { title, field: field?.label ?? key, target: nameOf(g) }));
    }
    if (data !== null) entities.set(e.id, { kinds: e.kinds, data });
  }

  /* Dokumente nach dem Zapis (ohne Zusammenführungen und Beiträge — die gehören zur Geschichte eines Eintrags). */
  const afterDocs = new Map<string, { kind: DocKind; data: Readonly<Record<string, unknown>> }>();
  /*
    2026-12-10 (Fizyka) — Uwagi auch im Plan nicht: eine Uwaga, die dieselbe Datei erledigt ("feedback": [{id, state: "done"}]),
    darf auf eine Frage zeigen, die dieselbe Datei löscht — die Uwaga bleibt mit ihrer Notiz, ihr Ziel fehlt dann (wie bei jeder
    gespeicherten Uwaga, deren Eintrag gelöscht wurde).
  */
  const historyKind = (k: DocKind) => k === 'merge' || k === 'contribution' || k === 'kind' || k === 'worldmap' || k === 'worldindex' || k === 'benchshow' || k === 'feedback' || k === 'proposal';
  for (const k of DOC_KINDS) {
    if (historyKind(k)) continue;
    for (const d of lib.docs(k)) if (lib.isOwn(d.id) && !gone.has(d.id)) afterDocs.set(d.id, { kind: k, data: d.data });
  }
  /* 2026-12-10 — eine Uwaga erkennt man auch an ihrer Form (worauf + Art), falls sie unter einer anderen Art ankommt. */
  const isFeedback = (d: { readonly kind: DocKind; readonly data: Readonly<Record<string, unknown>> }) => d.kind === 'feedback' || (isObject(d.data.target) && typeof d.data.category === 'string' && typeof d.data.state === 'string');
  for (const [id, d] of [...afterDocs]) if (isFeedback(d)) afterDocs.delete(id);
  for (const d of plan.docs) if (!gone.has(d.id) && !isFeedback(d)) afterDocs.set(d.id, { kind: d.kind, data: d.data });
  for (const [id, d] of afterDocs) {
    const title = docTitle(d.kind, d.data);
    if (d.kind === 'collection' && Array.isArray(d.data.list)) {
      const kept = d.data.list.filter((x) => !(typeof x === 'string' && gone.has(x)));
      if (kept.length !== d.data.list.length) {
        for (const x of d.data.list) if (typeof x === 'string' && gone.has(x)) note(x, title);
        docs.set(id, { kind: d.kind, data: { ...d.data, list: kept } });
      }
      const rest = new Set<string>();
      for (const [key, value] of Object.entries(d.data)) if (key !== 'list' && !key.startsWith('_')) hits(value, rest);
      for (const g of rest) block(g, title, t('cogitaData.import.removeBlockedDoc', { title, target: nameOf(g) }));
      continue;
    }
    /* 2026-12-27 — a card that goes leaves the boards it stands on (with its connections), a board its parents. */
    if (d.kind === 'board') {
      const data = boardWithout(d.data, gone);
      if (data === null) continue;
      const found = new Set<string>();
      hits(d.data, found);
      for (const g of found) note(g, title);
      docs.set(id, { kind: d.kind, data });
      continue;
    }
    for (const [key, value] of Object.entries(d.data)) {
      if (key.startsWith('_')) continue;
      const found = new Set<string>();
      hits(value, found);
      for (const g of found) block(g, title, t('cogitaData.import.removeBlockedDocKey', { title, key, target: nameOf(g) }));
    }
  }
  return { entities, docs, blocked, unlinked, blockers };
}

/**
 * 2026-11-03 — DER PLAN MIT SEINEN LÖSCHUNGEN ZU ENDE GERECHNET: jeder Eintrag, der einen Verweis auf ein Gelöschtes
 * verliert, und jeder Zbiór, aus dem es fällt, wird im selben Zapis geschrieben; was blockiert, steht in `blocked`.
 * Zweimal angewandt ändert es nichts mehr.
 */
export function withRemovals(lib: CogitaLibrary, plan: ImportPlan): { plan: ImportPlan; blocked: string[] } {
  const gone = new Set((plan.removals ?? []).map((r) => r.id));
  if (gone.size === 0) return { plan, blocked: [] };
  const fx = removalEffects(lib, plan, gone, plan.titles);
  const entities = plan.entities.map((e) => { const s = fx.entities.get(e.id); return s === undefined ? e : { ...e, data: s.data }; });
  for (const [id, s] of fx.entities) {
    if (entities.some((e) => e.id === id)) continue;
    entities.push({ id, kinds: [...s.kinds], data: s.data, isNew: false });
  }
  const docs = plan.docs.map((d) => { const s = fx.docs.get(d.id); return s === undefined ? d : { ...d, data: s.data }; });
  for (const [id, s] of fx.docs) if (!docs.some((d) => d.id === id)) docs.push({ id, kind: s.kind, data: s.data, isNew: false });
  return { plan: { ...plan, entities, docs }, blocked: fx.blocked };
}

/** In welcher Reihenfolge Dokumente einer Art nach den anderen kommen: was andere nennen, zuerst. */
const DOC_ORDER: Readonly<Record<DocKind, number>> = {
  collection: 0, graphic: 0, kit: 0, template: 1, addform: 1, look: 1, rules: 1, values: 1, settings: 1, reward: 1, kind: 1,
  view: 2, revision: 3, flow: 4, anchor: 5, qpath: 5, unit: 6, merge: 6, contribution: 6, worldmap: 7, worldindex: 7, benchshow: 7, feedback: 7,
  /* 2026-12-11 (Schichten) — Medien vor den Odcinki, Zajęcia zuletzt. */
  media: 0, episode: 6, worksheet: 6, classsession: 7, board: 7, proposal: 8
};

/**
 * DEN PLAN AUSFÜHREN — 2026-11-03: IN EINEM ZUG, ALLE ODER KEINER. Erst wird geprüft, worauf er zeigt
 * (`importProblems`): zeigt etwas ins Leere, geht nichts (`ImportBlocked`, je Element und Feld). Dann EIN Zapis, in der
 * Reihenfolge, in der eines auf dem anderen baut — neue Rodzaje (mit ihren bleibenden Namen), geänderte Rodzaje, neue
 * Einträge (mit ihren bleibenden Namen), geänderte Einträge, dann die Dokumente (Widoki nach dem, was sie nennen) —, den
 * der Dienst in einer Transaktion schreibt. Scheitert er, ist nichts gespeichert, und der Fehler sagt, woran es lag.
 * Danach entsteht die Abschrift für AI (MCP) gleich neu.
 */
/**
 * 2026-12-08 — WAS IN EINER ANDEREN BIBLIOTHEK MIT DIESEM IMPORT GEHT, in DERSELBEN Transaktion: ein Werk im Skryptorium,
 * dessen Marken auf Einträge zeigen, die dieser Import löscht (`work/linkedImport.ts`) — oder der Teil des Skryptorium eines
 * gemeinsamen Imports. `lines`: was es dort tat, für den Bericht; `store`: dessen Abschrift für AI wird danach neu.
 */
export interface AlsoSave {
  readonly prepare: (progress?: (done: number, total: number) => void) => Promise<PreparedSave>;
  readonly lines: readonly string[];
  readonly store: LibraryStore;
}

/** 2026-12-24 (MOTION-ORDER M6) — `stage(text, done, total)`: sealing and sending give their real count (the import button fills to it). */
export async function applyImport(lib: CogitaLibrary, planIn: ImportPlan, stage: (text: string, done?: number, total?: number) => void, also: readonly AlsoSave[] = [], media?: LayerMedia): Promise<{ lines: string[]; warnings: string[] }> {
  /* 2026-11-03 — Löschungen: was darauf zeigt, wird im selben Zapis mitgeschrieben — oder es blockiert. */
  const removed = withRemovals(lib, planIn);
  if (removed.blocked.length > 0) throw new ImportBlocked(removed.blocked, t('cogitaData.import.removalBlockedLead'));
  const plan = removed.plan;
  const gone = (plan.removals ?? []).map((r) => r.id);
  const checked = importProblems(lib, plan, media);
  if (checked.blocked.length > 0) throw new ImportBlocked(checked.blocked);
  const warnings = [...plan.warnings, ...checked.kept];
  if (checked.unchecked > 0) warnings.push(t('cogitaData.import.unchecked', { count: checked.unchecked }));

  const docs = plan.docs.map((d, i) => ({ d, i })).sort((a, b) => DOC_ORDER[a.d.kind] - DOC_ORDER[b.d.kind] || a.i - b.i).map((x) => x.d);
  const kindItem = (k: ImportPlan['kinds'][number]): BatchItem => ({ sort: 'kind', def: k.def, ...(k.marks === undefined ? {} : { marks: k.marks }) });
  /* 2026-12-27 — cards, issues and boards from a file wait for the author (`boards/proposal.ts`). */
  const planKind = new Map(plan.kinds.map((k) => [k.id, k.def]));
  const waits = (kinds: readonly string[]): boolean => kinds.some((k) => (planKind.get(k) ?? lib.kind(k))?.boards !== undefined);
  const entityItem = (e: ImportPlan['entities'][number]): BatchItem => ({ sort: 'entity', id: e.id, kinds: e.kinds, data: e.data, ...(e.marks === undefined ? {} : { marks: e.marks }), ...(waits(e.kinds) ? { proposal: true } : {}) });
  const items: BatchItem[] = [
    ...plan.kinds.filter((k) => k.isNew).map(kindItem),
    ...plan.kinds.filter((k) => !k.isNew).map(kindItem),
    ...plan.entities.filter((e) => e.isNew).map(entityItem),
    ...plan.entities.filter((e) => !e.isNew).map(entityItem),
    ...docs.map((d): BatchItem => ({ sort: 'doc', kind: d.kind, id: d.id, data: d.data, ...(d.kind === 'board' ? { proposal: true } : {}) }))
  ];
  if (items.length === 0 && gone.length === 0 && also.length === 0) return { lines: [t('cogitaData.import.nothingToSave')], warnings };

  /* Wie ein Element heisst — für einen Fehler des Dienstes, der nur Kennungen nennt. */
  const kindLook = new Map(plan.kinds.map((k) => [k.id, k.def]));
  const entityLook = new Map(plan.entities.map((e) => [e.id, { id: e.id, kinds: e.kinds, data: e.data } as Entity]));
  const look: Lookup = { kind: (id) => kindLook.get(id) ?? lib.kind(id), entity: (id) => entityLook.get(id) ?? lib.entity(id) };
  const nameOf = (id: string): string => {
    const k = kindLook.get(id);
    if (k !== undefined) return t('cogitaData.import.kindTitle', { name: k.name });
    const e = entityLook.get(id);
    if (e !== undefined) return t('cogitaData.import.entryTitle', { name: labelOf(e, look) || id });
    const d = plan.docs.find((x) => x.id === id);
    if (d !== undefined) return docTitle(d.kind, d.data);
    const r = plan.removals?.find((x) => x.id === id);
    return r === undefined ? id : t('cogitaData.import.toBeRemoved', { title: r.title });
  };

  stage(gone.length === 0 ? t('cogitaData.import.saving', { count: items.length }) : t('cogitaData.import.savingRemoving', { count: items.length, removed: gone.length }));
  try {
    const sealing = (done: number, total: number) => { if (done === total || done % 50 === 0) stage(t('cogitaData.import.sealing', { done, total }), done, total); };
    const sending = (done: number, total: number) => stage(t('cogitaData.import.sendingPart', { done, total }), done, total);
    if (also.length === 0) await lib.saveBatch(items, sealing, gone, sending);
    else {
      /* 2026-12-08 — mit den anderen Bibliotheken in EINER Transaktion: alle oder keiner. */
      const parts = [await lib.prepareBatch(items, sealing, gone)];
      for (const one of also) parts.push(await one.prepare(sealing));
      await saveTogether(parts, sending);
    }
  } catch (e) {
    const detail = (e as { detail?: unknown }).detail;
    const listed = isObject(detail) && Array.isArray(detail.problems) ? detail.problems.filter(isObject).map((p) => `${nameOf(str(p.entryId))}: ${str(p.error)}`) : [];
    if (listed.length > 0) throw new ImportBlocked(listed, t('cogitaData.import.serviceRejected'));
    const said = e instanceof Error && e.message !== '' ? e.message : t('cogitaData.import.saveFailed');
    /* 2026-12-29 — the answer got lost: nobody claims that nothing was saved. */
    if ((e as { verdict?: unknown }).verdict === 'unsure') throw e;
    throw new ImportBlocked([], said.startsWith(t('cogitaData.import.nothingSaved')) ? said : t('cogitaData.import.nothingSavedBecause', { reason: said }));
  }

  const both = (label: string, list: readonly { readonly isNew: boolean }[]): string => {
    const fresh = list.filter((x) => x.isNew).length;
    const changed = list.length - fresh;
    return list.length === 0 ? '' : `${label} — ${[fresh > 0 ? t('cogitaData.import.bothNew', { count: fresh }) : '', changed > 0 ? t('cogitaData.import.bothChanged', { count: changed }) : ''].filter(Boolean).join(', ')}`;
  };
  const parts = [both(t('cogitaData.import.kindsLabel'), plan.kinds), both(t('cogitaData.import.entriesLabel'), plan.entities), ...DOC_KINDS.map((k) => both(DOC_LABEL[k], plan.docs.filter((d) => d.kind === k))), gone.length === 0 ? '' : t('cogitaData.import.removedCount', { count: gone.length })].filter(Boolean);
  const lines = [t('cogitaData.import.savedAll', { count: items.length + gone.length, parts: parts.join('; ') })];
  const waiting = plan.entities.filter((e) => waits(e.kinds)).length + plan.docs.filter((d) => d.kind === 'board').length;
  if (waiting > 0) lines.push(t('cogitaBoards.check.waiting', { count: waiting }));
  for (const one of also) lines.push(...one.lines);

  stage(t('cogitaData.import.refreshingAi'));
  for (const one of also) await one.store.refreshAiNow().catch(() => null);
  const ai = await lib.store.refreshAiNow().catch(() => null);
  if (ai !== null && ai.refreshed > 0) lines.push(t('cogitaData.import.aiRefreshed'));
  if (ai !== null && ai.failed > 0) warnings.push(ai.reason === undefined ? t('cogitaData.import.aiFailed') : t('cogitaData.import.aiFailedBecause', { reason: ai.reason }));
  return { lines, warnings };
}

/* -- Beschreibung und Auftrag ------------------------------------------------------------------ */

/** Die Rodzaje dieser Baza wiedzy, kurz — damit ein Dokument sie beim Namen nennen kann. */
const kindsOfBase = (lib?: CogitaLibrary): string =>
  lib === undefined ? '' : `\n${t('cogitaDataFormat.kindsOfBase.head')}\n${lib.kinds.map((k) => `  "${isBaseKind(k.id) ? k.id : k.name}" — ${k.name}: ${k.fields.map((f) => `${f.key} (${FIELD_TYPE_LABEL[f.type]}${f.multi ? t('cogitaDataFormat.kindsOfBase.multi') : ''}${f.uncertain ? t('cogitaDataFormat.kindsOfBase.uncertain') : ''})`).join(', ')}`).join('\n')}\n`;

/** Ein Beispielwert je Feld einer Frage — für die Beschreibung (die Art bestimmt, welche gelten). */
const QUESTION_EXAMPLE: Readonly<Record<string, string>> = {
  'number.answers': '["12"]', tags: '["", "too-literal", ""]', 'date.answers': '["1410-07-15"]', 'date.tolerance': '0', correct: '[1]', value: 'true',
  left: '["1410", "1569", "1791"]', show: '4',
  items: '["1s", "2s", "2p", "3s"]', tolerance: '0.5', relative: 'false', unit: '"N·m"', quantity: '"Torque"', precision: '"year"',
  task: '"…"', starter: '"def transform(x): …"', createInput: '"def create_input(seed): …"', reference: '"def reference(x): …"', cases: '5',
  place: '{"lat": 53.49, "lon": 20.1}', radius: '20000', solution: '"v0 = 12"',
  /* 2026-12-10 — a picture per option (`questionDrawing.ts`). */
  optionDrawings: '[{"size": [120, 120], "elements": [{"type": "arrow", "x": 20, "y": 100, "x2": 68, "y2": 36}]}, null, …]',
  /* 2026-11-01 (Lemma) */
  'gap.choices': '[["Satz 2.1", "Lemma 3.4"], []]', choices: '[["…"]]',
  'build.items': '["$\\\\exists a\\\\in A$", "$:$", "$\\\\neg P(a)$"]', extra: '["$\\\\forall a\\\\in A$", "$P(a)$"]', alternatives: '[["…", "…"]]', preview: '"math"', 'order.preview': '"math"', join: '" "',
  /* 2026-11-22 (Homer-Einheit) — Lektüre. */
  passage: '{"work": "@iliada-dmochowski", "locator": "XXII 247-272"}', lines: '"3-5, 9"', spans: '"12-15; 30-31"'
};
/* 2026-11-05 — Beispielwerte mit Wörtern: in der Sprache der Beschreibung (`cogitaDataFormat.questionExample.*`). */
const QUESTION_EXAMPLE_TEXT: Readonly<Record<string, string>> = {
  answers: 'answers', 'gap.answers': 'gapAnswers', options: 'options', right: 'right', leftLabel: 'leftLabel', rightLabel: 'rightLabel',
  back: 'back', drawing: 'drawing', goal: 'goal', feedback: 'feedback', tests: 'tests',
  roles: 'roles', labels: 'labels', 'lines.tags': 'lineTags', 'label.tags': 'lineTags', 'span.tags': 'lineTags'
};
const questionExample = (key: string): string | undefined => {
  const text = QUESTION_EXAMPLE_TEXT[key];
  return text !== undefined ? t(`cogitaDataFormat.questionExample.${text}`) : QUESTION_EXAMPLE[key];
};

/**
 * 2026-10-27 — DAS SCHEMA DER FRAGE im JSON: ein Rodzaj, die Rodzaje pytań aus `questionTypes.ts`
 * (was der Lernende tut, welche Felder dazugehören) — erzeugt, nie abgeschrieben.
 */
function questionSection(): string {
  /* Im Deutschen bleibt das Hauptwort gross. */
  const small = (text: string) => (appLang() === 'de' ? text : text.charAt(0).toLowerCase() + text.slice(1));
  const label = (key: string) => small(QUESTION.fields.find((f) => f.key === key)?.label ?? key);
  const example = (form: string, key: string) => questionExample(`${form}.${key}`) ?? questionExample(key) ?? '…';
  const types = QUESTION_TYPES.map((q) => `    ${t('cogitaDataFormat.question.typeLine', {
    form: q.form, label: q.label, says: q.says, prompt: small(q.prompt),
    fields: q.fields.map((k) => t('cogitaDataFormat.question.typeField', { key: k, label: label(k), example: example(q.form, k) })).join('')
  })}`).join('\n');
  return `${t('cogitaDataFormat.question.head')}
${types}
${t('cogitaDataFormat.question.body.s01', { shared: QUESTION_SHARED.map((k) => `"${k}" (${label(k)})`).join(', ') })}
${t('cogitaDataFormat.question.body.s02Show', { showMax: SHOW_MAX })}
${t('cogitaDataFormat.question.body.s03Show')}
${t('cogitaDataFormat.question.body.s04Ref')}
${t('cogitaDataFormat.question.body.s05Ref')}
${t('cogitaDataFormat.question.body.s06Ref')}
${t('cogitaDataFormat.question.body.s07Gap')}
${t('cogitaDataFormat.question.body.s08')}
${t('cogitaDataFormat.question.body.s08Lines')}
${t('cogitaDataFormat.question.body.s09Hints')}
${t('cogitaDataFormat.question.body.s10Explanation')}
${t('cogitaDataFormat.question.body.s11Feedback')}
${t('cogitaDataFormat.question.body.s12Build')}
${t('cogitaDataFormat.question.body.s16Reading')}
${t('cogitaDataFormat.question.body.s17Map')}
${t('cogitaDataFormat.question.body.s19Drawing')}
${t('cogitaDataFormat.question.body.s20Interactive')}
${t('cogitaDataFormat.question.body.s21Scene')}
${t('cogitaDataFormat.question.body.s18Time')}
${t('cogitaDataFormat.question.body.s18Difficulty')}
${t('cogitaDataFormat.question.body.s23Covers')}
${t('cogitaDataFormat.question.body.s22Calculator')}
${t('cogitaDataFormat.question.body.s13Code')}
${t('cogitaDataFormat.question.body.s14Generate')}
${t('cogitaDataFormat.question.body.s15')}
${generatorExprDescription().split('\n').map((line) => `      ${line}`).join('\n')}`;
}

/** Was ein Formularz dodawania im JSON ist — im Kurs, im Schema und für sich. */
const formsSection = (): string => `${t('cogitaDataFormat.forms.s01Forms')}
${t('cogitaDataFormat.forms.s02Pick')}
${t('cogitaDataFormat.forms.s03Entry')}
${t('cogitaDataFormat.forms.s04Id')}
${t('cogitaDataFormat.forms.s05Order')}
${t('cogitaDataFormat.forms.s06Keys', { keyActions: KEY_ACTIONS.map((k) => `"${k}"`).join(', ') })}
${t('cogitaDataFormat.forms.s07Paste', { columnSeparators: COLUMN_SEPARATORS.map((k) => `"${k}"`).join(', '), valueSeparators: VALUE_SEPARATORS.map((k) => `"${k}"`).join(', ') })}`;

/** Was ein Rodzaj im JSON ist. */
const kindsSection = (): string => `${t('cogitaDataFormat.kinds.s01Kinds')}
${t('cogitaDataFormat.kinds.s02Name')}
${t('cogitaDataFormat.kinds.s03Reading')}
${t('cogitaDataFormat.kinds.s04Builtin')}
${t('cogitaDataFormat.kinds.s05Fields')}
${t('cogitaDataFormat.kinds.s06Structure')}
${t('cogitaDataFormat.kinds.s07Prerequisite')}
${t('cogitaDataFormat.kinds.s07Part')}
${t('cogitaDataFormat.kinds.s07Tag')}
${t('cogitaDataFormat.kinds.s08External')}
${t('cogitaDataFormat.kinds.s09When')}
${t('cogitaDataFormat.kinds.s10Quantity')}
${t('cogitaDataFormat.kinds.s11Form')}
${t('cogitaDataFormat.kinds.s12', { quantities: quantitiesDescription() })}
${t('cogitaDataFormat.kinds.s13Options')}
${t('cogitaDataFormat.kinds.s14To')}
${t('cogitaDataFormat.kinds.s15Locator')}
${t('cogitaDataFormat.kinds.s16Blocks', { thesisLimit: THESIS_LIMIT })}
${t('cogitaDataFormat.kinds.s17')}
${t('cogitaDataFormat.kinds.s18', { fieldTypes: FIELD_TYPES.map((t) => `"${t}" (${FIELD_TYPE_LABEL[t]})`).join(', ') })}`;

/** 2026-10-19 — neben dem JSON eines Formulars: nur, was ihn betrifft. */
export function formDescription(lib?: CogitaLibrary): string {
  return `${t('cogitaDataFormat.form.head.s01')}

${t('cogitaDataFormat.form.head.s02', { schemaFormat: SCHEMA_FORMAT })}
${t('cogitaDataFormat.form.head.s03Format')}
${t('cogitaDataFormat.form.head.s04Kinds')}
${t('cogitaDataFormat.form.head.s05Templates')}
${t('cogitaDataFormat.form.head.s06Ref')}
${t('cogitaDataFormat.form.head.s07Ref')}

${kindsSection()}

${formsSection()}
${t('cogitaDataFormat.form.usage.s01')}
${t('cogitaDataFormat.form.usage.s02')}
${t('cogitaDataFormat.form.usage.s03')}
${t('cogitaDataFormat.form.usage.s04')}
${kindsOfBase(lib)}`;
}

/** Was die Formate bedeuten — neben jedem Import. */
export function courseDescription(lib?: CogitaLibrary): string {
  const kinds = kindsOfBase(lib);
  return `${t('cogitaDataFormat.course.head.s01')}

${t('cogitaDataFormat.course.head.s02')}
${t('cogitaDataFormat.course.head.s03', { courseFormat: COURSE_FORMAT })}
${t('cogitaDataFormat.course.head.s04Anchors', { schemaFormat: SCHEMA_FORMAT })}
${t('cogitaDataFormat.course.head.s05', { entitiesFormat: ENTITIES_FORMAT })}
${t('cogitaDataFormat.course.head.s06', { flowFormat: FLOW_FORMAT })}

${t('cogitaDataFormat.course.head.s07')}
${t('cogitaDataFormat.course.head.s08Format')}
${t('cogitaDataFormat.course.head.s09Ref')}
${t('cogitaDataFormat.course.head.s10Pole')}
${t('cogitaDataFormat.course.head.s11Ref')}
${t('cogitaDataFormat.course.head.s12Ref')}
${t('cogitaDataFormat.course.head.s12Whole')}
${t('cogitaDataFormat.course.head.s12Split')}
${t('cogitaDataFormat.course.head.s12Feedback')}
${t('cogitaDataFormat.course.head.s13')}
${t('cogitaDataFormat.course.head.s14')}
${t('cogitaDataFormat.course.head.s15To')}
${t('cogitaDataFormat.course.head.s16Kinds')}
${t('cogitaDataFormat.course.head.s17')}
${t('cogitaDataFormat.course.head.s18')}
${t('cogitaDataFormat.course.head.s19')}
${t('cogitaDataFormat.course.head.s19Audience')}
${t('cogitaDataFormat.course.head.s19MapHints')}
${t('cogitaDataFormat.course.head.s19WorldModel')}
${t('cogitaDataFormat.course.head.s20')}

${t('cogitaDataFormat.course.head.s21')}
${t('cogitaDataFormat.course.head.s22')}

${kindsSection()}
${t('cogitaDataFormat.course.entities.s01Value')}
${t('cogitaDataFormat.course.entities.s02Segments')}

${t('cogitaDataFormat.course.entities.s03Entities')}
${t('cogitaDataFormat.course.entities.s04Blocks')}
${t('cogitaDataFormat.course.entities.s04Colors')}
${questionSection()}
${t('cogitaDataFormat.course.main.s01Interactive')}

${t('cogitaDataFormat.course.main.s02Templates')}
${t('cogitaDataFormat.course.main.s03Quote')}
${t('cogitaDataFormat.course.main.s04Tests')}
${t('cogitaDataFormat.course.main.s05Asks')}
${t('cogitaDataFormat.course.main.s06Random')}
${t('cogitaDataFormat.course.main.s07Generate')}
${t('cogitaDataFormat.course.main.s08Card')}

${t('cogitaDataFormat.course.main.s09')}
${t('cogitaDataFormat.course.main.s10')}
${t('cogitaDataFormat.course.main.s11')}
${t('cogitaDataFormat.course.main.s12')}
${t('cogitaDataFormat.course.main.s13')}
${t('cogitaDataFormat.course.main.s14Weight')}

${t('cogitaDataFormat.course.main.s15Revisions')}
${t('cogitaDataFormat.course.main.s16EndWhenDone')}
${t('cogitaDataFormat.course.main.s17Type')}
${t('cogitaDataFormat.course.main.s18Type')}
${t('cogitaDataFormat.course.main.s19Type')}
${t('cogitaDataFormat.course.main.s20Type')}
${t('cogitaDataFormat.course.main.s21Type')}
${t('cogitaDataFormat.course.main.s22Type')}
${t('cogitaDataFormat.course.main.s23Strategy')}
${t('cogitaDataFormat.course.main.s24Name')}
${t('cogitaDataFormat.course.main.s25Type')}
${t('cogitaDataFormat.course.main.s26Type')}
${t('cogitaDataFormat.course.main.s27Flows')}
${t('cogitaDataFormat.course.main.s28Graph')}
${t('cogitaDataFormat.course.main.s29End')}
${t('cogitaDataFormat.course.main.s30Type')}
${t('cogitaDataFormat.course.main.s30Adaptive')}
${t('cogitaDataFormat.course.main.s30Modes')}
${t('cogitaDataFormat.course.main.s30Teacher')}
${t('cogitaDataFormat.course.main.s30OpenTask')}
${t('cogitaDataFormat.course.main.s30Roads')}
${t('cogitaDataFormat.course.main.s30PathsFor')}
${t('cogitaDataFormat.course.main.s30Graphics')}
${t('cogitaDataFormat.course.main.s31Kits')}
${t('cogitaDataFormat.course.main.s31Bench')}
${t('cogitaDataFormat.course.main.s30Units')}
${t('cogitaDataFormat.course.main.s31Goals')}
${t('cogitaDataFormat.course.main.s32Id')}
${t('cogitaDataFormat.course.main.s33DeszczPrzeglad')}
${t('cogitaDataFormat.course.main.s34About')}
${t('cogitaDataFormat.course.main.s35Narrators')}
${t('cogitaDataFormat.course.main.s36Unit')}
${t('cogitaDataFormat.course.main.s37Path')}
${t('cogitaDataFormat.course.main.s38')}
${t('cogitaDataFormat.course.main.s39Name')}
${t('cogitaDataFormat.course.main.s40Type')}
${t('cogitaDataFormat.course.main.s41Show')}
${t('cogitaDataFormat.course.main.s42RecreatioCogitaFlow')}
${t('cogitaDataFormat.course.main.s43Collections')}
${t('cogitaDataFormat.course.main.s44Views')}
${t('cogitaDataFormat.course.main.s45SourceAll')}
${t('cogitaDataFormat.course.main.s46SourceFrom')}
${t('cogitaDataFormat.course.main.s47Follow')}
${t('cogitaDataFormat.course.main.s48FilterWhen')}
${t('cogitaDataFormat.course.main.s49Sort')}
${t('cogitaDataFormat.course.main.s50Mode')}
${t('cogitaDataFormat.course.main.s51Mode')}
${t('cogitaDataFormat.course.main.s51World')}
${t('cogitaDataFormat.course.main.s52Mode')}
${t('cogitaDataFormat.course.main.s53Group')}
${t('cogitaDataFormat.course.main.s54')}
${t('cogitaDataFormat.course.main.s55Name')}
${t('cogitaDataFormat.course.main.s56Name')}
${t('cogitaDataFormat.course.main.s57View')}
${rewardsSection()}
${impliedSection()}
${variantsSection()}
${layersDescription()}
${boardsDescription()}
${t('cogitaDataFormat.course.anchors.s01Anchors')}
${t('cogitaDataFormat.course.anchors.s02')}
${t('cogitaDataFormat.course.anchors.s03')}
${formsSection()}
${courseUsage()}
${kinds}`;
}

/**
 * 2026-11-02 — NAGRODY (`rewards.ts`): Punkte, Serie, Tagesziel, Stufen, Abzeichen — eine Regel als Dokument; was
 * fehlt, nimmt die eingebaute Regel („Punkty, seria i poziomy").
 */
/* In der Sprache, die beim Lesen gilt — nie beim Laden des Moduls. */
const rewardsSection = (): string => `${t('cogitaDataFormat.rewards.s01Rewards')}
${t('cogitaDataFormat.rewards.s02Ref')}
${t('cogitaDataFormat.rewards.s03Points')}
${t('cogitaDataFormat.rewards.s03Weighted')}
${t('cogitaDataFormat.rewards.s04Goal')}
${t('cogitaDataFormat.rewards.s05Badges')}
${t('cogitaDataFormat.rewards.s06')}`;

/**
 * 2026-12-04 — MITGEWUSST (`implied.ts`): alle Schlüssel mit Vorgaben und Bedeutung, und EIN vollständiges, importierbares Beispiel
 * (`IMPLIED_EXAMPLE`, geprüft in `scripts/app-implied-check.mjs`).
 */
const impliedSection = (): string => [
  ...['s01Implied', 's02Settings', 's03On', 's04Weight', 's05Decay', 's06Threshold', 's07Spot', 's08Placement', 's09Links', 's10Evidence', 's11AlwaysAsk', 's12Learner', 's13How', 's14Checks', 's15Example']
    .map((key) => t(`cogitaDataFormat.implied.${key}`)),
  JSON.stringify(IMPLIED_EXAMPLE)
].join('\n');


/**
 * 2026-12-06 — GRUPPEN VON FASSUNGEN (`variants.ts`): der Schlüssel, die Rechnung, die Wahl der Fassung, Durchgang und Stufen, Abläufe,
 * Mitgewusst, "fact"/"share", die Warnungen, eine Anleitung für Autoren und EIN vollständiges Beispiel (`VARIANTS_EXAMPLE`, geprüft in
 * `scripts/app-variants-check.mjs`).
 */
const variantsSection = (): string => [
  ...['s00Title', 's01Head', 's02Key', 's03State', 's04Unit', 's05Pick', 's06Run', 's07Flow', 's08Implied', 's09Fact', 's10Preview', 's11Guide', 's12Example']
    .map((key) => t(`cogitaDataFormat.variants.${key}`)),
  JSON.stringify(VARIANTS_EXAMPLE)
].join('\n');

/**
 * 2026-10-30 — WAS AUS DEM IMPORTIERTEN WIRD, im ganzen System (der Wunsch des Besitzers: neben jedem Import, wie die
 * Daten gebraucht werden). Jede Zeile ist im Code nachgeprüft.
 */
const courseUsage = (): string => `${t('cogitaDataFormat.usage.s01')}
${t('cogitaDataFormat.usage.s02Anchors')}
${t('cogitaDataFormat.usage.s03')}
${t('cogitaDataFormat.usage.s04Landscape')}
${t('cogitaDataFormat.usage.s05About')}
${t('cogitaDataFormat.usage.s06')}
${t('cogitaDataFormat.usage.s07')}
${t('cogitaDataFormat.usage.s08Rewards')}
${t('cogitaDataFormat.usage.s09')}
${t('cogitaDataFormat.usage.s10')}
${t('cogitaDataFormat.usage.s11')}
${t('cogitaDataFormat.usage.s12Remove')}
${t('cogitaDataFormat.usage.s13Paths')}
`;

/**
 * DER AUFTRAG FÜR DIE EIGENE KI [P13] — zum Kopieren: was sie tun soll, das
 * Format, die Rodzaje dieser Bibliothek, und der Text, aus dem sie schöpft.
 */
export function aiPrompt(lib: CogitaLibrary, what: 'entities' | 'statements' | 'questions' | 'flow' | 'schema', source: string): string {
  /* 2026-10-23 — Aussagen statt „Wiedza": Einträge eines Rodzaj mit Feld blocks; fehlt er, bringt das Dokument den Komentarz mit. */
  const said = lib.kinds.filter((k) => k.fields.some((f) => f.type === 'blocks')).map((k) => `"${k.name}"`);
  const task = {
    entities: () => t('cogitaDataFormat.aiPrompt.entities'),
    statements: () => t('cogitaDataFormat.aiPrompt.statements', { kinds: said.length > 0 ? t('cogitaDataFormat.aiPrompt.statementsHave', { names: said.join(', ') }) : t('cogitaDataFormat.aiPrompt.statementsMissing') }),
    /* 2026-10-27 — ein Schema mit Rodzaje pytań, und die Reihenfolge: das Allgemeine vor dem Besonderen. */
    questions: () => t('cogitaDataFormat.aiPrompt.questions'),
    flow: () => t('cogitaDataFormat.aiPrompt.flow', { flowFormat: FLOW_FORMAT }),
    schema: () => t('cogitaDataFormat.aiPrompt.schema')
  }[what]();
  return `${task}
${t('cogitaDataFormat.aiPrompt.answerOnly', { format: what === 'flow' ? FLOW_FORMAT : what === 'schema' ? SCHEMA_FORMAT : ENTITIES_FORMAT })}
${t('cogitaDataFormat.aiPrompt.useRefs')}

${courseDescription(lib)}
${t('cogitaDataFormat.aiPrompt.source')}
"""
${source.trim()}
"""
`;
}
