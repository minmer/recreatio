/**
 * 2026-12-11 — DIE PRÜFUNGEN DER SCHICHTEN (documentation/cogita-layers/SPEC.md §7, DESIGN.md §7, D31–D37): EIN Regelsatz für den
 * Import (`layerProblems` → `importProblems` in `json.ts`: `must` blockiert, der Rest warnt) und für die Kontrolle einer Welt
 * (`layerFindings` → `worldChecks.ts`, MCP `get_world_checks`). Rein: keine Anfrage, kein DOM — auch im Jint-Bündel des Dienstes.
 * <code>
 *   layer.boundNoOwner      must    gebundene Frage ohne Besitzer (oder ihr Besitzer ist fort)
 *   layer.ownerMismatch     must    der Besitzer ist von der falschen Art (narrative → Odcinek, worksheet → Arkusz, class → Zajęcia)
 *   layer.boundNoGroup      must    gebundene Frage mit richtiger Antwort ohne Gruppe (eine Frage eines Labors/Arkusz: info, S9)
 *   layer.boundNoBase       must    ihre Gruppe hat keine Basisfassung (eine Frage eines Labors/Arkusz: info, S9)
 *   layer.otherOwner        must    ein Odcinek / Arkusz / Zajęcia nennt eine Frage, die an einen anderen Besitzer gebunden ist
 *   layer.markerPastEnd     must    eine Marke, ein Haltepunkt, eine Frage oder ein Kapitel liegt hinter dem Ende des Mediums
 *   layer.mediaMissing      must    ein Medium fehlt (kein Dokument, keine Datei, ein Segment ohne Datei, ein Odcinek ohne Ton/Bild)
 *   layer.mediaNoFile       info    2026-12-13 (S15) — ein erklärtes Medium ohne Datei (noch nicht angehängt); Zeiten werden dann nicht geprüft
 *   layer.mediaUnreadable   must    die Datei öffnet sich nicht (nur, wo der Aufrufer es geprüft hat — die App, D32)
 *   layer.linkGone          must    ein Verweis auf einen Turm, eine Gruppe, eine Folie, eine Frage, ein Segment …, auch ein Schritt eines Fragenwegs, ins Leere
 *   layer.checkpointEmpty   should  ein Haltepunkt ohne Gruppen
 *   layer.checkpointUnlinked should Gruppen eines Haltepunkts, die vorher im Odcinek nirgends verlinkt sind
 *   layer.baseChanged       should  die Basis änderte sich nach dem Verfassen (eine Gruppe verlor Fassungen, ein Turm ≥ 25 % seiner Fragen)
 *   layer.boundInBaseFlow   should  ein Ablauf der Basis fragt eine gebundene Frage (der Schritt wird übersprungen, D38)
 *   layer.unlinked          info    Segmente und Marken ohne Verweis (je Odcinek eine Zeile)
 *   story.*                         2026-12-13 — Abläufe eines Odcinek und Medien an Schritten (`storyChecks.ts`, hier gerufen)
 *   workspace.*                     2026-12-13 (Arbeitsräume, P3) — die Regeln des Graphen und des Inhalts eines Arkusz
 *                                   (`workspace/workspaceGraph.ts` `validateWorkspace`, `workspacePlan.ts` `contentProblems`; Stufe wie dort),
 *                                   dazu hier, weil sie die Rohdaten und die Baza brauchen:
 *   workspace.passageInvalid must   eine Stelle der Bibliothek (Material, Quelle einer Methode, Beleg) ohne Werk — oder ihr "work"
 *                                   ist ein Eintrag dieser Baza, der kein Werk ist (eine Frage, ein Turm …)
 *   workspace.resourceEmpty  should ein Material, das nichts zeigt
 *   Neue Verweise eines Arbeitsraums (Methoden, Material, Inhalt, Ergebnis) melden `layer.linkGone` / `layer.otherOwner` wie die
 *   alten; eine Frage des neuen Inhalts, die es nicht gibt, meldet `workspace.questionMissing`. Ein alter Arkusz meldet genau, was er bisher meldete.
 * </code>
 * Eine Frage ohne richtige Antwort (Abstimmung, Vorhersage) zählt nie für eine Gruppe — sie braucht keine (SPEC §2.4, D40).
 */

import { t } from '../../core/i18n';
import { isObject, trimmed as str } from '../../core/jsonKit';
import { DOC_LABEL, isBaseKind, type DocKind } from '../kinds';
import { choicesOf, noneRight, rawList } from '../questionTypes';
import type { CogitaLibrary } from '../store';
import {
  isBoundScope, ownerKindOf, readClassSession, readEpisode, readMediaDoc, readOwner, readScope, readWorksheet, timeText,
  type AuthoredStamp, type ClassSession, type Episode, type Links, type MediaDoc, type OwnerKind, type Scope
} from './layers';
import { episodeBindings, episodesOfFlow, isEpisodeFlow, isFlowEpisode } from '../story/storyCore';
import { flowHasStory, storyIssues } from './storyChecks';
import {
  DELIVERABLE, deliverableItems, legacyItems, readWorkspace, taskItems, tasksOf, type ContentItem, type Workspace
} from '../workspace/workspace';
import { benchProblems, materialProblems, validateWorkspace, type WorkspaceLevel, type WorkspaceProblem } from '../workspace/workspaceGraph';
import { contentProblems } from '../workspace/workspacePlan';
import { labProblems, materialLookupFrom, picturesOf } from '../workspace/workspaceLab';
import { teachBaseOf, teachFlowOf, teachProblems, type TeachBase } from '../workspace/teach';
import { interactiveSpec, takeReadable } from '../interactive';
import { planGraphicLookup, planWithKits, questionWithKits, resolveQuestionGraphic } from '../questionGraphic';
import { readFlow, resolveFlow, type Flow } from '../flow';
import { fieldDependencies, prerequisiteGraph } from '../prerequisites';
import type { Dependency } from '../knowness';
import { labelOf, type KindDef } from '../schema';
import { isCross } from '../worlds/outerRefs';

export type LayerWeight = 'must' | 'should' | 'info';
/** Ob ein Medium da ist und sich öffnen lässt — wie `media/mediaStore.ts` `MediaState`. */
export type LayerMediaState = 'ok' | 'missing' | 'unreadable';
/**
 * Was der Aufrufer über Medien weiss: je Kennung des Dokuments ODER je Pfad im ZIP-Paket (`media/iss-1.mp3`) ein Zustand. Fehlt ein
 * Medium darin: mit Datei (`file`) gilt es als da, ohne Datei als fehlend.
 * Eine `Map` genügt; die Auswahl beim Import fragt nach dem Pfad (`packageFile`: genau oder nach dem Dateinamen).
 */
export type LayerMedia = { get(key: string): LayerMediaState | undefined };

/** Ein Ding in einem Befund: Kennung, bleibender Name (`@…`), wie es heisst. */
export interface LayerRef {
  readonly id: string;
  readonly name: string;
  readonly label: string;
}

export interface LayerIssue {
  readonly code: string;
  readonly weight: LayerWeight;
  readonly message: string;
  readonly fix: string;
  /** Was es betrifft: Kennungen von Fragen und Dokumenten, dazu `group:<name>` — der Import meldet nur, was er berührt. */
  readonly ids: readonly string[];
  /** Was zu ändern ist. */
  readonly entity?: LayerRef;
}

/* -- Der Stand nach einem Plan ---------------------------------------------------------------------------------------------- */

type Data = Readonly<Record<string, unknown>>;
interface Row { readonly id: string; readonly kinds: readonly string[]; readonly data: Data }

