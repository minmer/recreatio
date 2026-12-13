/**
 * 2026-12-11 — ZAJĘCIA, DAS MODELL (documentation/cogita-layers/DESIGN.md §4.5, SPEC §5) — rein (ohne React, ohne Netz).
 * <code>
 *   itemLinks          was ein Punkt verlinkt: seine eigenen Türme/Gruppen ∪ was er mitbringt (Folien → Fragen, die sie erklären,
 *                      und die Einheit, die sie zeigt; ein Ablaufstück → seine Einheit und seine Fragen; ein Odcinek-Stück → die
 *                      Verweise seiner Segmente und Marken; eine Arkusz-Phase → die Verweise ihrer Aufgaben; eine Frage → ihre Gruppe)
 *   stepsOf / advance  eine Leinwand, ein Punkt nach dem anderen; Folien eines Punktes je eine Seite
 *   lessonPartsOf      „Start z klasą": die Fragen der Zajęcia als Teile „Fragen nacheinander" einer gewöhnlichen Stunde
 *   countsForKnowledge eine Antwort in den Zajęciach zählt nur für einen erkannten Lernenden und nur, wenn die Frage eine richtige
 *                      Antwort hat — eine anonyme Stimme nie (D27)
 * </code>
 * Was ein Punkt mitbringt, wird nie gespeichert (nur seine eigenen `towers`/`groups`): es folgt der Basis, wenn sie sich ändert.
 */

import type { Card } from '../cardBasics';
import type { LessonQuestionsPart } from '../lesson/lessonTally';
import { mergeLinks, NO_LINKS, worksheetJson, type ClassSession, type Episode, type Links, type SessionItem, type SessionItemBody, type Worksheet } from '../layers/layers';
import { readWorkspace, taskItems, type Workspace } from '../workspace/workspace';

/* -- Was das Modell von der Basis wissen muss ---------------------------------------------------------------------------- */

/** Ein Ablauf, wie ihn die Zajęcia brauchen: seine Einheit (der Turm) und seine Schritte in der Folge des Graphen. */
export interface SessionFlow {
  readonly id: string;
  readonly name: string;
  readonly unit?: string;
  /** Schritte: Kennung, ob Folie (`show`/`expand`) oder Frage, und worauf sie zeigen (Kennung oder `@name`). */
  readonly steps: readonly { readonly id: string; readonly kind: 'slide' | 'question'; readonly of: string }[];
}

/** Eine Frage, wie die Zajęcia sie brauchen. */
export interface SessionQuestion {
  /** Die Kennung des Eintrags. */
  readonly id: string;
  /** Die Karte (fehlt: die Frage hat keine richtige Antwort — eine Abstimmung, nie gezählt). */
  readonly card: Card | null;
  /** Der Name der Gruppe (ohne `group:`) — fehlt: keine Gruppe. */
  readonly group?: string;
}

/** Die Basis, aus der Verweise abgeleitet werden (`sessionWorldOf` in `sessionWorld.ts`, in den Prüfungen von Hand). */
export interface SessionWorld {
  /** Ein Eintrag (Kennung oder `@name`) → seine Kennung, `null`: gibt es nicht. */
  entity(ref: string): string | null;
  flow(ref: string): SessionFlow | null;
  episode(ref: string): Episode | null;
  worksheet(ref: string): Worksheet | null;
  question(ref: string): SessionQuestion | null;
  /** Die Fragen (Kennungen), die eine Folie erklären (`explain`). */
  questionsOfSlide(slide: string): readonly string[];
  /** Die Türme (Einheiten der Abläufe), deren Ablauf diese Folie zeigt oder diese Frage stellt. */
  towersOf(entry: string): readonly string[];
}

/* -- Verweise ------------------------------------------------------------------------------------------------------------ */

const groupName = (g: string | undefined): string | undefined => (g === undefined ? undefined : g.startsWith('group:') ? g.slice('group:'.length) : g);

/** Die Gruppe einer Frage als Name (ohne `group:`). */
export const groupOfCard = (card: Pick<Card, 'group'> | null): string | undefined => groupName(card?.group);

/** Ein Turm als Kennung, wenn er sich auflösen lässt (sonst wie geschrieben — eine Prüfung meldet ihn). */
const towerIds = (world: SessionWorld, refs: readonly string[]): string[] => refs.map((r) => world.entity(r) ?? r);

