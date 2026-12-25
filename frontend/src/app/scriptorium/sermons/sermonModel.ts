/**
 * KAZANIA, GERECHNET (2026-12-20) — ohne Browser, für den Arbeitsbereich, die öffentliche Seite, die Prüfung und die Abschrift für AI.
 *
 * <code>
 *   Kazanie       ein Text mit seinen Wygłoszenia. Der Text darf leer sein (nur das Nagranie): Tags, Konspekt, Materialien
 *                 hängen an ihm; Nagranie, Transkript und Berichtigungen am einzelnen Wygłoszenie.
 *   Struktur      ein Projekt mit Knoten (`work/workModel.ts`) — Rekolekcje → Tag → Variante (Hörer), Roraty → Tag, Cykl → Teil.
 *                 GEMEINSAMES steht einmal am Projekt oder am Knoten (Einführung, Konspekt, Czytania, Begriffe, Materialien)
 *                 und gilt für alles darunter: es wird gelesen, nie kopiert.
 *   Tags          Rodzaj, Hörer, Themen, Tag des Kirchenjahrs, Czytania — unabhängig von der Struktur; was die Struktur sagt
 *                 (Rodzaj und Themen des Ganzen, die Hörer der Variante), kommt dazu.
 * </code>
 */

import { isRevisionDraft } from '../../library/finished';
import { anyOverlap, parseBible, type BibleSpan } from '../../library/bible';
import { AUDIENCES, itemsOf, SERMON_KINDS, str, tagsOf, type EntryData, type LibEntry, type Lookup } from '../../library/libraryKinds';
import { ancestors, readWork, type Dimension, type WorkLook, type WorkModel, type WorkNode } from '../work/workModel';
import { deliveriesOf, secondsOf } from '../sermon';
import type { LitDay } from './litDayOf';
import { isBlock } from './blocks';

/** Was das Lesen braucht: alle Einträge (Knoten, Projekte), einer bei der Kennung, die Rückverweise. */
export type SermonLook = Lookup & WorkLook;

/** Die Werke, deren Teile Kazania sind — auch ohne Tags. */
const SERMON_PROJECTS: ReadonlySet<string> = new Set(['retreat', 'roraty', 'series']);

/** Was ein Kazanie beschreibt — geschrieben wird es im Reiter „Kazania“, nicht in den Daten des Textes. */
export const SERMON_TEXT_FIELDS: readonly string[] = ['kinds', 'audience', 'topics', 'about', 'litDay', 'litCycle', 'konspekt', 'materials', 'parallels'];

/* -- Einzelteile lesen ----------------------------------------------------------------------------- */

export interface Correction {
  readonly id: string;
  /** Wie geschrieben („6:12") und in Sekunden. */
  readonly time: string;
  readonly at: number | null;
  readonly quote: string;
  readonly was: string;
  readonly right: string;
  readonly kind: string;
  readonly proposed: boolean;
}

export const correctionsOf = (data: EntryData): Correction[] => itemsOf(data, 'corrections').map((c, i) => ({
  id: str(c, 'id') || `#${i + 1}`, time: str(c, 'at').trim(), at: secondsOf(str(c, 'at')), quote: str(c, 'quote').trim(), was: str(c, 'was').trim(), right: str(c, 'right').trim(),
  kind: str(c, 'kind'), proposed: str(c, 'proposed') === 'yes'
})).filter((c) => c.was !== '' || c.right !== '');

export interface Term { readonly term: string; readonly kind: string; readonly says: string }
export const termsOf = (data: EntryData): Term[] => itemsOf(data, 'terms').map((x) => ({ term: str(x, 'term').trim(), kind: str(x, 'kind'), says: str(x, 'says').trim() })).filter((x) => x.term !== '');

/* -- Die Stelle in einer Struktur -------------------------------------------------------------------- */

/** Die Dimension, die Hörer unterscheidet: so genannt, oder eine mit einem bekannten Hörerkreis. */
export const audienceDimension = (model: WorkModel): Dimension | undefined =>
  model.dimensions.find((d) => d.key === 'audience') ?? model.dimensions.find((d) => d.values.some((v) => AUDIENCES.some((a) => a.value === v.key)));

