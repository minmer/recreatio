/**
 * THE SERMON PAGE, COMPUTED (2026-12-23) — what the four views (Tafla, Transkrypt, Artykuł, Plan) share, on the one anchor, the
 * plan point id. Pure: the workspace page, the Lektorium page and `app-sermon-page-check.mjs` use the same functions.
 *
 * <code>
 *   per delivery   its stretches (spoken order), by point, its coverage, and the points it MOVED (not on the longest run in plan order)
 *   per point      one row of the plan with a cell per delivery: said / short / skipped, the stretch, moved
 *   article        the body in paragraphs; `{point=z3}` at the start of a paragraph gives it a point, the paragraphs after it keep
 *                  that point until the next marker or heading
 *   transcript     the point being spoken at each paragraph's time
 *   address        a moment in a recording rides after the path: `…/kazanie/<text>/transkrypt/-/<delivery>?t=372` (seconds or m:ss)
 * </code>
 */

import { ids, str, type LibEntry } from '../../../library/libraryKinds';
import { coverageIndex, coverageOf, planOf, secondsOf, type CoverageItem } from '../../sermon';
import type { FlatPoint } from '../blocks';
import { sermonPath, type SermonViewKind } from '../modes';
import { pointAt, stretchesOf, type Stretch } from '../stretch';
import { headingAttrs, leadingAttrs } from '../strands';
import { segmentsOf, type Segment } from '../transcript';
import { hasRecording } from '../sermonModel';
import { boardsOfText } from '../passages/passages';

/* -- Deliveries ---------------------------------------------------------------------------------------------------------- */

export interface DeliveryAt {
  readonly delivery: LibEntry;
  readonly stretches: readonly Stretch[];
  readonly byPoint: ReadonlyMap<string, Stretch>;
  readonly coverage: ReadonlyMap<string, CoverageItem>;
  /** Points said in another place than the plan has them. */
  readonly moved: ReadonlySet<string>;
  readonly segments: readonly Segment[];
}

/** Points of the spoken order that are not on the longest run in plan order: what was moved. */
export function movedPoints(planOrder: readonly string[], stretches: readonly Stretch[]): Set<string> {
  const rank = new Map(planOrder.map((id, i) => [id, i]));
  const seq = stretches.map((s) => ({ id: s.point, r: rank.get(s.point) })).filter((x): x is { id: string; r: number } => x.r !== undefined);
  /* longest strictly increasing subsequence, O(n²) — a plan has dozens of points */
  const len = seq.map(() => 1);
  const prev = seq.map(() => -1);
  for (let i = 0; i < seq.length; i += 1) {
    for (let j = 0; j < i; j += 1) if (seq[j]!.r < seq[i]!.r && len[j]! + 1 > len[i]!) { len[i] = len[j]! + 1; prev[i] = j; }
  }
  let end = -1;
  for (let i = 0; i < seq.length; i += 1) if (end < 0 || len[i]! > len[end]!) end = i;
  const kept = new Set<string>();
  for (let i = end; i >= 0; i = prev[i]!) kept.add(seq[i]!.id);
  return new Set(seq.filter((x) => !kept.has(x.id)).map((x) => x.id));
}

export function deliveryAt(delivery: LibEntry, planOrder: readonly string[]): DeliveryAt {
  const stretches = stretchesOf(delivery.data);
  return {
    delivery, stretches, byPoint: new Map(stretches.map((s) => [s.point, s])), coverage: coverageIndex(coverageOf(delivery.data)),
    moved: movedPoints(planOrder, stretches), segments: segmentsOf(str(delivery.data, 'transcript'))
  };
}

/* -- The plan with its deliveries ------------------------------------------------------------------------------------------ */

export interface PointCell {
  readonly delivery: string;
  /** said / short / skipped, or '' (the delivery says nothing about it). */
  readonly state: string;
  readonly stretch: Stretch | null;
  readonly moved: boolean;
}

export interface PointRow {
  readonly point: FlatPoint;
  /** „1", „1.2", „1.2.1". */
  readonly number: string;
  readonly cells: readonly PointCell[];
}