const questionLinks = (world: SessionWorld, ref: string): Links => {
  const q = world.question(ref);
  if (q === null) return NO_LINKS;
  return { towers: [...world.towersOf(q.id)], groups: q.group === undefined ? [] : [q.group], slides: [] };
};

const slideLinks = (world: SessionWorld, refs: readonly string[]): Links => {
  const ids = refs.map((r) => world.entity(r) ?? r);
  return mergeLinks(...ids.map((s): Links => ({ towers: [...world.towersOf(s)], groups: [], slides: [s] })), ...ids.flatMap((s) => world.questionsOfSlide(s).map((q) => questionLinks(world, q))));
};

/** Die Schritte eines Ablaufs von `from` bis `to` (einschliesslich, in der Folge des Graphen); fehlen sie: alle. */
export function flowRange(flow: SessionFlow, from?: string, to?: string): SessionFlow['steps'] {
  const all = flow.steps;
  const a = from === undefined ? 0 : all.findIndex((s) => s.id === from);
  const b = to === undefined ? all.length - 1 : all.findIndex((s) => s.id === to);
  const start = a < 0 ? 0 : a;
  const end = b < 0 ? all.length - 1 : b;
  return end < start ? [] : all.slice(start, end + 1);
}

/** Die Segmente eines Odcinek von `from` bis `to` (einschliesslich); fehlen sie: alle. */
export function episodeRange(ep: Episode, from?: string, to?: string): Episode['segments'] {
  const all = ep.segments;
  const a = from === undefined ? 0 : all.findIndex((s) => s.id === from);
  const b = to === undefined ? all.length - 1 : all.findIndex((s) => s.id === to);
  const start = a < 0 ? 0 : a;
  const end = b < 0 ? all.length - 1 : b;
  return end < start ? [] : all.slice(start, end + 1);
}

/** Die Zeitspanne eines Ausschnitts (Kapitel mit `from`/`to`) — `null`: unbekannt (dann zählen alle Marken nur ohne Ausschnitt). */
const spanOf = (segs: Episode['segments']): { from: number; to: number } | null => {
  const froms = segs.map((s) => s.from).filter((x): x is number => x !== undefined);
  const tos = segs.map((s) => s.to).filter((x): x is number => x !== undefined);
  return froms.length === 0 || tos.length === 0 ? null : { from: Math.min(...froms), to: Math.max(...tos) };
};

function episodeLinks(world: SessionWorld, ep: Episode, from?: string, to?: string): Links {
  const whole = from === undefined && to === undefined;
  const segs = episodeRange(ep, from, to);
  const ids = new Set(segs.map((s) => s.id));
  const span = spanOf(segs);
  const marks = whole ? ep.markers : span === null ? [] : ep.markers.filter((m) => m.at >= span.from && m.at <= span.to);
  const asked = ep.questions.filter((q) => whole || (q.after !== undefined && ids.has(q.after)) || (q.at !== undefined && span !== null && q.at >= span.from && q.at <= span.to));
  return mergeLinks(
    whole ? { towers: [...ep.towers], groups: [], slides: [] } : NO_LINKS,
    ...segs.map((s) => mergeLinks(s.links, { towers: [], groups: [], slides: [...s.slides] })),
    ...marks.map((m) => m.links),
    ...asked.map((q) => questionLinks(world, q.question))
  );
}

/**
 * 2026-12-13 (Arbeitsräume, P7-2) — je Aufgabe (der Phase): ihre Verweise, die Türme und Gruppen ihrer Methoden, dann die Fragen ihres
 * Inhalts (`taskItems`: Inhalt → alte Stufen → Fragen der Befunde). Ein alter Arkusz: Verweise + Fragen der Schritte und des Endwerts wie
 * bisher, dazu jetzt auch die Formelfrage (sie wird in der Aufgabe gestellt).
 */
function worksheetLinks(world: SessionWorld, sheet: Worksheet, phase?: string): Links {
  const ws: Workspace = 'extended' in sheet ? (sheet as Workspace) : readWorkspace(sheet.id, worksheetJson(sheet));
  const phases = phase === undefined ? ws.phases : ws.phases.filter((p) => p.id === phase);
  const methodLinks = (ids: readonly string[]): Links => mergeLinks(...ws.methods.filter((m) => ids.includes(m.id)).map((m) => ({ towers: [...m.towers], groups: [...m.groups], slides: [] })));
  return mergeLinks(...phases.flatMap((p) => p.tasks.map((k) => mergeLinks(k.links, methodLinks(k.methods),
    ...taskItems(ws, k).flatMap((c) => (c.kind === 'question' ? [questionLinks(world, c.question)] : []))))));
}