export interface Place {
  readonly model: WorkModel;
  readonly node: WorkNode;
  /** Von oben bis zum Knoten selbst. */
  readonly path: readonly WorkNode[];
}

const entryData = (node: WorkNode, look: WorkLook): EntryData => look.get(node.id)?.data ?? {};
/** Die Geschwister, die zusammen zählen („Tag 3 von 5"): ohne Varianten und ohne Zusätzliches (ein Knoten mit eigenem Hörerkreis). */
function counted(model: WorkModel, node: WorkNode, look: WorkLook): WorkNode[] {
  const list = node.parent === null ? model.roots : model.nodes.get(node.parent)?.children ?? [];
  return list.filter((n) => n.variant === '' && tagsOf(entryData(n, look), 'tags').length === 0);
}

/** Der Knoten der Reihe (der Tag), zu dem eine Stelle gehört — sie selbst oder der, dessen Variante sie ist. */
export function stepOf(place: Place, look: WorkLook): WorkNode | null {
  for (let i = place.path.length - 1; i >= 0; i -= 1) if (counted(place.model, place.path[i]!, look).includes(place.path[i]!)) return place.path[i]!;
  return null;
}

export interface Position { readonly index: number; readonly count: number; readonly level: string; readonly node: WorkNode }

/**
 * „TAG 3 VON 5". Eine Veröffentlichung trägt die Zahl mit (`seq`): sind erst zwei Tage öffentlich, bleibt der dritte der dritte.
 */
export function positionOf(place: Place, look: WorkLook): Position | null {
  const node = stepOf(place, look);
  if (node === null) return null;
  const level = place.model.levels[node.depth]?.name ?? '';
  const seq = entryData(node, look).seq;
  if (Array.isArray(seq) && typeof seq[0] === 'number' && typeof seq[1] === 'number') return { index: seq[0], count: seq[1], level, node };
  const row = counted(place.model, node, look);
  return row.length < 2 ? null : { index: row.indexOf(node) + 1, count: row.length, level, node };
}

/** Für wen eine Stelle ist: die Variante (nach der Dimension der Hörer) und die eigenen Tags jeder Ebene. */
export function placeAudience(place: Place, look: WorkLook): string[] {
  const dim = audienceDimension(place.model);
  const out: string[] = [];
  for (const node of place.path) {
    out.push(...tagsOf(entryData(node, look), 'tags'));
    const up = node.parent === null ? undefined : place.model.nodes.get(node.parent);
    if (node.variant === '' || dim === undefined || up?.split !== dim.key) continue;
    const value = dim.values.find((v) => v.key === node.variant);
    if (value !== undefined) out.push(AUDIENCES.some((a) => a.value === value.key) ? value.key : value.name);
  }
  return [...new Set(out)];
}

/* -- Gemeinsames ------------------------------------------------------------------------------------- */

/** Was an einer Stelle der Struktur für alles darunter gesagt ist. */
export interface SharedPart {
  readonly id: string;
  readonly kind: 'project' | 'node';
  readonly title: string;
  readonly intro: string;
  readonly konspekt: string;
  readonly readings: string;
  readonly terms: readonly Term[];
  readonly materials: readonly Record<string, unknown>[];
}

export const SHARED_FIELDS = ['intro', 'konspekt', 'readings', 'terms', 'materials'] as const;

function sharedOf(entry: LibEntry | undefined, kind: 'project' | 'node'): SharedPart | null {
  if (entry === undefined) return null;
  const d = entry.data;
  const part: SharedPart = {
    id: entry.id, kind, title: str(d, 'title').trim(), intro: str(d, 'intro').trim(), konspekt: str(d, 'konspekt').trim(), readings: str(d, 'readings').trim(),
    terms: termsOf(d), materials: itemsOf(d, 'materials')
  };
  return part.intro === '' && part.konspekt === '' && part.readings === '' && part.terms.length === 0 && part.materials.length === 0 ? null : part;
}

