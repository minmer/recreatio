/**
 * 2026-12-11 — DAS MODELL EINES ODCINEK (documentation/cogita-layers/DESIGN.md §4.2/§4.3, D8–D14) — rein (ohne React, ohne Speicher).
 * <code>
 *   Zeitleiste   segments: Medien je Segment, aneinander gespielt · single: eine Datei, Segmente als Kapitel (from/to), Marken
 *                an Zeitpunkten · story: Folien/Text je Segment, ohne Zeit (Marken und Zeitpunkte gelten dort nicht)
 *   Ereignisse   Segmentanfang, Marke, Frage (an einem Zeitpunkt oder nach einem Segment), Haltepunkt — in der Reihenfolge des
 *                Hörens; ein Ereignis „nach s3" liegt hinter allem, was in s3 zu hören ist
 *   Stand        die Stelle (Segment + Sekunden darin), was vorbei ist (`p:<ereignis>`), welche Gruppe wann gefragt wurde
 *                (`asked:<gruppe>@<ereignis>` — das letzte Ereignis, das sie bis dahin verlinkte) — nur wachsende Mengen in
 *                `FlowPosition.chapters`, so führt `mergePosition` Geräte zusammen (D11)
 *   Offen        die Gruppen der vorbeigegangenen Haltepunkte und Fragen (am Ende: alles Gehörte), ohne die, die seit ihrem letzten
 *                Verweis gefragt wurden — die älteren zuerst, dann die neuen
 * </code>
 * Hören allein gibt nie Kenntnis (D24): „gehört" ist hier nur Fortschritt; gezählt werden Antworten (`ContextQuestion`).
 */

import type { Card } from '../cardBasics';
import type { FlowPosition } from '../learn';
import { EPISODE_POSITION, NO_LINKS, type Checkpoint, type Episode, type EpisodeQuestion, type Links, type Segment } from '../layers/layers';

/* -- Zeitleiste ----------------------------------------------------------------------------------------------------------- */

export type TimelineMode = 'segments' | 'single' | 'story';

/** Ein Segment auf der Zeitleiste. */
export interface Span {
  readonly index: number;
  readonly segment: Segment;
  /** Beginn auf der ganzen Zeitleiste (Sekunden); `null`: unbekannt (eine Dauer fehlt) oder `story`. */
  readonly start: number | null;
  /** Länge (Sekunden); `null`: unbekannt. */
  readonly length: number | null;
  /** Das Medium, das hier spielt (Segment oder ganze Folge). */
  readonly media?: string;
  /** Wo das Segment in seinem Medium beginnt (bei einer Datei: `from`; sonst 0). */
  readonly offset: number;
}

export type EventKind = 'segment' | 'marker' | 'question' | 'checkpoint';

export interface TimelineEvent {
  /** `seg:<id>`, `mk:<id>`, `q:<n>`, `cp:<id>`. */
  readonly id: string;
  readonly kind: EventKind;
  /** Das Segment (Index in `spans`). */
  readonly seg: number;
  /** Sekunden ab Beginn des Segments; `Infinity`: nach dem Segment. */
  readonly local: number;
  /** Auf der ganzen Zeitleiste (Sekunden), sonst `null`. */
  readonly at: number | null;
  /** Rang in der Reihenfolge des Hörens (0, 1, 2 …). */
  readonly ord: number;
  readonly links: Links;
  readonly checkpoint?: Checkpoint;
  readonly question?: EpisodeQuestion;
}

export interface Timeline {
  readonly episode: Episode;
  readonly mode: TimelineMode;
  readonly spans: readonly Span[];
  readonly events: readonly TimelineEvent[];
  /** Gesamtdauer (Sekunden), wenn bekannt. */
  readonly total: number | null;
  readonly byId: ReadonlyMap<string, TimelineEvent>;
  /** Der Ausschnitt (Indizes der Segmente, einschliesslich) — ohne `range` alle; der Spieler geht nicht darüber hinaus. */
  readonly lo: number;
  readonly hi: number;
}

/** Wo der Lernende steht: Segment und Sekunden darin (`Infinity`: das Segment ist zu Ende). */
export interface Cursor {
  readonly seg: number;
  readonly local: number;
}