/** Was ein Plan ändert (Teil von `ImportPlan`, ohne ihn zu importieren — `json.ts` ruft hierher). */
export interface LayerPlan {
  readonly entities: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Data; readonly marks?: Data }[];
  readonly docs: readonly { readonly id: string; readonly kind: DocKind; readonly data: Data }[];
  readonly removals?: readonly { readonly id: string }[];
  /** 2026-12-13 (T9) — die Arten dieses Zapis (ihre Felder "prerequisite" für den Graphen des Lernwegs). */
  readonly kinds?: readonly { readonly id: string; readonly def: KindDef }[];
}

/* 2026-12-13 (Arbeitsräume, P3) — dazu die Grafiken: Material eines Arbeitsraums nennt sie (`layer.linkGone`). */
const LAYER_DOCS = ['media', 'episode', 'worksheet', 'classsession', 'flow', 'graphic'] as const;
type LayerDocKind = (typeof LAYER_DOCS)[number];
const OWNER_KINDS: readonly OwnerKind[] = ['episode', 'worksheet', 'classsession'];

interface Question {
  readonly id: string;
  readonly data: Data;
  readonly scope: Scope;
  readonly owner?: string;
  readonly group?: string;
}

interface State {
  readonly entity: (id: string) => Row | undefined;
  readonly questions: readonly Question[];
  readonly question: (id: string) => Question | undefined;
  /** Je Gruppe ihre Fassungen: Basis und gebundene. */
  readonly groups: ReadonlyMap<string, { readonly base: string[]; readonly bound: string[] }>;
  readonly docs: (kind: LayerDocKind) => readonly { readonly id: string; readonly data: Data }[];
  readonly doc: (kind: LayerDocKind, id: string) => Data | undefined;
  readonly ownerKind: (id: string) => OwnerKind | undefined;
  readonly own: (id: string) => boolean;
  readonly ref: (id: string) => LayerRef;
  readonly docRef: (kind: DocKind, id: string) => LayerRef;
  /** 2026-12-13 (T9) — die Basis des Lernwegs (Einträge, Graph, Abläufe) nach diesem Zapis; erst bei Bedarf gebaut. */
  readonly teach: () => TeachBase;
  /** 2026-12-21 — a question as a card would show it: its named scene and its kits put in — those of this import first, then the base's (shipped kits by name). */
  readonly built: (data: Data) => Data;
}

const readGroup = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined);
const short = (s: string, n = 70): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const quoted = (s: string): string => t('worldChecks.quoted', { name: short(s) });
const listOf = (names: readonly string[], max = 6): string => {
  const list = [...new Set(names)];
  return list.length > max ? t('worldChecks.listMore', { list: list.slice(0, max).join(', '), count: list.length - max }) : list.join(', ');
};

/** Der Stand der Baza — mit `plan`: so, wie er nach diesem Zapis wäre. */
function stateOf(lib: CogitaLibrary, plan?: LayerPlan): State {
  const gone = new Set((plan?.removals ?? []).map((r) => r.id));
  const planned = new Map((plan?.entities ?? []).map((e) => [e.id, e] as const));
  const entities = new Map<string, Row>();
  for (const e of lib.entities()) if (!gone.has(e.id)) entities.set(e.id, e);
  for (const e of planned.values()) if (!gone.has(e.id)) entities.set(e.id, { id: e.id, kinds: e.kinds, data: e.data });
  const docs = new Map<LayerDocKind, Map<string, Data>>();
  for (const k of LAYER_DOCS) {
    const m = new Map<string, Data>();
    for (const d of lib.docs(k)) if (!gone.has(d.id)) m.set(d.id, d.data);
    docs.set(k, m);
  }
  const plannedDocs = new Map<string, Data>();
  for (const d of plan?.docs ?? []) {
    if (gone.has(d.id)) continue;
    plannedDocs.set(d.id, d.data);
    if ((LAYER_DOCS as readonly string[]).includes(d.kind)) docs.get(d.kind as LayerDocKind)!.set(d.id, d.data);
  }
  const questions: Question[] = [];
  const byQuestion = new Map<string, Question>();
  const groups = new Map<string, { base: string[]; bound: string[] }>();
  for (const e of entities.values()) {
    if (!e.kinds.includes('question')) continue;
    const scope = readScope(e.data.scope);
    const owner = readOwner(e.data.owner);
    const group = readGroup(e.data.group);
    const q: Question = { id: e.id, data: e.data, scope, ...(owner === undefined ? {} : { owner }), ...(group === undefined ? {} : { group }) };
    questions.push(q);
    byQuestion.set(e.id, q);
    if (group === undefined) continue;
    const g = groups.get(group) ?? { base: [], bound: [] };
    (isBoundScope(scope) ? g.bound : g.base).push(e.id);
    groups.set(group, g);
  }
  const lasting = (id: string, data: Data | undefined, marks?: Data): string => {
    /* 2026-12-26 — an entry of the base keeps its lasting name beside its fields (`nameIn`, json.ts): a finding names it so, not by its id. */
    const r = str(marks?._ref) || str(data?._ref) || (lib.isOwn(id) ? str(lib.entry(id)?.data._ref) : '');
    return `@${r === '' ? id : r}`;
  };
  /* Arten und Einträge aus diesem Zapis kennt `lib.look` noch nicht: ihre Namen, Felder („prerequisite") und Beschriftungen aus dem Plan. */
  const plannedKinds = new Map((plan?.kinds ?? []).map((k) => [k.id, k.def] as const));
  const look = { ...lib.look, kind: (k: string) => plannedKinds.get(k) ?? lib.look.kind(k), entity: (e: string) => { const row = entities.get(e); return row === undefined ? lib.look.entity(e) : { id: row.id, kinds: [...row.kinds], data: { ...row.data } }; } };
  const entityLabel = (e: Row): string => {
    if (e.kinds.includes('question')) return str(e.data.prompt) || str(e.data.name) || e.id;
    try { return labelOf({ id: e.id, kinds: [...e.kinds], data: { ...e.data } }, look) || e.id; } catch { return e.id; }
  };
  /* Der Lernweg: dieselbe Basis wie in der App (`teachBaseOf`), über den Einträgen und Abläufen nach dem Zapis; der Graph aus den
     Abhängigkeiten der Einstellungen und den Feldern der Einträge (wie `lib.prerequisites()`). */
  let teachMemo: TeachBase | null = null;
  const teach = (): TeachBase => {
    if (teachMemo !== null) return teachMemo;
    const deps = new Map<string, Dependency>();
    for (const d of lib.dependencies()) deps.set(`${d.parent}>${d.child}`, d);
    for (const d of fieldDependencies(entities.values(), look)) deps.set(`${d.parent}>${d.child}`, d);
    const graph = prerequisiteGraph([...deps.values()].filter((d) => entities.has(d.parent) && entities.has(d.child)));
    const flowDocs = [...docs.get('flow')!].map(([id, data]) => ({ id, data }));
    const bound = episodeBindings([...docs.get('episode')!].map(([id, data]) => ({ id, data })), flowDocs);
    const raw = flowDocs.map((d) => readFlow(d.id, d.data));
    const byId = new Map(raw.map((f) => [f.id, f] as const));
    const flows: Flow[] = raw.filter((f) => !isEpisodeFlow(bound, f.id)).map((f) => resolveFlow(f, (id) => byId.get(id)));
    teachMemo = teachBaseOf({
      entries: [...entities.values()],
      resolve: (ref) => (entities.has(ref) ? ref : lib.resolve(ref) ?? null),
      label: (id) => { const e = entities.get(id); return e === undefined ? id : short(entityLabel(e), 60); },
      needs: (id) => graph.needs.get(id) ?? [],
      circles: graph.circles.map((d) => [d.parent, d.child] as const),
      flows: flows.map(teachFlowOf)
    });
    return teachMemo;
  };
  const kit = (name: string) => lib.kit(name);
  const put = planWithKits(plan?.docs, kit);
  const graphic = planGraphicLookup(plan?.docs, (ref) => lib.namedGraphic(ref, false), kit);
  /* 2026-12-26 — an addition points at things of its home: they are there, though not learned here (`CogitaLibrary.isLent`). */
  const found = (id: string): Row | undefined => entities.get(id) ?? (lib.isLent(id) ? lib.entity(id) : undefined);
  return {
    teach,
    built: (data) => questionWithKits(resolveQuestionGraphic(data, graphic), put),
    entity: found,
    questions,
    question: (id) => byQuestion.get(id),
    groups,
    docs: (kind) => [...docs.get(kind)!].map(([id, data]) => ({ id, data })),
    doc: (kind, id) => docs.get(kind)!.get(id),
    ownerKind: (id) => OWNER_KINDS.find((k) => docs.get(k)!.has(id)),
    own: (id) => !gone.has(id) && (planned.has(id) || plannedDocs.has(id) || lib.isOwn(id)),
    ref: (id) => {
      const e = found(id);
      return { id, name: lasting(id, e?.data, planned.get(id)?.marks), label: e === undefined ? id : entityLabel(e) };
    },
    docRef: (kind, id) => {
      const data = (LAYER_DOCS as readonly string[]).includes(kind) ? docs.get(kind as LayerDocKind)!.get(id) : plannedDocs.get(id) ?? lib.docs(kind).find((d) => d.id === id)?.data;
      return { id, name: lasting(id, data), label: str(data?.name) || id };
    }
  };
}