/** Was für ein Kazanie an dieser Stelle gilt: vom Ganzen bis zu seinem Knoten, in dieser Reihenfolge. */
export function sharedAt(place: Pick<Place, 'model' | 'path'>, look: SermonLook): SharedPart[] {
  return [sharedOf(look.get(place.model.project.id) ?? place.model.project, 'project'), ...place.path.map((n) => sharedOf(look.get(n.id), 'node'))]
    .filter((p): p is SharedPart => p !== null);
}

/* -- Ein Kazanie --------------------------------------------------------------------------------------- */

export interface Sermon {
  readonly id: string;
  readonly text: LibEntry;
  /** Die Wygłoszenia, das neueste zuerst; `main`: das, was zählt, wenn nichts gewählt ist (das neueste mit Nagranie oder Zapis). */
  readonly deliveries: readonly LibEntry[];
  readonly main: LibEntry | null;
  readonly title: string;
  readonly date: string;
  readonly occasion: string;
  readonly where: string;
  readonly kinds: readonly string[];
  readonly audience: readonly string[];
  readonly topics: readonly string[];
  readonly litDay: string;
  readonly litCycle: string;
  /** Der Name einer eigenen Feier der Liturgia (sonst kennt ihn `litDay.ts`). */
  readonly litTitle: string;
  readonly litByHand: boolean;
  /** Seine Czytania und die der Struktur, als Text und als Stellen. */
  readonly readings: string;
  readonly spans: readonly BibleSpan[];
  readonly places: readonly Place[];
}

export const recordingsOf = (data: EntryData): Record<string, unknown>[] => itemsOf(data, 'recordings');
export const hasRecording = (d: LibEntry): boolean => recordingsOf(d.data).length > 0 || str(d.data, 'audio') !== '' || str(d.data, 'video') !== '';
const hasSaid = (d: LibEntry): boolean => hasRecording(d) || str(d.data, 'transcript') !== '';

/** Die Wygłoszenia eines Kazanie — ohne Lekcje in Klassen (0134: dieselbe Art, eine andere Sache). */
export const sermonDeliveries = (text: LibEntry, look: Lookup): LibEntry[] => deliveriesOf(text, look).filter((d) => str(d.data, 'classArea') === '');

/** Jede Struktur dieses Speichers mit Kazania — als Modell, einmal je Stand. */
const models = new WeakMap<object, { revision: number; size: number; byText: Map<string, Place[]>; list: WorkModel[] }>();

function structuresIn(look: SermonLook): { byText: ReadonlyMap<string, readonly Place[]>; list: readonly WorkModel[] } {
  const all = look.all();
  const hit = models.get(look);
  if (hit !== undefined && hit.revision === (look.revision ?? 0) && hit.size === all.length) return hit;
  const byText = new Map<string, Place[]>();
  const list: WorkModel[] = [];
  for (const project of all) {
    /* 2026-12-25 — an index (an entrance) and a draft of a new version are no structures: places, "is a sermon", breadcrumbs,
       previous/next, counts, print and publishing all leave them out from here (`library/finished.ts`). */
    if (project.kind !== 'project' || str(project.data, 'projectType') === 'index' || isRevisionDraft(project)) continue;
    const model = readWork(project, look);
    list.push(model);
    for (const node of model.nodes.values()) {
      if (node.text === null) continue;
      byText.set(node.text, [...(byText.get(node.text) ?? []), { model, node, path: [...ancestors(model, node).reverse(), node] }]);
    }
  }
  const made = { revision: look.revision ?? 0, size: all.length, byText, list };
  models.set(look, made);
  return made;
}

export const placesOf = (textId: string, look: SermonLook): readonly Place[] => structuresIn(look).byText.get(textId) ?? [];

/** Ist dieses Projekt eine Struktur von Kazania? 2026-12-25 — only by its type (retreat, roraty, series): "has some kinds" no longer counts. */
export const isSermonProject = (project: LibEntry): boolean => SERMON_PROJECTS.has(str(project.data, 'projectType'));