/** Vor dem Anfang (`local` < 0): so gilt der Anfang des Segments beim ersten Spielen als gehört. */
export const BEFORE = -1;

/** Ein Ausschnitt (Zajęcia): von Segment … bis Segment (einschliesslich). */
export interface Range {
  readonly from?: string;
  readonly to?: string;
}

const RANK: Readonly<Record<EventKind, number>> = { segment: 0, marker: 1, question: 2, checkpoint: 3 };

/** Ohne Segmente: eines für die ganze Folge (eine Datei nur mit Marken). */
const wholeSegment = (e: Episode): Segment => ({ id: '_', name: e.name, slides: [], links: NO_LINKS });

export function modeOf(e: Episode): TimelineMode {
  if (e.kind === 'story') return 'story';
  return e.media !== undefined ? 'single' : 'segments';
}

/**
 * DIE ZEITLEISTE. `durationOf`: die Dauer eines Mediums (Kennung) aus seinem Dokument (beim Hochladen gemessen). `range`: nur diese
 * Segmente (Zajęcia); Ereignisse ausserhalb fallen weg.
 */
export function timelineOf(e: Episode, durationOf: (media: string) => number | null = () => null, range: Range = {}): Timeline {
  const mode = modeOf(e);
  const segments = e.segments.length > 0 ? e.segments : [wholeSegment(e)];
  let spans: Span[];
  let total: number | null = null;
  if (mode === 'story') {
    spans = segments.map((segment, index) => ({ index, segment, start: null, length: null, offset: 0 }));
  } else if (mode === 'single') {
    total = durationOf(e.media!);
    const starts: number[] = [];
    segments.forEach((s, i) => { starts.push(s.from ?? (i === 0 ? 0 : segments[i - 1]!.to ?? starts[i - 1]!)); });
    spans = segments.map((segment, index) => {
      const start = starts[index]!;
      const end = segment.to ?? (index + 1 < segments.length ? starts[index + 1]! : total);
      return { index, segment, start, length: end === null ? null : Math.max(0, end - start), media: e.media!, offset: start };
    });
  } else {
    let at: number | null = 0;
    spans = segments.map((segment, index) => {
      const length = segment.media === undefined ? null : durationOf(segment.media);
      const span: Span = { index, segment, start: at, length, ...(segment.media === undefined ? {} : { media: segment.media }), offset: 0 };
      at = at === null || length === null ? null : at + length;
      return span;
    });
    total = at;
  }
  const segIndex = new Map(spans.map((s) => [s.segment.id, s.index] as const));
  /* Eine Zeit der ganzen Zeitleiste → Segment und Sekunden darin. */
  const locate = (t: number): { seg: number; local: number } => {
    let seg = 0;
    for (const s of spans) if (s.start !== null && s.start <= t) seg = s.index;
    const start = spans[seg]!.start;
    return { seg, local: start === null ? t : t - start };
  };
  const last = spans.length - 1;
  /* Wohin ein Haltepunkt oder eine Frage gehört: nach einem Segment, an einen Zeitpunkt, sonst ans Ende. */
  const place = (after: string | undefined, at: number | undefined): { seg: number; local: number } => {
    if (after !== undefined && segIndex.has(after)) return { seg: segIndex.get(after)!, local: Infinity };
    if (at !== undefined && mode !== 'story') return locate(at);
    return { seg: last, local: Infinity };
  };
  const raw: Omit<TimelineEvent, 'ord'>[] = [];
  for (const s of spans) raw.push({ id: `seg:${s.segment.id}`, kind: 'segment', seg: s.index, local: 0, at: s.start, links: s.segment.links });
  if (mode !== 'story') {
    for (const m of e.markers) { const p = locate(m.at); raw.push({ id: `mk:${m.id}`, kind: 'marker', ...p, at: m.at, links: m.links }); }
  }
  e.questions.forEach((q, i) => {
    const p = place(q.after, q.at);
    raw.push({ id: `q:${i}`, kind: 'question', ...p, at: absOf(spans, p), links: NO_LINKS, question: q });
  });
  for (const c of e.checkpoints) {
    const p = place(c.after, c.at);
    raw.push({ id: `cp:${c.id}`, kind: 'checkpoint', ...p, at: absOf(spans, p), links: NO_LINKS, checkpoint: c });
  }
  const lo = range.from === undefined ? 0 : segIndex.get(range.from) ?? 0;
  const hi = range.to === undefined ? last : segIndex.get(range.to) ?? last;
  const inRange = (seg: number) => seg >= lo && seg <= hi;
  const sorted = raw.map((x, n) => ({ x, n })).filter(({ x }) => inRange(x.seg))
    .sort((a, b) => a.x.seg - b.x.seg || cmpLocal(a.x.local, b.x.local) || RANK[a.x.kind] - RANK[b.x.kind] || a.n - b.n)
    .map(({ x }, ord): TimelineEvent => ({ ...x, ord }));
  return { episode: e, mode, spans, events: sorted, total, byId: new Map(sorted.map((x) => [x.id, x] as const)), lo, hi: Math.max(lo, hi) };
}