/* -- Hilfen ------------------------------------------------------------------------------------------------------------------ */

/**
 * Hat die Frage eine richtige Antwort, die die App bewertet? Eine Wahl ohne "correct" (Abstimmung, Vorhersage) und eine Karteikarte
 * nicht — ihre Antworten zählen nie für eine Gruppe (SPEC §2.4). 2026-12-26 — „Kilka z kilku" mit `"correct": []` hat eine: „Nichts
 * davon" (`noneRight`).
 */
export function hasCorrectAnswer(d: Data): boolean {
  const form = str(d.form) || 'text';
  if (form === 'flash') return false;
  if (form === 'one' || form === 'many') return choicesOf(d).correct.length > 0 || noneRight(d);
  if (form === 'text' || form === 'number' || form === 'date') return rawList(d.answers).length > 0 || d.params !== undefined || d.generate !== undefined;
  return true;
}

/** Ein kurzer Fingerabdruck (FNV-1a, 32 Bit, Basis 36) — für die Fragen eines Turms im Stempel (D31). */
const hash = (s: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36).padStart(7, '0').slice(-7);
};

const idsOf = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v])
  .map((x) => (typeof x === 'string' ? x : isObject(x) && typeof x.value === 'string' ? x.value : '')).map((x) => x.trim()).filter((x) => x !== '');

/** Die Basisfragen eines Turms ("about" nennt ihn), als Fingerabdrücke — sortiert, mit „." verbunden. */
function towerPrint(state: State, tower: string): string {
  return state.questions.filter((q) => !isBoundScope(q.scope) && idsOf(q.data.about).includes(tower)).map((q) => hash(q.id)).sort().join('.');
}

/** Wie viele Fassungen (alle Kontexte) eine Gruppe hat. */
const groupCount = (state: State, group: string): number => { const g = state.groups.get(group); return g === undefined ? 0 : g.base.length + g.bound.length; };

/** Was ein Dokument einer Schicht an Türmen und Gruppen verlinkt (für den Stempel). */
function linkedOf(state: State, kind: OwnerKind, data: Data, id: string): { towers: string[]; groups: string[] } {
  const towers = new Set<string>();
  const groups = new Set<string>();
  const add = (l: Links) => { for (const x of l.towers) towers.add(x); for (const g of l.groups) groups.add(g); };
  const question = (q: string | undefined) => { const g = q === undefined ? undefined : state.question(q)?.group; if (g !== undefined) groups.add(g); };
  if (kind === 'episode') {
    const ep = readEpisode(id, data);
    for (const x of [...ep.towers, ...(ep.introduces ?? [])]) towers.add(x);
    for (const s of ep.segments) add(s.links);
    for (const m of ep.markers) add(m.links);
    for (const c of ep.checkpoints) for (const g of c.groups ?? []) groups.add(g);
    for (const q of ep.questions) question(q.question);
  } else if (kind === 'worksheet') {
    const ws = readWorkspace(id, data);
    for (const p of ws.phases) for (const k of p.tasks) { add(k.links); for (const s of k.steps) question(s.question); question(k.final); question(k.formula); }
    /* 2026-12-13 (Arbeitsräume, P3) — dazu die Fragen des Inhalts, der Befunde und des Ergebnisses, die Türme und Gruppen der Methoden (alter Arkusz: nichts dazu). */
    for (const k of tasksOf(ws)) for (const c of taskItems(ws, k)) if (c.kind === 'question') question(c.question);
    for (const c of deliverableItems(ws)) if (c.kind === 'question') question(c.question);
    for (const m of ws.methods) { for (const x of m.towers) towers.add(x); for (const g of m.groups) groups.add(g); }
  } else {
    for (const it of readClassSession(id, data).items) { add(it.links); if (it.kind === 'question') question(it.question); }
  }
  return { towers: [...towers], groups: [...groups] };
}

/**
 * DER STEMPEL BEIM VERFASSEN (D31, `data._authored`): je verlinkter Gruppe die Zahl ihrer Fassungen, je verlinktem Turm der
 * Fingerabdruck seiner Basisfragen — auf dem Stand nach `plan`. Der Import schreibt ihn für jedes neue oder geänderte Odcinek,
 * Arkusz und Zajęcia; die Editoren (P2–P4) nach dem Speichern: `{ ...data, _authored: authoredStamp(lib, kind, data, id) }`.
 */
export function authoredStamp(lib: CogitaLibrary, kind: OwnerKind, data: Data, id: string, plan?: LayerPlan, at = new Date().toISOString()): AuthoredStamp {
  return stampIn(stateOf(lib, plan), kind, data, id, at);
}

function stampIn(state: State, kind: OwnerKind, data: Data, id: string, at: string): AuthoredStamp {
  const linked = linkedOf(state, kind, data, id);
  const groups: Record<string, number> = {};
  const towers: Record<string, string> = {};
  for (const g of linked.groups) groups[g] = groupCount(state, g);
  for (const x of linked.towers) if (state.entity(x) !== undefined) towers[x] = towerPrint(state, x);
  return { at, groups, towers };
}

/** Wie stark sich zwei Fingerabdrücke eines Turms unterscheiden (0…1): Geänderte durch die grössere Menge. */
const towerShift = (before: string, now: string): number => {
  const a = new Set(before === '' ? [] : before.split('.'));
  const b = new Set(now === '' ? [] : now.split('.'));
  if (a.size === 0 && b.size === 0) return 0;
  let differ = 0;
  for (const x of a) if (!b.has(x)) differ += 1;
  for (const x of b) if (!a.has(x)) differ += 1;
  return differ / Math.max(a.size, b.size, 1);
};
/** Ab diesem Anteil hat sich ein Turm „wesentlich" geändert (D31). */
export const TOWER_SHIFT = 0.25;

/* -- Die Zeitleiste eines Odcinek -------------------------------------------------------------------------------------------- */

interface Placed { readonly key: number | null; readonly groups: readonly string[] }

