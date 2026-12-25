/**
 * "LAST CONTACT" IN THE PERSON WINDOW (joint 6 of the common goal) — every module may say when it last met this person:
 * a text message, a shared conversation, an appointment, a form entry. Each registers one source; the window asks
 * all of them with every entry the person is made of (`input.refs`, the "same person" ones included) and shows the
 * newest lines first.
 *
 * <code>
 *   registerTraces({ id, load(refs) → { lines: { at, what, open }[], missing?: string[] } })
 * </code>
 *
 * `what` is shown as it is (already in the viewer's language, never a key); `open` is where a tap leads — an address
 * in the app (`#/…`). `missing` names stores the viewer may read but that are not open in this tab ("not opened here").
 *
 * The registry and the merge are pure — `app-people-check`.
 */

import type { PersonRef } from './refs';

export interface TraceLine {
  readonly at: Date;
  readonly what: string;
  readonly open: string;
}

export interface TraceAnswer {
  readonly lines: readonly TraceLine[];
  readonly missing?: readonly string[];
  /** Opens what is missing (rule 10: one button opens the rest); the window asks again afterwards. */
  readonly openMissing?: () => Promise<void>;
}

export interface TraceSource {
  /** Fixed and unique, the module's word: `sms`, `chat`, `calendar`, `forms`. */
  readonly id: string;
  load(refs: PersonRef[], signal: AbortSignal): Promise<TraceAnswer>;
}

/** A line as the window shows it — with the source it came from. */
export interface ShownTrace extends TraceLine {
  readonly source: string;
}

export interface LastContact {
  readonly lines: ShownTrace[];
  readonly missing: string[];
  /** What opens the missing ones — one per source that can. */
  readonly openers: (() => Promise<void>)[];
  /** A source could not answer (the network) — said quietly, never as an error. */
  readonly failed: boolean;
}

const sources = new Map<string, TraceSource>();

export function registerTraces(source: TraceSource): void {
  if (sources.has(source.id) && sources.get(source.id) !== source) throw new Error(`traces ${source.id} registered twice`);
  sources.set(source.id, source);
}

export const traceSources = (): TraceSource[] => [...sources.values()].sort((a, b) => a.id.localeCompare(b.id));

/** For the check: forget every source. */
export function clearTraces(): void {
  sources.clear();
}

/** How many lines the window shows. */
export const TRACE_LINES = 5;

/** So long a source may take; after that it counts as "could not answer". */
export const TRACE_LIMIT_MS = 15_000;

const shown = (line: TraceLine): boolean =>
  line.at instanceof Date && Number.isFinite(line.at.getTime()) && typeof line.what === 'string' && line.what.trim() !== ''
  && typeof line.open === 'string' && line.open.startsWith('#/');

/**
 * The answers together: newest first, at most `limit`, a line without a date, a text or an address in the app dropped;
 * the same line from two entries of one person once; every missing store once.
 */
export function mergeTraces(answers: readonly { readonly source: string; readonly answer: TraceAnswer | null }[], limit: number = TRACE_LINES): LastContact {
  const lines: ShownTrace[] = [];
  const seen = new Set<string>();
  const missing: string[] = [];
  const openers: (() => Promise<void>)[] = [];
  let failed = false;
  for (const { source, answer } of answers) {
    if (answer === null) { failed = true; continue; }
    for (const line of answer.lines) {
      if (!shown(line)) continue;
      const key = `${line.at.getTime()}|${line.what}|${line.open}`;
      if (seen.has(key)) continue;
      seen.add(key);
      lines.push({ at: line.at, what: line.what.trim(), open: line.open, source });
    }
    const named = (answer.missing ?? []).map((m) => m.trim()).filter((m) => m !== '');
    for (const store of named) if (!missing.includes(store)) missing.push(store);
    if (named.length > 0 && answer.openMissing !== undefined) openers.push(answer.openMissing);
  }
  lines.sort((a, b) => b.at.getTime() - a.at.getTime() || a.source.localeCompare(b.source));
  return { lines: lines.slice(0, Math.max(0, limit)), missing, openers, failed };
}

/** Ask every source (each on its own: one that fails or hangs takes nothing from the others). */
export async function lastContactOf(refs: PersonRef[], signal: AbortSignal, limit: number = TRACE_LINES, limitMs: number = TRACE_LIMIT_MS): Promise<LastContact> {
  const answers = await Promise.all(traceSources().map(async (source) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), limitMs); });
      return { source: source.id, answer: await Promise.race([source.load(refs, signal), late]) };
    } catch {
      return { source: source.id, answer: null };
    } finally {
      clearTimeout(timer);
    }
  }));
  return mergeTraces(answers, limit);
}