/** Erster und letzter Index des Ausschnitts. */
export const bounds = (tl: Timeline): { lo: number; hi: number } => ({ lo: tl.lo, hi: tl.hi });

const cmpLocal = (a: number, b: number): number => (a === b ? 0 : a < b ? -1 : 1);

const absOf = (spans: readonly Span[], p: { seg: number; local: number }): number | null => {
  const s = spans[p.seg];
  if (s === undefined || s.start === null) return null;
  if (p.local === Infinity) return s.length === null ? null : s.start + s.length;
  return s.start + p.local;
};

/** Die Zeit einer Stelle auf der ganzen Zeitleiste (für „od 14:20"), sonst `null`. */
export const absAt = (tl: Timeline, c: Cursor): number | null => absOf(tl.spans, { seg: c.seg, local: Math.max(0, c.local) });

/** Die Stelle zur Zeit eines Mediums: bei einer Datei die Zeit der Datei, sonst die Zeit im Medium des Segments `seg`. */
export function cursorAtMedia(tl: Timeline, seg: number, mediaTime: number): Cursor {
  if (tl.mode !== 'single') return { seg, local: Math.max(0, mediaTime) };
  let at = 0;
  for (const s of tl.spans) if (s.start !== null && s.start <= mediaTime) at = s.index;
  const { lo, hi } = bounds(tl);
  const k = Math.min(hi, Math.max(lo, at));
  return { seg: k, local: Math.max(0, mediaTime - (tl.spans[k]!.start ?? 0)) };
}

/** Die Zeit im Medium für eine Stelle (zum Springen). */
export const mediaTimeAt = (tl: Timeline, c: Cursor): number => {
  const s = tl.spans[c.seg];
  const local = c.local === Infinity ? s?.length ?? 0 : Math.max(0, c.local);
  return tl.mode === 'single' ? (s?.offset ?? 0) + local : local;
};

/** Liegt das Ereignis an oder vor der Stelle? */
export const reached = (e: Pick<TimelineEvent, 'seg' | 'local'>, c: Cursor): boolean => e.seg < c.seg || (e.seg === c.seg && e.local <= c.local);

/** Die Ereignisse, die zwischen zwei Stellen liegen (nach `from`, bis einschliesslich `to`), in der Reihenfolge des Hörens. */
export function crossed(tl: Timeline, from: Cursor, to: Cursor): TimelineEvent[] {
  return tl.events.filter((e) => !reached(e, from) && reached(e, to));
}

/* -- Gruppen ------------------------------------------------------------------------------------------------------------- */

/** Der Name einer Gruppe ohne `group:` (wie in "group" und in Verweisen). */
export const bareGroup = (g: string): string => (g.startsWith('group:') ? g.slice('group:'.length) : g);

/** Die Gruppe einer Frage (Kennung des Eintrags) — `null`: keine. */
export type GroupOf = (question: string) => string | null;

/** Aus Karten: Eintrag → Gruppe (ohne `group:`). Die erste Karte mit Gruppe zählt. */
export function groupLookup(cards: readonly Card[]): GroupOf {
  const m = new Map<string, string>();
  for (const c of cards) if (c.entity !== undefined && c.group !== undefined && !m.has(c.entity)) m.set(c.entity, bareGroup(c.group));
  return (q) => m.get(q) ?? null;
}