/**
 * Wo im Odcinek etwas liegt: in Sekunden, wenn alle Segmente ihre Zeit haben (eine Datei mit Kapiteln oder Segmente mit bekannter
 * Dauer), sonst nach der Folge der Segmente (Zeitpunkte sind dann unbekannt: `null` — sie zählen überall, damit nichts falsch fällt).
 */
function timelineOf(ep: Episode, durationOf: (media: string | undefined) => number | null): {
  segment: (i: number) => number | null; segmentEnd: (i: number) => number | null; at: (t: number) => number | null; total: number | null;
} {
  const single = ep.media !== undefined;
  const n = ep.segments.length;
  const start: (number | null)[] = new Array(n).fill(null);
  const end: (number | null)[] = new Array(n).fill(null);
  const fileTotal = single ? durationOf(ep.media) : null;
  for (let i = 0; i < n; i += 1) {
    const s = ep.segments[i]!;
    if (single) {
      start[i] = s.from ?? (i === 0 ? 0 : end[i - 1] ?? null);
    } else {
      start[i] = i === 0 ? 0 : end[i - 1] ?? null;
    }
    if (single) end[i] = s.to ?? null;
    else { const d = durationOf(s.media); end[i] = start[i] === null || d === null ? null : start[i]! + d; }
  }
  if (single) for (let i = 0; i < n; i += 1) if (end[i] === null) end[i] = i + 1 < n ? ep.segments[i + 1]!.from ?? null : fileTotal;
  const timed = ep.kind !== 'story' && (n === 0 ? single : start.every((x) => x !== null));
  const total = single ? fileTotal : n > 0 && end.every((x) => x !== null) ? end[n - 1]! : null;
  return {
    segment: (i) => (timed ? start[i] ?? null : i),
    segmentEnd: (i) => (timed ? end[i] ?? Number.POSITIVE_INFINITY : i + 0.5),
    at: (tm) => (timed ? tm : null),
    total
  };
}

/* -- Die Prüfung ------------------------------------------------------------------------------------------------------------- */