/** Ist dieser Text ein Kazanie? Er hat ein Wygłoszenie, einen Rodzaj, einen liturgischen Tag — oder steht in einer Struktur von Kazania. */
export function isSermon(text: LibEntry, look: SermonLook): boolean {
  /* 2026-12-23 — a building block is not a sermon (sermons include it). */
  if (text.kind !== 'text' || isBlock(text) || isRevisionDraft(text)) return false;
  if (tagsOf(text.data, 'kinds').length > 0 || str(text.data, 'litDay') !== '' || str(text.data, 'konspekt') !== '') return true;
  return sermonDeliveries(text, look).length > 0 || placesOf(text.id, look).some((p) => isSermonProject(p.model.project));
}

const union = (...lists: readonly (readonly string[])[]): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const word of lists.flat()) if (!seen.has(word.toLowerCase())) { seen.add(word.toLowerCase()); out.push(word); }
  return out;
};

/** Vom Datum zum Tag — im Arbeitsbereich `litDayOf`; eine Veröffentlichung trägt den Tag fertig mit. */
export type DayOf = (date: string) => LitDay | null;
const noDay: DayOf = () => null;

export function sermonOf(text: LibEntry, look: SermonLook, dayOf: DayOf = noDay): Sermon {
  const d = text.data;
  const deliveries = sermonDeliveries(text, look);
  const main = deliveries.find(hasSaid) ?? deliveries[0] ?? null;
  const first = main?.data ?? {};
  const places = placesOf(text.id, look);
  const date = str(first, 'date') || str(d, 'date');
  const byHand = str(d, 'litDay').trim();
  const day = date === '' ? null : dayOf(date);
  const own = union(...[str(first, 'readings'), str(d, 'readings')].map((r) => (r.trim() === '' ? [] : [r.trim()])));
  const shared = places.flatMap((p) => sharedAt(p, look).map((s) => s.readings)).filter((r) => r !== '');
  const readings = own.join('; ') || union(shared).join('; ');
  const wholes = places.map((p) => look.get(p.model.project.id)?.data ?? p.model.project.data);
  return {
    id: text.id, text, deliveries, main, title: str(d, 'title').trim(), date,
    occasion: str(first, 'occasion') || str(d, 'occasion'), where: str(first, 'place') || str(d, 'place'),
    kinds: union(tagsOf(d, 'kinds'), ...wholes.map((w) => tagsOf(w, 'kinds')), ...wholes.map((w) => (str(w, 'projectType') === 'retreat' || str(w, 'projectType') === 'roraty' ? [str(w, 'projectType')] : []))),
    audience: union(tagsOf(d, 'audience'), ...places.map((p) => placeAudience(p, look))),
    topics: union(tagsOf(d, 'topics'), ...wholes.map((w) => tagsOf(w, 'topics'))),
    litDay: byHand || day?.key || '', litCycle: str(d, 'litCycle') || (byHand === '' || byHand === day?.key ? day?.cycle ?? '' : ''),
    litTitle: str(d, 'litTitle') || (byHand === '' || byHand === day?.key ? day?.title ?? '' : ''), litByHand: byHand !== '',
    readings, spans: parseBible([...own, ...union(shared)].join('; ')), places
  };
}

/** Alle Kazania, das neueste zuerst. */
export function sermonsIn(look: SermonLook, dayOf: DayOf = noDay): Sermon[] {
  return look.all().filter((e) => isSermon(e, look)).map((e) => sermonOf(e, look, dayOf)).sort((a, b) => (b.date || '0').localeCompare(a.date || '0') || a.title.localeCompare(b.title));
}

/** Die Strukturen mit Kazania: so genannte und jede, in der eines steht. */
/** 2026-12-23 — kinds of texts that are written, not preached: a project holding only these is no sermon structure. */
export const WRITTEN_TEXT_KINDS: ReadonlySet<string> = new Set(['article', 'devotion', 'meditation', 'catechesis', 'interview', 'booklet']);
/** Projects that are books whatever their chapters are (a chapter once given as a talk keeps the book a book). */
const BOOK_PROJECTS: ReadonlySet<string> = new Set(['book', 'article', 'collection', 'program']);
const preached = (text: LibEntry, look: SermonLook): boolean => {
  if (!isSermon(text, look)) return false;
  const kinds = tagsOf(text.data, 'kinds');
  return kinds.length === 0 || kinds.some((k) => !WRITTEN_TEXT_KINDS.has(k));
};