/** Die Gruppen, die ein Ereignis verlinkt (Segment, Marke, die Gruppe einer gestellten Frage). */
export function groupsLinkedBy(e: TimelineEvent, groupOf: GroupOf): string[] {
  if (e.kind === 'segment' || e.kind === 'marker') return e.links.groups.map(bareGroup);
  if (e.kind === 'question') { const g = groupOf(e.question!.question); return g === null ? [] : [g]; }
  return [];
}

const uniq = (xs: readonly string[]): string[] => [...new Set(xs)];

/**
 * DIE GRUPPEN EINES HALTEPUNKTS (D10): die genannten, sonst alles, was Segmente, Marken und gestellte Fragen seit dem vorigen
 * Haltepunkt bis zu diesem verlinkten — in der Reihenfolge des ersten Verweises, ohne doppelte.
 */
export function checkpointGroups(tl: Timeline, cp: TimelineEvent, groupOf: GroupOf): string[] {
  if (cp.checkpoint?.groups !== undefined) return uniq(cp.checkpoint.groups.map(bareGroup));
  const prev = [...tl.events].reverse().find((e) => e.kind === 'checkpoint' && e.ord < cp.ord);
  const from = prev === undefined ? -1 : prev.ord;
  return uniq(tl.events.filter((e) => e.ord > from && e.ord < cp.ord).flatMap((e) => groupsLinkedBy(e, groupOf)));
}

/* -- Stand des Lernenden ------------------------------------------------------------------------------------------------- */

export interface EpisodeState {
  readonly cursor: Cursor;
  /** Vorbeigegangene Ereignisse (Kennungen). */
  readonly passed: ReadonlySet<string>;
  /** Je Gruppe: nach welchem Ereignis sie gefragt wurde (`''`: vor jedem Verweis). */
  readonly asked: ReadonlyMap<string, ReadonlySet<string>>;
  /** Das Ende erreicht. */
  readonly done: boolean;
}

export const freshState = (tl: Timeline): EpisodeState => ({ cursor: { seg: bounds(tl).lo, local: BEFORE }, passed: new Set(), asked: new Map(), done: false });

const PASSED = 'p:';
const ASKED = 'asked:';

/** Die Stelle aus `step` ("<segment>@<sekunden>", "<segment>@end"). */
function cursorOfStep(tl: Timeline, step: string): Cursor {
  const at = step.lastIndexOf('@');
  const id = at < 0 ? step : step.slice(0, at);
  const sec = at < 0 ? '0' : step.slice(at + 1);
  const span = tl.spans.find((s) => s.segment.id === id);
  if (span === undefined) return { seg: bounds(tl).lo, local: BEFORE };
  const local = sec === 'end' ? Infinity : Number(sec);
  return { seg: span.index, local: Number.isFinite(local) || local === Infinity ? Math.max(BEFORE, local) : BEFORE };
}

/** Der Stand aus der gespeicherten Stelle (`flow: "episode:<id>"`); fehlt sie: von vorn. */
export function readState(tl: Timeline, pos: FlowPosition | undefined): EpisodeState {
  if (pos === undefined) return freshState(tl);
  const passed = new Set<string>();
  const asked = new Map<string, Set<string>>();
  for (const c of pos.chapters ?? []) {
    if (c.startsWith(PASSED)) passed.add(c.slice(PASSED.length));
    else if (c.startsWith(ASKED)) {
      const rest = c.slice(ASKED.length);
      const k = rest.lastIndexOf('@');
      const g = k < 0 ? rest : rest.slice(0, k);
      const after = k < 0 ? '' : rest.slice(k + 1);
      asked.set(g, new Set([...(asked.get(g) ?? []), after]));
    }
  }
  for (const v of pos.visited) if (tl.byId.has(v)) passed.add(v);
  const { lo, hi } = bounds(tl);
  const c = cursorOfStep(tl, pos.step);
  const cursor = c.seg < lo || c.seg > hi ? { seg: lo, local: BEFORE } : c;
  return { cursor, passed, asked, done: pos.done === true };
}