function check(state: State, media: LayerMedia | undefined): LayerIssue[] {
  const out: LayerIssue[] = [];
  const add = (code: string, weight: LayerWeight, message: string, ids: readonly string[], entity?: LayerRef, fixParams?: Record<string, string | number>) => {
    out.push({ code, weight, message, fix: t(`worldChecks.${code}.fix`, fixParams), ids, ...(entity === undefined ? {} : { entity }) });
  };
  const what = (sort: string, name: string): string => t(`worldChecks.layer.what.${sort}`, { name });
  const docTitle = (kind: DocKind, id: string): string => t('worldChecks.layer.doc', { kind: DOC_LABEL[kind], name: quoted(state.docRef(kind, id).label) });
  const nameOfEntity = (id: string): string => (state.entity(id) === undefined ? id : quoted(state.ref(id).label));

  /* 2026-12-28 — a question only predicted ("predict": true on every step that asks it) counts nowhere on purpose: it has a right answer, but needs no group. */
  const steps = { predicted: new Set<string>(), counted: new Set<string>() };
  for (const f of state.docs('flow')) {
    const graph = isObject(f.data.graph) ? f.data.graph : {};
    for (const n of Array.isArray(graph.nodes) ? graph.nodes : []) {
      if (!isObject(n) || n.type !== 'question' || !isObject(n.config)) continue;
      const q = state.question(str(n.config.of) || str(n.config.card));
      if (q !== undefined) (n.config.predict === true ? steps.predicted : steps.counted).add(q.id);
    }
  }

  /* -- Gebundene Fragen ------------------------------------------------------------------------------------------------------ */
  for (const q of state.questions) {
    if (!isBoundScope(q.scope) || !state.own(q.id)) continue;
    const me = state.ref(q.id);
    const name = quoted(me.label);
    const groupIds = q.group === undefined ? [] : [`group:${q.group}`];
    const ownerKind = q.owner === undefined ? undefined : state.ownerKind(q.owner);
    if (q.owner === undefined) add('layer.boundNoOwner', 'must', t('worldChecks.layer.boundNoOwner.message', { name, scope: q.scope }), [q.id, ...groupIds], me);
    else if (ownerKind === undefined) add('layer.boundNoOwner', 'must', t('worldChecks.layer.boundNoOwner.messageGone', { name, owner: q.owner }), [q.id, q.owner, ...groupIds], me);
    else if (ownerKind !== ownerKindOf(q.scope)) {
      add('layer.ownerMismatch', 'must', t('worldChecks.layer.ownerMismatch.message', { name, scope: q.scope, owner: docTitle(ownerKind, q.owner!), want: DOC_LABEL[ownerKindOf(q.scope)] }), [q.id, q.owner!, ...groupIds], me);
    }
    if (!hasCorrectAnswer(q.data)) continue;
    /* 2026-12-26 — a vote written before that day may carry `"correct": []`: without a group it stays a vote, nothing blocks its file. */
    if (q.group === undefined && noneRight(q.data)) continue;
    if (q.group === undefined && steps.predicted.has(q.id) && !steps.counted.has(q.id)) continue;
    /*
      2026-12-23 (WORKSHEET S9, order §9.3) — A QUESTION OF A LABORATORY (bound to a worksheet) may be linked with nothing or with a group
      that has no normal question: then it counts only in its laboratory, or its group cannot be reviewed outside. Said as a note (same
      codes, weight info), never a must; stories and classes keep their rules.
    */
    const lab = q.scope === 'worksheet';
    if (q.group === undefined) {
      if (lab) out.push({ code: 'layer.boundNoGroup', weight: 'info', message: t('cogitaWorkspace.labNote.noGroup', { name }), fix: t('cogitaWorkspace.labNote.noGroupFix'), ids: [q.id], entity: me });
      else add('layer.boundNoGroup', 'must', t('worldChecks.layer.boundNoGroup.message', { name }), [q.id], me);
    } else if ((state.groups.get(q.group)?.base.length ?? 0) === 0) {
      if (lab) out.push({ code: 'layer.boundNoBase', weight: 'info', message: t('cogitaWorkspace.labNote.noBase', { name, group: quoted(q.group) }), fix: t('cogitaWorkspace.labNote.noBaseFix'), ids: [q.id, `group:${q.group}`], entity: me });
      else add('layer.boundNoBase', 'must', t('worldChecks.layer.boundNoBase.message', { name, group: quoted(q.group) }), [q.id, `group:${q.group}`], me);
    }
  }

  /*
    -- Abläufe der Basis, die eine gebundene Frage nennen (D38) ----------------------------------------------------------------
    2026-12-13 (Geschichten) — der Ablauf eines Odcinek darf dessen eigene gebundene Fragen stellen (`askableInFlow`): für sie keine
    Meldung. Eine gebundene Frage eines ANDEREN Besitzers bleibt hier gemeldet, bis die Prüfungen der Geschichten sie übernehmen.
  */
  const bindings = episodeBindings(state.docs('episode'), state.docs('flow'));
  for (const f of state.docs('flow')) {
    if (!state.own(f.id)) continue;
    /* 2026-12-13 (Geschichten, P4) — im Ablauf eines Odcinek meldet `story.otherOwner` (storyChecks.ts) die Fragen fremder Besitzer. */
    if (isEpisodeFlow(bindings, f.id)) continue;
    const mine = episodesOfFlow(bindings, f.id);
    const graph = isObject(f.data.graph) ? f.data.graph : {};
    const named = new Set<string>();
    for (const n of Array.isArray(graph.nodes) ? graph.nodes : []) {
      if (!isObject(n) || !isObject(n.config)) continue;
      const ids = n.type === 'question' ? [str(n.config.of), str(n.config.card)] : n.type === 'scene' ? idsOf(n.config.asks) : [];
      for (const id of ids) {
        const q = id === '' ? undefined : state.question(id);
        if (q === undefined || !isBoundScope(q.scope)) continue;
        if (q.scope === 'narrative' && q.owner !== undefined && mine.includes(q.owner)) continue;
        named.add(id);
      }
    }
    const path = state.docRef('flow', f.id);
    for (const id of named) add('layer.boundInBaseFlow', 'should', t('worldChecks.layer.boundInBaseFlow.message', { name: nameOfEntity(id), path: quoted(path.label) }), [id, f.id], state.ref(id));
  }

  /* -- Gemeinsam: Verweise und Fragen eines Dokuments ------------------------------------------------------------------------- */
  /* 2026-12-26 — a tower of another world ("@@…") may stand here: as a need it binds (`worlds/outerRefs.ts`), after a cut it stands wherever it stood
     (`worlds/cut/plan.ts`). Whether it exists there, `worlds/outerChecks.ts` says. */
  const goneLinks = (l: Links, into: string[]) => {
    for (const x of l.towers) if (state.entity(x) === undefined && !isCross(x)) into.push(what('tower', x));
    for (const g of l.groups) if (!state.groups.has(g)) into.push(what('group', quoted(g)));
    for (const s of l.slides) if (state.entity(s) === undefined) into.push(what('slide', s));
  };
  /** Eine Frage, die ein Dokument nennt: es gibt sie, und ist sie gebunden, dann an dieses Dokument. */
  const askedQuestion = (q: string | undefined, docId: string, gone: string[], foreign: string[]) => {
    if (q === undefined) return;
    const hit = state.question(q);
    if (hit === undefined) { gone.push(what('question', q)); return; }
    if (isBoundScope(hit.scope) && hit.owner !== undefined && hit.owner !== docId) foreign.push(quoted(state.ref(q).label));
  };
  const report = (kind: OwnerKind, id: string, gone: readonly string[], foreign: readonly string[]) => {
    const me = state.docRef(kind, id);
    if (gone.length > 0) add('layer.linkGone', 'must', t('worldChecks.layer.linkGone.message', { doc: docTitle(kind, id), list: listOf(gone, 8), count: gone.length }), [id], me);
    if (foreign.length > 0) add('layer.otherOwner', 'must', t('worldChecks.layer.otherOwner.message', { doc: docTitle(kind, id), list: listOf(foreign), count: foreign.length }), [id], me);
  };
  /* Der Stempel beim Verfassen gegen heute (D31). */
  const baseChanged = (kind: OwnerKind, id: string, stamp: AuthoredStamp | undefined) => {
    if (stamp === undefined) return;
    const lines: string[] = [];
    const groups: string[] = [];
    for (const [g, before] of Object.entries(stamp.groups)) {
      const now = groupCount(state, g);
      if (now < before) { lines.push(t('worldChecks.layer.baseChanged.group', { group: quoted(g), before, now })); groups.push(`group:${g}`); }
    }
    for (const [tower, before] of Object.entries(stamp.towers)) {
      if (state.entity(tower) === undefined) continue;
      const shift = towerShift(before, towerPrint(state, tower));
      if (shift >= TOWER_SHIFT) lines.push(t('worldChecks.layer.baseChanged.tower', { tower: nameOfEntity(tower), share: Math.round(shift * 100) }));
    }
    if (lines.length > 0) add('layer.baseChanged', 'should', t('worldChecks.layer.baseChanged.message', { doc: docTitle(kind, id), list: lines.join('; '), at: stamp.at.slice(0, 10) }), [id, ...groups], state.docRef(kind, id));
  };

  /* -- Medien ---------------------------------------------------------------------------------------------------------------- */
  const mediaDoc = (id: string): MediaDoc | null => { const d = state.doc('media', id); return d === undefined ? null : readMediaDoc(id, d); };
  const mediaState = (m: MediaDoc): LayerMediaState => media?.get(m.id) ?? (m.package === undefined ? undefined : media?.get(m.package)) ?? (m.file === undefined ? 'missing' : 'ok');
  /* 2026-12-13 (S15) — Zeiten nur gegen ein Medium, dessen Datei da ist. */
  const durationOf = (id: string | undefined): number | null => { const m = id === undefined ? null : mediaDoc(id); return m === null || mediaState(m) !== 'ok' ? null : m.duration; };

  /* -- Odcinki --------------------------------------------------------------------------------------------------------------- */
  for (const d of state.docs('episode')) {
    if (!state.own(d.id)) continue;
    const ep = readEpisode(d.id, d.data);
    const me = state.docRef('episode', d.id);
    const doc = docTitle('episode', d.id);
    const gone: string[] = [];
    const foreign: string[] = [];
    for (const x of [...ep.towers, ...(ep.needs ?? []), ...(ep.introduces ?? [])]) if (state.entity(x) === undefined && !isCross(x)) gone.push(what('tower', x));
    /*
      2026-12-13 (Geschichten) — ein Odcinek, der einen Ablauf spielt: seine Haltepunkte stehen nach Schritten, seine Medien an den Schritten.
      Hier nur, was für jeden Odcinek gilt (Türme, gestellte Fragen, Stand beim Verfassen); den Rest prüfen die Prüfungen der Geschichten.
    */
    if (isFlowEpisode(ep)) {
      for (const q of ep.questions) askedQuestion(q.question, d.id, gone, foreign);
      report('episode', d.id, gone, foreign);
      baseChanged('episode', d.id, ep.authored);
      continue;
    }
    const segIds = new Set(ep.segments.map((s) => s.id));
    for (const s of ep.segments) { goneLinks(s.links, gone); for (const sl of s.slides) if (state.entity(sl) === undefined) gone.push(what('slide', sl)); }
    for (const m of ep.markers) goneLinks(m.links, gone);
    for (const c of ep.checkpoints) {
      if (c.after !== undefined && !segIds.has(c.after)) gone.push(what('segment', c.after));
      for (const g of c.groups ?? []) if (!state.groups.has(g)) gone.push(what('group', quoted(g)));
    }
    for (const q of ep.questions) {
      askedQuestion(q.question, d.id, gone, foreign);
      if (q.after !== undefined && !segIds.has(q.after)) gone.push(what('segment', q.after));
    }

    /* Medien: eine Datei mit Marken, oder je Segment eine; Text und Folien (`story`) brauchen keine. */
    const used: { ref: string; where: string }[] = [];
    if (ep.media !== undefined) used.push({ ref: ep.media, where: '' });
    for (const s of ep.segments) if (s.media !== undefined) used.push({ ref: s.media, where: s.id });
    if (ep.kind !== 'story') {
      if (used.length === 0) add('layer.mediaMissing', 'must', t('worldChecks.layer.mediaMissing.messageNone', { doc }), [d.id], me);
      else if (ep.media === undefined) {
        const bare = ep.segments.filter((s) => s.media === undefined).map((s) => s.id);
        if (bare.length > 0) add('layer.mediaMissing', 'must', t('worldChecks.layer.mediaMissing.messageSegments', { doc, list: listOf(bare), count: bare.length }), [d.id], me);
      }
    }
    for (const u of used) {
      const m = mediaDoc(u.ref);
      const where = u.where === '' ? doc : t('worldChecks.layer.inSegment', { doc, segment: u.where });
      if (m === null) { add('layer.mediaMissing', 'must', t('worldChecks.layer.mediaMissing.messageGone', { where, media: u.ref }), [d.id], me); continue; }
      const st = mediaState(m);
      const mediaName = quoted(m.name);
      /* 2026-12-13 (S15) — erklärt, aber ohne Datei: ein Hinweis (die Datei kommt mit demselben JSON später). */
      if (st === 'missing') add('layer.mediaNoFile', 'info', t('worldChecks.layer.mediaNoFile.message', { where, media: mediaName, path: m.package ?? '—' }), [d.id, m.id], me);
      if (st === 'unreadable') add('layer.mediaUnreadable', 'must', t('worldChecks.layer.mediaUnreadable.message', { where, media: mediaName }), [d.id, m.id], me);
    }

    /* Zeiten hinter dem Ende des Mediums. */
    const line = timelineOf(ep, durationOf);
    if (line.total !== null && ep.kind !== 'story') {
      const end = Math.ceil(line.total);
      const late: string[] = [];
      for (const m of ep.markers) if (m.at > end) late.push(t('worldChecks.layer.timed.marker', { id: m.id, at: timeText(m.at) }));
      for (const c of ep.checkpoints) if (c.at !== undefined && c.at > end) late.push(t('worldChecks.layer.timed.checkpoint', { id: c.id, at: timeText(c.at) }));
      for (const q of ep.questions) if (q.at !== undefined && q.at > end) late.push(t('worldChecks.layer.timed.question', { id: q.question, at: timeText(q.at) }));
      if (ep.media !== undefined) for (const s of ep.segments) for (const x of [s.from, s.to]) if (x !== undefined && x > end) late.push(t('worldChecks.layer.timed.segment', { id: s.id, at: timeText(x) }));
      if (late.length > 0) add('layer.markerPastEnd', 'must', t('worldChecks.layer.markerPastEnd.message', { doc, list: listOf(late, 8), duration: timeText(line.total) }), [d.id], me);
    }

    /* Haltepunkte: was seit dem vorigen verlinkt wurde (D10); genannte Gruppen müssen vorher verlinkt sein. */
    const placed: Placed[] = [];
    ep.segments.forEach((s, i) => placed.push({ key: line.segment(i), groups: s.links.groups }));
    for (const m of ep.markers) placed.push({ key: line.at(m.at), groups: m.links.groups });
    const segIndex = new Map(ep.segments.map((s, i) => [s.id, i] as const));
    const keyOfPoint = (p: { after?: string; at?: number }): number | null => {
      if (p.after !== undefined) { const i = segIndex.get(p.after); return i === undefined ? null : line.segmentEnd(i); }
      return p.at === undefined ? Number.POSITIVE_INFINITY : line.at(p.at);
    };
    for (const q of ep.questions) { const g = state.question(q.question)?.group; if (g !== undefined) placed.push({ key: keyOfPoint(q), groups: [g] }); }
    const cps = ep.checkpoints.map((c, i) => ({ c, i, key: keyOfPoint(c) }))
      .sort((a, b) => (a.key ?? Number.POSITIVE_INFINITY) - (b.key ?? Number.POSITIVE_INFINITY) || a.i - b.i);
    let prev = Number.NEGATIVE_INFINITY;
    for (const { c, key } of cps) {
      const k = key ?? Number.POSITIVE_INFINITY;
      const upTo = placed.filter((p) => p.key === null || p.key <= k);
      const window = upTo.filter((p) => p.key === null || p.key > prev);
      const groups = c.groups ?? [...new Set(window.flatMap((p) => p.groups))];
      const label = c.name === undefined ? c.id : `${c.id} (${c.name})`;
      if (groups.length === 0) add('layer.checkpointEmpty', 'should', t('worldChecks.layer.checkpointEmpty.message', { doc, checkpoint: quoted(label) }), [d.id], me);
      else if (c.groups !== undefined) {
        const earlier = new Set(upTo.flatMap((p) => p.groups));
        const loose = c.groups.filter((g) => !earlier.has(g) && state.groups.has(g));
        if (loose.length > 0) add('layer.checkpointUnlinked', 'should', t('worldChecks.layer.checkpointUnlinked.message', { doc, checkpoint: quoted(label), list: listOf(loose.map(quoted)), count: loose.length }), [d.id, ...loose.map((g) => `group:${g}`)], me);
      }
      if (key !== null) prev = Math.max(prev, k);
    }

    /* Segmente und Marken ohne Verweis — ein Hinweis je Odcinek. */
    const empty = (l: Links) => l.towers.length === 0 && l.groups.length === 0 && l.slides.length === 0;
    /* Ein Kapitel einer Datei ist verlinkt, wenn eine verlinkte Marke in ihm liegt (dann tragen die Marken die Verweise). */
    const markedIn = (i: number): boolean => {
      const from = line.segment(i);
      const to = line.segmentEnd(i);
      return ep.media !== undefined && from !== null && to !== null && ep.markers.some((m) => !empty(m.links) && m.at >= from && m.at < to);
    };
    const bare = [...ep.segments.filter((s, i) => empty(s.links) && s.slides.length === 0 && !markedIn(i)).map((s) => s.id), ...ep.markers.filter((m) => empty(m.links)).map((m) => `${m.id} (${timeText(m.at)})`)];
    if (bare.length > 0) add('layer.unlinked', 'info', t('worldChecks.layer.unlinked.message', { doc, list: listOf(bare, 8), count: bare.length }), [d.id], me);

    report('episode', d.id, gone, foreign);
    baseChanged('episode', d.id, ep.authored);
  }

  /*
    -- Arbeitsräume (2026-12-13, P3): was ein Arkusz über die alten Schlüssel hinaus nennt ---------------------------------------
    Ein alter Arkusz hat davon nichts: hier kommt für ihn nichts dazu (seine Befunde bleiben Wort für Wort dieselben).
  */
  const workspaceLinks = (ws: Workspace, docId: string, gone: string[], foreign: string[]) => {
    const legacy = new Set(tasksOf(ws).flatMap((k) => legacyItems(k).map((c) => c.question)));
    const items: ContentItem[] = [...tasksOf(ws).flatMap((k) => taskItems(ws, k)), ...deliverableItems(ws)];
    /* Fragen des neuen Inhalts: an einen anderen Besitzer gebunden → otherOwner; fehlt eine, meldet es `workspace.questionMissing`. */
    const asked = new Set<string>();
    for (const c of items) {
      if (c.kind !== 'question' || legacy.has(c.question) || asked.has(c.question)) continue;
      asked.add(c.question);
      const hit = state.question(c.question);
      if (hit !== undefined && isBoundScope(hit.scope) && hit.owner !== undefined && hit.owner !== docId) foreign.push(quoted(state.ref(c.question).label));
    }
    const seen = new Set<string>();
    const lost = (line: string) => { if (!seen.has(line)) { seen.add(line); gone.push(line); } };
    const slide = (s: string) => { if (state.entity(s) === undefined) lost(what('slide', s)); };
    const flow = (f: string) => { if (state.doc('flow', f) === undefined) lost(what('flow', f)); };
    for (const c of items) { if (c.kind === 'slide') c.slides.forEach(slide); if (c.kind === 'flow') flow(c.flow); }
    for (const m of ws.methods) {
      for (const x of m.towers) if (state.entity(x) === undefined) lost(what('tower', x));
      for (const g of m.groups) if (!state.groups.has(g)) lost(what('group', quoted(g)));
      m.slides.forEach(slide);
      m.flows.forEach(flow);
    }
    for (const r of ws.resources) {
      r.slides.forEach(slide);
      if (r.graphic !== undefined && state.doc('graphic', r.graphic) === undefined) lost(what('graphic', r.graphic));
      if (r.media !== undefined && mediaDoc(r.media) === null) lost(what('media', r.media));
    }
    /* 2026-12-13 (L5) — Bilder (Einführung, Aufgabe, Stück, Methode): ein Medium oder eine Grafik der Baza. */
    for (const { picture } of picturesOf(ws)) if (mediaDoc(picture.ref) === null && state.doc('graphic', picture.ref) === undefined) lost(what('media', picture.ref));
  };

  const workspaceRules = (ws: Workspace, raw: Data) => {
    const me = state.docRef('worksheet', ws.id);
    const doc = docTitle('worksheet', ws.id);
    const place = (at: string): string => {
      if (at === '') return t('worldChecks.workspace.at.brief');
      if (at === DELIVERABLE) return t('worldChecks.workspace.at.deliverable');
      const k = tasksOf(ws).find((x) => x.id === at);
      if (k !== undefined) return t('worldChecks.workspace.at.task', { name: quoted(k.title || k.id) });
      const f = ws.findings.find((x) => x.id === at);
      if (f !== undefined) return t('worldChecks.workspace.at.finding', { name: quoted(f.name) });
      const r = ws.resources.find((x) => x.id === at);
      if (r !== undefined) return t('worldChecks.workspace.at.resource', { name: quoted(r.name) });
      const m = ws.methods.find((x) => x.id === at);
      if (m !== undefined) return t('worldChecks.workspace.at.method', { name: quoted(m.name) });
      return quoted(at);
    };
    const put = (code: string, weight: WorkspaceLevel, message: string) => add(code, weight, message, [ws.id], me);

    /* Die Regeln des Graphen und des Inhalts — EINE Umsetzung (`workspace/`), hier nur in Worte gefasst. */
    const formOf = (ref: string): string | null => { const q = state.question(ref); return q === undefined ? null : str(q.data.form) || 'text'; };
    const takes = (ref: string, take: string): boolean => {
      const q = state.question(ref);
      /* 2026-12-21 (B1) — the scene as the card has it: a named graphic and the kits of this import, of the base, shipped. */
      const spec = q === undefined ? null : interactiveSpec(state.built(q.data), () => 0.5);
      return spec === null || takeReadable(spec, take);
    };
    const problems: WorkspaceProblem[] = [...validateWorkspace(ws), ...contentProblems(ws, formOf, takes)];
    for (const p of problems) {
      const list = p.code === 'workspace.cycle' || p.code === 'workspace.fromCycle' ? p.ids.join(' → ') : p.code === 'workspace.criteriaImpossible' ? p.ids.join('') : listOf([...p.ids], 8);
      const type = ws.findings.find((f) => f.id === p.at)?.type ?? '';
      const key = p.code === 'workspace.findingNoTask' && p.ids.length === 0 ? 'messageNone' : 'message';
      put(p.code, p.level, t(`worldChecks.${p.code}.${key}`, { doc, at: place(p.at), list, type }));
    }

    /* 2026-12-23 (WORKSHEET §9) — the rules of a bench (`benchProblems`): what a task lays out, a gate, what is recommended before. */
    const sheets = materialLookupFrom(() => state.docs('worksheet'));
    for (const p of benchProblems(ws, (ref) => sheets(ref) !== null)) {
      const short = p.code.slice('workspace.'.length);
      const message = t(`cogitaWorkspace.check.${short}.message`, { doc, at: place(p.at), list: listOf(p.ids.map((x) => quoted(x)), 8), pass: p.ids[0] ?? '', asked: p.ids[1] ?? '' });
      out.push({ code: p.code, weight: p.level, message, fix: t(`cogitaWorkspace.check.${short}.fix`), ids: [ws.id], entity: me });
    }
    /* 2026-12-13 (L9) — Aussagen, gemeinsames Material, Bilder (`labProblems`, dieselbe Umsetzung wie im Editor); Material über alle Arkusze der Baza. */
    for (const p of labProblems(ws, { formOf, lookup: materialLookupFrom(() => state.docs('worksheet')) })) {
      put(p.code, p.level, t(`worldChecks.${p.code}.message`, { doc, at: place(p.at), list: listOf(p.ids.map((x) => quoted(x)), 8) }));
    }

    /* 2026-12-13 (T9) — der Lernweg (nur Aufgaben mit "teach"): `teachProblems`, dieselbe Umsetzung wie im Editor. Seine ids sind Namen. */
    if (tasksOf(ws).some((k) => k.teach !== undefined && k.teach.off !== true)) {
      for (const p of teachProblems(ws, state.teach())) {
        const list = p.code === 'workspace.teachCycle' ? listOf(p.ids.map((x) => x), 4) : listOf(p.ids.map((x) => quoted(x)), 8);
        const key = p.code === 'workspace.teachNothing' && p.ids.length === 0 ? 'messageNone' : 'message';
        put(p.code, p.level, t(`worldChecks.${p.code}.${key}`, { doc, at: place(p.at), list }));
      }
    }

    /* Stellen der Bibliothek und leeres Material (`materialProblems`, P7-1 — dieselbe Regel wie im Editor): ohne Werk fällt die Stelle
       beim Lesen still weg; ein "work", das ein Eintrag dieser Baza ist, aber kein Werk, öffnet nichts. */
    const notWork = (work: string): boolean => { const e = state.entity(work); return e !== undefined && (e.kinds.includes('question') || !e.kinds.some(isBaseKind)); };
    const material = materialProblems(ws, raw, notWork);
    const bad = material.filter((p) => p.code === 'workspace.passageInvalid').map((p) => (p.ids.length === 0
      ? t('worldChecks.workspace.passage.noWork', { where: place(p.at) })
      : t('worldChecks.workspace.passage.notWork', { where: place(p.at), name: quoted(state.ref(p.ids[0] ?? '').label) })));
    if (bad.length > 0) put('workspace.passageInvalid', 'must', t('worldChecks.workspace.passageInvalid.message', { doc, list: bad.length > 8 ? t('worldChecks.listMore', { list: bad.slice(0, 8).join('; '), count: bad.length - 8 }) : bad.join('; ') }));
    for (const p of material) {
      if (p.code !== 'workspace.resourceEmpty') continue;
      put('workspace.resourceEmpty', 'should', t('worldChecks.workspace.resourceEmpty.message', { doc, list: listOf(p.ids.map((id) => quoted(ws.resources.find((r) => r.id === id)?.name ?? id))) }));
    }

    /* Medien des Materials: wie bei einem Odcinek — erklärt, aber ohne Datei ein Hinweis; eine Datei, die sich nicht öffnet, ein must. */
    for (const { at, picture } of picturesOf(ws)) {
      const m = mediaDoc(picture.ref);
      if (m === null) continue;
      const where = t('worldChecks.workspace.inPicture', { doc, at: place(at) });
      const st = mediaState(m);
      if (st === 'missing') add('layer.mediaNoFile', 'info', t('worldChecks.layer.mediaNoFile.message', { where, media: quoted(m.name), path: m.package ?? '—' }), [ws.id, m.id], me);
      if (st === 'unreadable') add('layer.mediaUnreadable', 'must', t('worldChecks.layer.mediaUnreadable.message', { where, media: quoted(m.name) }), [ws.id, m.id], me);
    }
    for (const r of ws.resources) {
      const m = r.media === undefined ? null : mediaDoc(r.media);
      if (m === null) continue;
      const where = t('worldChecks.workspace.inResource', { doc, resource: quoted(r.name) });
      const st = mediaState(m);
      if (st === 'missing') add('layer.mediaNoFile', 'info', t('worldChecks.layer.mediaNoFile.message', { where, media: quoted(m.name), path: m.package ?? '—' }), [ws.id, m.id], me);
      if (st === 'unreadable') add('layer.mediaUnreadable', 'must', t('worldChecks.layer.mediaUnreadable.message', { where, media: quoted(m.name) }), [ws.id, m.id], me);
    }
  };

  /* -- Arkusze --------------------------------------------------------------------------------------------------------------- */
  for (const d of state.docs('worksheet')) {
    if (!state.own(d.id)) continue;
    /* 2026-12-13 (Arbeitsräume) — gelesen als Arbeitsraum: der Teil des Arkusz ist Stück für Stück derselbe (`readWorkspace`). */
    const ws: Workspace = readWorkspace(d.id, d.data);
    const gone: string[] = [];
    const foreign: string[] = [];
    for (const p of ws.phases) for (const k of p.tasks) {
      goneLinks(k.links, gone);
      for (const s of k.steps) askedQuestion(s.question, d.id, gone, foreign);
      askedQuestion(k.final, d.id, gone, foreign);
      askedQuestion(k.formula, d.id, gone, foreign);
    }
    workspaceLinks(ws, d.id, gone, foreign);
    report('worksheet', d.id, gone, foreign);
    baseChanged('worksheet', d.id, ws.authored);
    workspaceRules(ws, d.data);
  }

  /* -- Zajęcia --------------------------------------------------------------------------------------------------------------- */
  for (const d of state.docs('classsession')) {
    if (!state.own(d.id)) continue;
    const cs: ClassSession = readClassSession(d.id, d.data);
    const gone: string[] = [];
    const foreign: string[] = [];
    for (const it of cs.items) {
      goneLinks(it.links, gone);
      if (it.kind === 'slides') for (const s of it.slides) if (state.entity(s) === undefined) gone.push(what('slide', s));
      if (it.kind === 'question') askedQuestion(it.question, d.id, gone, foreign);
      if (it.kind === 'flow') {
        const f = state.doc('flow', it.flow);
        if (f === undefined) gone.push(what('flow', it.flow));
        else {
          const steps = new Set((isObject(f.graph) && Array.isArray(f.graph.nodes) ? f.graph.nodes : []).map((n) => (isObject(n) ? str(n.id) : '')));
          for (const x of [it.from, it.to]) if (x !== undefined && !steps.has(x)) gone.push(what('step', x));
        }
      }
      if (it.kind === 'episode') {
        const e = state.doc('episode', it.episode);
        if (e === undefined) gone.push(what('episode', it.episode));
        else {
          const segs = new Set(readEpisode(it.episode, e).segments.map((s) => s.id));
          for (const x of [it.from, it.to]) if (x !== undefined && !segs.has(x)) gone.push(what('segment', x));
        }
      }
      if (it.kind === 'worksheet') {
        const w = state.doc('worksheet', it.worksheet);
        if (w === undefined) gone.push(what('worksheet', it.worksheet));
        else if (it.phase !== undefined && !readWorksheet(it.worksheet, w).phases.some((p) => p.id === it.phase)) gone.push(what('phase', it.phase));
      }
    }
    report('classsession', d.id, gone, foreign);
    baseChanged('classsession', d.id, cs.authored);
  }

  /* -- 2026-12-13 (Geschichten, P4) — Abläufe eines Odcinek, Medien an Schritten (`storyChecks.ts`, derselbe Stand) ------------------- */
  storyIssues({
    docs: (kind) => state.docs(kind),
    doc: (kind, id) => state.doc(kind, id),
    entity: (id) => state.entity(id),
    question: (id) => state.question(id),
    graded: hasCorrectAnswer,
    own: (id) => state.own(id),
    docRef: (kind, id) => state.docRef(kind, id),
    label: (id) => state.ref(id).label,
    mediaState,
    needs: (id) => state.teach().needs(id),
    /* 2026-12-24 (guardians order §7) — a tower: no question, and a base question is about it (`teach.ts` isTower). */
    isTower: (id) => state.teach().isTower(id)
  }, (code, weight, message, ids, entity, fixParams) => add(code, weight, message, ids, entity, fixParams), bindings);
  return out;
}