export function pointNumbersOf(points: readonly Pick<FlatPoint, 'id' | 'depth'>[]): Map<string, string> {
  const out = new Map<string, string>();
  const counter = [0, 0, 0];
  for (const p of points) {
    counter[p.depth] = (counter[p.depth] ?? 0) + 1;
    for (let d = p.depth + 1; d < 3; d += 1) counter[d] = 0;
    out.set(p.id, counter.slice(0, p.depth + 1).map((n) => Math.max(1, n)).join('.'));
  }
  return out;
}

/** Every point of the plan (blocks opened, skipped ones kept) with, per delivery, whether and when it was said. */
export function pointRows(points: readonly FlatPoint[], deliveries: readonly DeliveryAt[]): PointRow[] {
  const numbers = pointNumbersOf(points);
  return points.map((point) => ({
    point, number: numbers.get(point.id) ?? '',
    cells: deliveries.map((d) => {
      const state = d.coverage.get(point.id)?.state ?? '';
      const stretch = d.byPoint.get(point.id) ?? null;
      return { delivery: d.delivery.id, state: state === '' && stretch !== null ? 'said' : state, stretch, moved: d.moved.has(point.id) };
    })
  }));
}

/** The deliveries that said a point (with its stretch), in the order given. */
export const saidIn = (row: PointRow): PointCell[] => row.cells.filter((c) => c.stretch !== null);

/** The point spoken at a moment of a delivery. */
export const pointNow = (d: DeliveryAt | undefined, seconds: number): string | null => (d === undefined ? null : pointAt(d.stretches, seconds)?.point ?? null);

/* -- Transcript ------------------------------------------------------------------------------------------------------------ */

/** For each paragraph of a transcript: the point being spoken when it starts (paragraphs without time keep the one before). */
export function segmentPoints(segments: readonly Segment[], stretches: readonly Stretch[]): (string | null)[] {
  let last: string | null = null;
  return segments.map((s) => {
    if (s.at !== null) last = pointAt(stretches, s.at)?.point ?? null;
    return last;
  });
}

/** The paragraph sounding at a time: the last that starts at or before it. */
export function segmentAt(segments: readonly Segment[], seconds: number): number {
  let found = -1;
  segments.forEach((s, i) => { if (s.at !== null && s.at <= seconds + 0.25) found = i; });
  return found;
}

/** The words of a transcript inside a stretch (paragraphs starting in it), shortened. */
export function excerptOf(segments: readonly Segment[], stretch: Stretch, max = 280): string {
  const inside = segments.filter((s) => s.at !== null && s.at >= stretch.from - 1 && (stretch.to === null || s.at < stretch.to));
  const words = (inside.length > 0 ? inside : segments.filter((s, i) => s.at !== null && s.at <= stretch.from && (segments[i + 1]?.at ?? Infinity) > stretch.from))
    .map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim();
  return words.length <= max ? words : `${words.slice(0, max - 1).trimEnd()}…`;
}

/* -- Article --------------------------------------------------------------------------------------------------------------- */

export interface Chunk {
  /** The markup of the paragraph (the marker taken off). */
  readonly markup: string;
  readonly point: string | null;
  readonly heading: boolean;
}