export function structuresOf(look: SermonLook): WorkModel[] {
  return structuresIn(look).list.filter((m) => isSermonProject(m.project)
    || (!BOOK_PROJECTS.has(str(m.project.data, 'projectType')) && [...m.nodes.values()].some((n) => n.text !== null && (() => { const x = look.get(n.text!); return x !== undefined && preached(x, look); })())));
}

/* -- Nachbarn in der Struktur --------------------------------------------------------------------------- */

const textsUnder = (node: WorkNode): WorkNode[] => [...(node.text === null ? [] : [node]), ...node.children.flatMap(textsUnder)];

export interface Around {
  readonly place: Place;
  readonly position: Position | null;
  /** Derselbe Tag für andere Hörer — und was sonst zu ihm gehört. */
  readonly sameStep: readonly WorkNode[];
  readonly previous: WorkNode | null;
  readonly next: WorkNode | null;
}

/**
 * WOHIN MAN VON HIER GEHT: der Tag davor und danach — in derselben Variante, wenn es sie dort gibt —, derselbe Tag für andere Hörer.
 * `open`: welche Texte dieser Leser öffnen kann.
 */
export function aroundOf(place: Place, look: SermonLook, open: (textId: string) => boolean): Around {
  const step = stepOf(place, look);
  const usable = (n: WorkNode) => n.text !== null && open(n.text);
  const row = step === null ? [] : counted(place.model, step, look);
  const at = step === null ? -1 : row.indexOf(step);
  const find = (from: number, by: number): WorkNode | null => {
    for (let i = from + by; i >= 0 && i < row.length; i += by) {
      const found = textsUnder(row[i]!).filter(usable);
      const same = found.find((n) => n.variant === place.node.variant) ?? found[0];
      if (same !== undefined) return same;
    }
    return null;
  };
  return {
    place, position: positionOf(place, look),
    sameStep: step === null ? [] : textsUnder(step).filter((n) => usable(n) && n.id !== place.node.id),
    previous: at < 0 ? null : find(at, -1), next: at < 0 ? null : find(at, 1)
  };
}

/** Wie eine Variante heisst („Kinder") — sonst der Titel des Knotens. */
export function variantName(place: { readonly model: WorkModel; readonly node: WorkNode }): string {
  const up = place.node.parent === null ? undefined : place.model.nodes.get(place.node.parent);
  const dim = place.model.dimensions.find((d) => d.key === up?.split);
  const value = dim?.values.find((v) => v.key === place.node.variant);
  return value === undefined ? place.node.title : AUDIENCES.find((a) => a.value === value.key)?.label ?? value.name;
}

/** Andere Kazania zur selben Stelle der Schrift — früher und später; nicht die der eigenen Struktur. */
export function sameReading(sermon: Sermon, all: readonly Sermon[]): Sermon[] {
  if (sermon.spans.length === 0) return [];
  const mine = new Set(sermon.places.map((p) => p.model.project.id));
  return all.filter((o) => o.id !== sermon.id && !o.places.some((p) => mine.has(p.model.project.id)) && anyOverlap(o.spans, sermon.spans));
}

/* -- Worte für Tags ---------------------------------------------------------------------------------------- */

export const kindLabel = (value: string): string => SERMON_KINDS.find((k) => k.value === value)?.label ?? value;
export const audienceLabel = (value: string): string => AUDIENCES.find((k) => k.value === value)?.label ?? value;

/** Die Zahl eines Knotens in seiner Reihe — [3, 5] — für eine Veröffentlichung, die erst einen Teil der Reihe zeigt. */
export function seqOf(model: WorkModel, node: WorkNode, look: WorkLook): [number, number] | null {
  const row = counted(model, node, look);
  const at = row.indexOf(node);
  return at < 0 || row.length < 2 ? null : [at + 1, row.length];
}