/**
 * 2026-12-13 (Geschichten, P4-2) — BLOCKIERT EIN BEFUND DEN IMPORT? Jedes `must` — ausser `story.otherOwner`: der Spieler überspringt einen
 * solchen Schritt sicher (wie bisher bei `layer.boundInBaseFlow`); die Kontrolle der Welt zeigt ihn als must, der Import warnt.
 */
export const blocksImport = (i: Pick<LayerIssue, 'code' | 'weight'>): boolean => i.weight === 'must' && i.code !== 'story.otherOwner';

/* -- Für den Import und für die Kontrolle ------------------------------------------------------------------------------------ */

/**
 * DIE PROBLEME EINES IMPORTS (D37): dieselben Regeln auf dem Stand nach dem Zapis — gemeldet wird nur, was dieser Plan berührt
 * (seine Einträge und Dokumente, was er löscht, und die Gruppen seiner Fragen vorher und nachher). `must` blockiert den Zapis.
 */
export function layerProblems(lib: CogitaLibrary, plan: LayerPlan, media?: LayerMedia): LayerIssue[] {
  const touched = new Set<string>([...plan.entities.map((e) => e.id), ...plan.docs.map((d) => d.id), ...(plan.removals ?? []).map((r) => r.id)]);
  for (const e of plan.entities) {
    for (const g of [readGroup(e.data.group), readGroup(lib.entity(e.id)?.data.group)]) if (g !== undefined) touched.add(`group:${g}`);
  }
  /* Ohne eine Spur der Schichten im Plan und in der Baza: nichts zu prüfen (alte Bazy bleiben so schnell wie bisher). */
  const layered = plan.docs.some((d) => d.kind === 'media' || d.kind === 'episode' || d.kind === 'worksheet' || d.kind === 'classsession')
    || plan.entities.some((e) => e.data.scope !== undefined || e.data.owner !== undefined)
    /* 2026-12-13 (Geschichten) — ein Ablauf mit Medien an Schritten oder "use": "episode" (`storyChecks.ts`). */
    || plan.docs.some((d) => d.kind === 'flow' && flowHasStory(d.data))
    || lib.docs('episode').length + lib.docs('worksheet').length + lib.docs('classsession').length > 0
    || lib.entities().some((e) => e.kinds.includes('question') && isBoundScope(readScope(e.data.scope)));
  if (!layered) return [];
  return check(stateOf(lib, plan), media).filter((i) => i.ids.some((id) => touched.has(id)));
}