/** Die Stelle zum Speichern (`Learner.keepPosition`). */
export function positionOf(tl: Timeline, s: EpisodeState, now = Date.now()): FlowPosition {
  const span = tl.spans[s.cursor.seg] ?? tl.spans[0]!;
  const sec = s.cursor.local === Infinity ? 'end' : s.cursor.local < 0 ? String(BEFORE) : String(Math.floor(s.cursor.local));
  const chapters = [
    ...[...s.passed].map((id) => `${PASSED}${id}`),
    ...[...s.asked].flatMap(([g, after]) => [...after].map((a) => `${ASKED}${g}@${a}`))
  ];
  const visited = tl.events.filter((e) => (e.kind === 'segment' || e.kind === 'marker') && s.passed.has(e.id)).map((e) => e.id);
  return {
    flow: EPISODE_POSITION(tl.episode.id), step: `${span.segment.id}@${sec}`, visited, chapters, at: now,
    ...(s.done ? { done: true } : {}), ...(tl.episode.ref === undefined ? {} : { ref: positionRef(tl.episode.ref) })
  };
}

/** Der bleibende Name der Stelle (ein neu eingespieltes Odcinek findet sie darüber, `positionFor`). */
export const positionRef = (ref: string): string => `episode:${ref.replace(/^@/, '')}`;

/** Den Stand weiterführen: Ereignisse vorbei, eine neue Stelle. */
export function pass(s: EpisodeState, ids: readonly string[], cursor?: Cursor): EpisodeState {
  if (ids.length === 0 && cursor === undefined) return s;
  return { ...s, passed: ids.length === 0 ? s.passed : new Set([...s.passed, ...ids]), ...(cursor === undefined ? {} : { cursor }) };
}

/** Das letzte vorbeigegangene Ereignis, das die Gruppe verlinkt (`null`: keines). */
export function latestLink(tl: Timeline, s: EpisodeState, group: string, groupOf: GroupOf): TimelineEvent | null {
  let hit: TimelineEvent | null = null;
  for (const e of tl.events) if (s.passed.has(e.id) && groupsLinkedBy(e, groupOf).includes(group)) hit = e;
  return hit;
}

/** Die Gruppe ist gefragt (richtig oder falsch) — gemerkt mit dem Ereignis, das sie zuletzt verlinkte (D11). */
export function markAsked(tl: Timeline, s: EpisodeState, group: string, groupOf: GroupOf): EpisodeState {
  const g = bareGroup(group);
  const after = latestLink(tl, s, g, groupOf)?.id ?? '';
  const asked = new Map(s.asked);
  asked.set(g, new Set([...(s.asked.get(g) ?? []), after]));
  return { ...s, asked };
}

/** Wurde die Gruppe seit ihrem letzten Verweis gefragt? */
export function askedSinceLinked(tl: Timeline, s: EpisodeState, group: string, groupOf: GroupOf): boolean {
  const marks = s.asked.get(group);
  if (marks === undefined || marks.size === 0) return false;
  const last = latestLink(tl, s, group, groupOf);
  const need = last === null ? -1 : last.ord;
  for (const a of marks) {
    const ord = a === '' ? -1 : tl.byId.get(a)?.ord;
    /* Ein Ereignis, das es nicht mehr gibt (das Odcinek wurde geändert), zählt wie „vor jedem Verweis". */
    if ((ord ?? -1) >= need) return true;
  }
  return false;
}

/** Was fällig ist: die Gruppen vorbeigegangener Haltepunkte und Fragen, am Ende dazu alles Gehörte — die älteren zuerst. */
function dueGroups(tl: Timeline, s: EpisodeState, groupOf: GroupOf, atEnd: boolean): string[] {
  const out: string[] = [];
  for (const e of tl.events) {
    if (!s.passed.has(e.id)) continue;
    if (e.kind === 'checkpoint') out.push(...checkpointGroups(tl, e, groupOf));
    else if (e.kind === 'question') out.push(...groupsLinkedBy(e, groupOf));
  }
  if (atEnd || s.done) for (const e of tl.events) if (s.passed.has(e.id)) out.push(...groupsLinkedBy(e, groupOf));
  return uniq(out);
}