/** Was ein Punkt mitbringt (ohne seine eigenen Verweise). */
export function derivedLinks(item: SessionItemBody, world: SessionWorld): Links {
  switch (item.kind) {
    case 'slides': return slideLinks(world, item.slides);
    case 'flow': {
      const f = world.flow(item.flow);
      if (f === null) return NO_LINKS;
      const steps = flowRange(f, item.from, item.to);
      return mergeLinks(
        { towers: f.unit === undefined ? [] : [world.entity(f.unit) ?? f.unit], groups: [], slides: [] },
        slideLinks(world, steps.filter((s) => s.kind === 'slide').map((s) => s.of)),
        ...steps.filter((s) => s.kind === 'question').map((s) => questionLinks(world, s.of))
      );
    }
    case 'episode': { const e = world.episode(item.episode); return e === null ? NO_LINKS : episodeLinks(world, e, item.from, item.to); }
    case 'worksheet': { const w = world.worksheet(item.worksheet); return w === null ? NO_LINKS : worksheetLinks(world, w, item.phase); }
    case 'question': return questionLinks(world, item.question);
  }
}

/** ALLES, WAS EIN PUNKT VERLINKT: seine eigenen Türme und Gruppen zuerst, dann was er mitbringt (Türme als Kennungen). */
export function itemLinks(item: SessionItem, world: SessionWorld): Links {
  const own: Links = { towers: towerIds(world, item.links.towers), groups: [...item.links.groups], slides: [...item.links.slides] };
  const got = derivedLinks(item, world);
  return mergeLinks(own, { ...got, towers: towerIds(world, got.towers) });
}

/** Was die ganzen Zajęcia verlinken („vorgestellte Themen, mit Fragen verbunden"). */
export const sessionLinks = (session: ClassSession, world: SessionWorld): Links => mergeLinks(...session.items.map((i) => itemLinks(i, world)));

/* -- Die Leinwand: ein Punkt nach dem anderen ---------------------------------------------------------------------------- */

/** Wo die Leinwand steht: der Punkt und (bei Folien) die Seite in ihm. */
export interface PresenterAt {
  readonly item: number;
  readonly page: number;
}

/** Wie viele Seiten ein Punkt hat: Folien je eine, ein Ablaufstück je Folie (mindestens eine), alles andere eine. */
export function stepsOf(item: SessionItem | undefined, world: SessionWorld | null): number {
  if (item === undefined) return 1;
  if (item.kind === 'slides') return Math.max(1, item.slides.length);
  if (item.kind === 'flow' && world !== null) {
    const f = world.flow(item.flow);
    return f === null ? 1 : Math.max(1, flowRange(f, item.from, item.to).filter((s) => s.kind === 'slide').length);
  }
  return 1;
}

/** Weiter (`+1`) oder zurück (`-1`): erst durch die Seiten des Punktes, dann zum nächsten; an den Enden bleibt sie stehen. */
export function advance(session: ClassSession, at: PresenterAt, delta: 1 | -1, world: SessionWorld | null): PresenterAt {
  const n = session.items.length;
  if (n === 0) return { item: 0, page: 0 };
  const item = Math.min(Math.max(0, at.item), n - 1);
  const pages = stepsOf(session.items[item], world);
  const page = Math.min(Math.max(0, at.page), pages - 1);
  if (delta > 0) {
    if (page + 1 < pages) return { item, page: page + 1 };
    return item + 1 < n ? { item: item + 1, page: 0 } : { item, page };
  }
  if (page > 0) return { item, page: page - 1 };
  return item > 0 ? { item: item - 1, page: stepsOf(session.items[item - 1], world) - 1 } : { item, page };
}

/** Direkt zu einem Punkt (seine erste Seite). */
export const jumpTo = (session: ClassSession, item: number): PresenterAt => ({ item: Math.min(Math.max(0, item), Math.max(0, session.items.length - 1)), page: 0 });

/* -- Mit der Klasse --------------------------------------------------------------------------------------------------------- */

/** Höchstens so viele Fragen in einem Teil (wie `readLessonConfig`). */
const PART_MAX = 40;

/**
 * „START Z KLASĄ": die Fragen der Zajęcia (Punkte `question`, deren Frage eine Karte hat) als Teile „Fragen nacheinander" einer
 * gewöhnlichen Stunde (`LessonQuestionsPart`) — aufeinanderfolgende Fragen ein Teil, ein anderer Punkt dazwischen beginnt einen neuen.
 * Der Turm eines Teils: der erste verlinkte Turm seiner Fragen (in ihrer Folge). Fragen ohne richtige Antwort (keine Karte) bleiben aussen vor.
 */