const FENCE = /^\s*(```|:::)/;

/** The body in paragraphs (fenced blocks stay whole), each with the point it belongs to. */
export function articleChunks(body: string): Chunk[] {
  const out: Chunk[] = [];
  let lines: string[] = [];
  let fence: string | null = null;
  let point: string | null = null;
  const flush = () => {
    const raw = lines.join('\n').trim();
    lines = [];
    if (raw === '') return;
    const head = /^(#{1,6})\s+(.*)$/.exec(raw.split('\n')[0]!);
    if (head !== null && !raw.includes('\n')) {
      const { text, attrs } = headingAttrs(head[2]!);
      point = attrs.point ?? null;
      out.push({ markup: `${head[1]} ${text}`, point, heading: true });
      return;
    }
    const lead = leadingAttrs(raw);
    if (lead.attrs.point !== undefined) point = lead.attrs.point.trim() || null;
    out.push({ markup: lead.text, point, heading: false });
  };
  for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
    const f = FENCE.exec(line);
    if (fence !== null) {
      lines.push(line);
      if (f !== null && f[1] === fence && line.trim() === fence) { fence = null; flush(); }
      continue;
    }
    if (f !== null) { flush(); fence = f[1]!; lines.push(line); continue; }
    if (line.trim() === '') { flush(); continue; }
    /* a heading is always a paragraph of its own */
    if (/^#{1,6}\s/.test(line)) { flush(); lines.push(line); flush(); continue; }
    lines.push(line);
  }
  flush();
  return out;
}

/* -- Which view first -------------------------------------------------------------------------------------------------------- */

/** 2026-12-28 — a text that names boards of a knowledge base (`cogita/boards/ui/SermonBoards.tsx`): its Tafla is the walk through them. */
export const hasBoardsOf = (text: LibEntry): boolean => boardsOfText(text.data).length > 0;

/** Tafla when there is a plan or a board; else the transcript of a recording; else the article; else the plan (to start writing). */
export function defaultView(text: LibEntry, deliveries: readonly LibEntry[]): SermonViewKind {
  if (planOf(text.data).length > 0 || hasBoardsOf(text)) return 'tafla';
  if (deliveries.some((d) => str(d.data, 'transcript').trim() !== '')) return 'transkrypt';
  if (str(text.data, 'body').trim() !== '') return 'artykul';
  return 'plan';
}

/**
 * 2026-12-25 (common goal package 8) — THE PAGE OF EVERY TEXT: the views a text has — Tafla and Plan with a plan (or a board),
 * Transkrypt with a delivery that holds a transcript or a recording, Artykuł with a body; a text with none of them shows the
 * one `defaultView` gives.
 */
export function viewsOf(text: LibEntry, deliveries: readonly LibEntry[]): SermonViewKind[] {
  const plan = planOf(text.data).length > 0;
  const board = text.data.board !== undefined && text.data.board !== null && text.data.board !== '';
  const out: SermonViewKind[] = [];
  if (plan || board || hasBoardsOf(text)) out.push('tafla');
  if (deliveries.some((d) => str(d.data, 'transcript').trim() !== '' || hasRecording(d))) out.push('transkrypt');
  if (str(text.data, 'body').trim() !== '') out.push('artykul');
  if (plan) out.push('plan');
  return out.length === 0 ? [defaultView(text, deliveries)] : out;
}

/* -- A moment in the address ------------------------------------------------------------------------------------------------- */

export const MOMENT_PARAM = 't';

/** `372`, `6:12` or `1:02:05` → seconds. */
export function momentOf(raw: string | null | undefined): number | null {
  const v = (raw ?? '').trim();
  if (v === '') return null;
  return /^\d+(?:\.\d+)?$/.test(v) ? Math.floor(Number(v)) : secondsOf(v);
}

/** An address with a moment of the recording after it (`?t=372`); `null` seconds: the address as it is. */
export const withMoment = (href: string, seconds: number | null): string =>
  seconds === null ? href : `${href.split('?')[0]}?${MOMENT_PARAM}=${Math.max(0, Math.floor(seconds))}`;

/** Where a citation of something spoken leads: what was said, at that minute ("0:26"). `null`: nothing spoken, or no minute named. */
export function spokenHref(entry: LibEntry, locator: string, libraryOf: (textId: string) => string): string | null {
  const at = momentOf(locator), text = ids(entry.data, 'texts')[0];
  return entry.kind !== 'delivery' || at === null || text === undefined ? null : withMoment(sermonPath(libraryOf(text), text, 'transkrypt', null, entry.id), at);
}

/** The moment a hash carries (`#/…?t=372`), or `null`. */
export function momentInHash(hash: string): number | null {
  const at = hash.indexOf('?');
  return at < 0 ? null : momentOf(new URLSearchParams(hash.slice(at + 1)).get(MOMENT_PARAM));
}