/** DIE OFFENEN GRUPPEN (D11): fällig und seit dem letzten Verweis nicht gefragt — die mitgenommenen zuerst, dann die neuen. */
export function pending(tl: Timeline, s: EpisodeState, groupOf: GroupOf, atEnd = false): string[] {
  return dueGroups(tl, s, groupOf, atEnd).filter((g) => !askedSinceLinked(tl, s, g, groupOf));
}

/** Was ein Haltepunkt anbietet (er ist schon vorbei): die mitgenommenen Gruppen, dann die neuen. */
export function offerAt(tl: Timeline, s: EpisodeState, cpId: string, groupOf: GroupOf): { carried: string[]; fresh: string[] } {
  const before = new Set(pending(tl, { ...s, passed: new Set([...s.passed].filter((x) => x !== cpId)) }, groupOf));
  const all = pending(tl, s.passed.has(cpId) ? s : pass(s, [cpId]), groupOf);
  return { carried: all.filter((g) => before.has(g)), fresh: all.filter((g) => !before.has(g)) };
}

/** Die Schlussprüfung: alles, was noch offen ist, wenn das Odcinek zu Ende ist (auch das nach dem letzten Haltepunkt Gehörte). */
export const closingGroups = (tl: Timeline, s: EpisodeState, groupOf: GroupOf): string[] => pending(tl, s, groupOf, true);

/**
 * DIE OFFENEN GRUPPEN AUS EINER GESPEICHERTEN STELLE (DESIGN.md §9 P2) — nach dem Neuladen, auf einem anderen Gerät. `cards`: die
 * Karten, aus denen die Gruppen gestellter Fragen kommen (Basis und gebundene).
 */
export function pendingOf(episode: Episode, position: FlowPosition | undefined, cards: readonly Card[], durationOf?: (media: string) => number | null): string[] {
  const tl = timelineOf(episode, durationOf);
  const s = readState(tl, position);
  return pending(tl, s, groupLookup(cards));
}

/** Wie viel gehört ist (0…1): vorbeigegangene Segmente und Marken — Fortschritt, nie Kenntnis (D24). */
export function heardShare(tl: Timeline, s: EpisodeState): number {
  const items = tl.events.filter((e) => e.kind === 'segment' || e.kind === 'marker');
  if (items.length === 0) return 0;
  return items.filter((e) => s.passed.has(e.id)).length / items.length;
}

/* -- „Posłuchaj jeszcze raz" (D14) --------------------------------------------------------------------------------------- */

export interface ListenAgain {
  readonly cursor: Cursor;
  /** Die Zeit auf der ganzen Zeitleiste (für „od 14:20"), `null` ohne Zeit (`story`, unbekannte Dauer). */
  readonly at: number | null;
  /** Das Segment, in dem es beginnt. */
  readonly segment: Segment;
  /** Woher: eine Marke oder ein Segment, das die Gruppe (oder den Turm der Frage) verlinkt — sonst der Anfang des Segments. */
  readonly from: 'marker' | 'segment' | 'current';
}

/**
 * WOHER NOCH EINMAL HÖREN: die letzte Marke oder der letzte Segmentanfang vor der Stelle, die die Gruppe verlinkt (oder einen der
 * Türme der Frage); ohne einen solchen der Anfang des jetzigen Segments.
 */
export function listenAgainFor(tl: Timeline, cursor: Cursor, group: string | null, towers: readonly string[] = []): ListenAgain {
  const g = group === null ? null : bareGroup(group);
  const tw = new Set(towers);
  let hit: TimelineEvent | null = null;
  for (const e of tl.events) {
    if (!reached(e, cursor)) break;
    if (e.kind !== 'segment' && e.kind !== 'marker') continue;
    if ((g !== null && e.links.groups.map(bareGroup).includes(g)) || e.links.towers.some((x) => tw.has(x))) hit = e;
  }
  const at = (c: Cursor) => absAt(tl, c);
  if (hit === null) {
    const c = { seg: Math.max(tl.lo, cursor.seg), local: 0 };
    return { cursor: c, at: at(c), segment: tl.spans[c.seg]!.segment, from: 'current' };
  }
  const c = { seg: hit.seg, local: hit.local };
  return { cursor: c, at: at(c), segment: tl.spans[hit.seg]!.segment, from: hit.kind === 'marker' ? 'marker' : 'segment' };
}