export function lessonPartsOf(session: ClassSession, world: SessionWorld): LessonQuestionsPart[] {
  const out: { questions: string[]; tower?: string }[] = [];
  let open: { questions: string[]; tower?: string } | null = null;
  for (const item of session.items) {
    if (item.kind !== 'question') { open = null; continue; }
    const q = world.question(item.question);
    if (q === null || q.card === null) continue;
    if (open === null || open.questions.length >= PART_MAX) {
      open = { questions: [] };
      out.push(open);
    }
    const tower = itemLinks(item, world).towers[0];
    if (open.tower === undefined && tower !== undefined) open.tower = tower;
    if (!open.questions.includes(q.card.key)) open.questions.push(q.card.key);
  }
  return out.filter((p) => p.questions.length > 0);
}

/**
 * 2026-12-11 (P7, DECISIONS P4-5) — DIE KARTEN, UNTER DENEN EINE LAUFENDE STUNDE DIE SCHLÜSSEL IHRER FRAGEN-TEILE SUCHT: die Basiskarten
 * und dazu die gebundenen Karten mit `scope: "class"` (sonst fiele eine Klassenfrage der Zajęcia stillschweigend weg). Nur zum
 * Nachschlagen der Schlüssel — nie als Karten der Abläufe (`contentOfLibrary` bekommt weiter nur die Basiskarten).
 */
export function lessonLookupCards(set: { readonly cards: readonly Card[]; readonly context: readonly Card[] }): readonly Card[] {
  const own = set.context.filter((c) => c.scope === 'class');
  return own.length === 0 ? set.cards : [...set.cards, ...own];
}

/** Wer antwortet: ein erkannter Lernender (Konto oder Platz der Klasse) — oder eine anonyme Stimme. */
export interface ClassAnswerer {
  readonly identified: boolean;
}

/**
 * ZÄHLT DIESE ANTWORT FÜR DIE KENNTNIS? Nur ein erkannter Lernender, nur eine Frage mit richtiger Antwort (eine Karte), nie eine
 * Vorhersage, nie die Leinwand (`present`) — dort antwortet niemand für sich.
 */
export function countsForKnowledge(who: ClassAnswerer, question: { readonly graded: boolean; readonly predict?: boolean }, mode: 'present' | 'learn'): boolean {
  return mode === 'learn' && who.identified && question.graded && question.predict !== true;
}

/* -- Bearbeiten --------------------------------------------------------------------------------------------------------- */

export type ItemKind = SessionItemBody['kind'];
export const ITEM_KINDS: readonly ItemKind[] = ['slides', 'flow', 'episode', 'worksheet', 'question'];

/** Eine neue Kennung für einen Punkt (`i<n>`, nie doppelt). */
export function newItemId(items: readonly SessionItem[]): string {
  const taken = new Set(items.map((i) => i.id));
  let n = items.length + 1;
  while (taken.has(`i${n}`)) n += 1;
  return `i${n}`;
}

/** Ein leerer Punkt dieser Art (mit dem ersten Ziel, wenn eines gegeben ist). */
export function blankItem(kind: ItemKind, id: string, target = ''): SessionItem {
  const base = { id, links: NO_LINKS };
  switch (kind) {
    case 'slides': return { ...base, kind, slides: target === '' ? [] : [target] };
    case 'flow': return { ...base, kind, flow: target };
    case 'episode': return { ...base, kind, episode: target };
    case 'worksheet': return { ...base, kind, worksheet: target };
    case 'question': return { ...base, kind, question: target };
  }
}

/** Einen Punkt verschieben (`-1` nach oben, `+1` nach unten). */
export function moveItem<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta;
  if (index < 0 || index >= items.length || to < 0 || to >= items.length) return [...items];
  const out = [...items];
  [out[index], out[to]] = [out[to]!, out[index]!];
  return out;
}

/** Ist ein Punkt vollständig (hat er sein Ziel)? Unvollständige speichert der Editor nicht. */
export function itemComplete(item: SessionItem): boolean {
  switch (item.kind) {
    case 'slides': return item.slides.length > 0;
    case 'flow': return item.flow !== '';
    case 'episode': return item.episode !== '';
    case 'worksheet': return item.worksheet !== '';
    case 'question': return item.question !== '';
  }
}