/** DIE BEFUNDE DER SCHICHTEN für die Kontrolle einer Welt (`worldChecks.ts`) — alles Eigene der Baza. */
export function layerFindings(lib: CogitaLibrary, media?: LayerMedia): LayerIssue[] {
  return check(stateOf(lib), media);
}

/** Welche Kennungen von Fragen gebunden sind (für `worldChecks.ts`: diese Fragen prüft der Regelsatz hier, nicht `question.*`). */
export function boundQuestionIds(lib: CogitaLibrary): ReadonlySet<string> {
  const out = new Set<string>();
  for (const e of lib.entities()) if (e.kinds.includes('question') && isBoundScope(readScope(e.data.scope))) out.add(e.id);
  return out;
}

/** Für den Import: der Stempel eines Dokuments auf dem Stand nach dem Plan (D31). */
export function stampsFor(lib: CogitaLibrary, plan: LayerPlan, docs: readonly { readonly id: string; readonly kind: OwnerKind; readonly data: Data }[], at = new Date().toISOString()): Map<string, AuthoredStamp> {
  const out = new Map<string, AuthoredStamp>();
  if (docs.length === 0) return out;
  const state = stateOf(lib, plan);
  for (const d of docs) out.set(d.id, stampIn(state, d.kind, d.data, d.id, at));
  return out;
}
