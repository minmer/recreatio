/**
 * 2026-12-27 — THE VOICES OF A RECORDING (documentation/LIBRARY.md „Voices of a recording"): a finished voice is a line in `tracks` that
 * knows its written voice, its singer, its octave, its date and its suggested loudness. Lines come from the recording itself and from the
 * additions of narrower circles (`additions.ts`); together they are one song, a private line marked with its circle.
 *   rowsOf(…)            the lines under their written voices, the order of the score
 *   firstChoice(…)       one singer per voice
 *   audible(…)           what sounds: everything chosen, without my voice, or only my voice
 *   choiceText / choiceOf   the choice as part of a link (lines of a narrower circle are never named there)
 *   shownToVisitors(…)   what a reader without an account keeps: only voices whose singer agreed (`consent.ts`, the service's list)
 * Pure — `scripts/app-voices-check.mjs`.
 */

import type { MediaRef } from '../../cogita/schema';
import { ADDITION_KIND } from '../additions';
import { itemsOf, str, type EntryData, type LibEntry } from '../libraryKinds';
import { mediaOf, tracksOf } from '../music';

type Item = Record<string, unknown>;

export interface VoiceLine {
  /** The item's id: it stays when the voice is replaced or moves to another circle. */
  readonly id: string;
  /** The entry the line lies in (the recording, or an addition to it) and its collection. */
  readonly entry: string;
  readonly library: string;
  /** From an addition: the narrower circle it comes from. */
  readonly circle: string | null;
  /** The written voice. */
  readonly voice: string;
  readonly part: string;
  readonly singer: string;
  readonly transpose: number;
  readonly date: string;
  readonly gain: number;
  /** Seconds in the file before the music begins, and the file's length (0: not said). */
  readonly lead: number;
  readonly seconds: number;
  readonly file: MediaRef;
  /** What is loaded for listening: the smaller copy, else the file. */
  readonly listen: MediaRef;
}

export interface VoiceRow {
  /** The written voice, compared without case. */
  readonly key: string;
  readonly name: string;
  readonly lines: readonly VoiceLine[];
}

const num = (item: Item, key: string): number => { const v = item[key]; const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : 0; return Number.isFinite(n) ? n : 0; };
export const voiceKey = (name: string): string => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();

/** A finished voice (it names its written voice), or a mix with singers in it: in a public area it needs their yes. */
export const isVoiceItem = (item: Item): boolean => str(item, 'voice').trim() !== '' || str(item, 'sung') === 'yes';

function lineOf(item: Item, voice: string, at: { readonly entry: string; readonly library: string; readonly circle: string | null }): VoiceLine | null {
  const file = mediaOf(item.file) ?? mediaOf(item.listen);
  if (file === null || voice === '') return null;
  return {
    ...at, id: str(item, 'id'), voice, part: str(item, 'part'), singer: str(item, 'singer').trim(), transpose: num(item, 'transpose'), date: str(item, 'date'),
    gain: Math.max(-24, Math.min(24, num(item, 'gain'))), lead: Math.max(0, num(item, 'lead')), seconds: Math.max(0, num(item, 'seconds')), file, listen: mediaOf(item.listen) ?? file
  };
}

/** The voices of the recording itself. Parts of an older recording without a written voice sound together too: each is a voice of its own. */
export function linesOf(recording: Pick<LibEntry, 'id' | 'data'>, library: string): VoiceLine[] {
  const at = { entry: recording.id, library: library.toLowerCase(), circle: null }, items = itemsOf(recording.data, 'tracks');
  const named = items.flatMap((i) => lineOf(i, str(i, 'voice').trim(), at) ?? []);
  if (named.length > 0) return named;
  const parts = tracksOf(recording.data).filter((x) => x.role === 'part' && x.file !== null);
  return parts.length < 2 ? [] : parts.flatMap((x) => lineOf({ id: x.id, file: x.file }, x.label || x.id, at) ?? []);
}

/** The voices an addition brings to the recording. */
export function addedLines(addition: Pick<LibEntry, 'id' | 'kind' | 'data'>, library: string): VoiceLine[] {
  const items = addition.data.items;
  const list = addition.kind === ADDITION_KIND && typeof items === 'object' && items !== null ? (items as Item).tracks : undefined;
  const at = { entry: addition.id, library: library.toLowerCase(), circle: library.toLowerCase() };
  return (Array.isArray(list) ? list as unknown[] : []).flatMap((i) => (typeof i === 'object' && i !== null ? lineOf(i as Item, str(i as Item, 'voice').trim(), at) ?? [] : []));
}

const partRank = (part: string): readonly [number, number] => { const m = /(\d+)\D*(\d+)?$/.exec(part); return m === null ? [Infinity, 0] : [Number(m[1]), Number(m[2] ?? 0)]; };

/** The lines under their written voices: in the order of the score where it is known, else as they stand. A line that stands twice counts once (the wider circle first). */
export function rowsOf(lines: readonly VoiceLine[]): VoiceRow[] {
  const rows = new Map<string, VoiceLine[]>(), seen = new Set<string>();
  for (const line of [...lines.filter((l) => l.circle === null), ...lines.filter((l) => l.circle !== null)]) {
    if (seen.has(line.id)) continue;
    seen.add(line.id);
    const key = voiceKey(line.voice);
    rows.set(key, [...(rows.get(key) ?? []), line]);
  }
  const rank = (row: readonly VoiceLine[]): readonly [number, number] => partRank(row.find((l) => l.part !== '')?.part ?? '');
  return [...rows].map(([key, list], i) => ({ key, name: list[0]!.voice, lines: list, i, r: rank(list) }))
    .sort((a, b) => (a.r[0] === b.r[0] ? a.r[1] - b.r[1] : a.r[0] - b.r[0]) || a.i - b.i)
    .map(({ key, name, lines: list }) => ({ key, name, lines: list }));
}

export type Mode = 'all' | 'without' | 'only';
export interface Choice { readonly lines: ReadonlySet<string>; readonly mode: Mode; /** My voice (`VoiceRow.key`), or nothing chosen yet. */ readonly mine: string | null }

/** One singer per voice. */
export const firstChoice = (rows: readonly VoiceRow[]): ReadonlySet<string> => new Set(rows.map((r) => r.lines[0]!.id));

/** What sounds. „Only my voice" of a voice that is off sounds with its first singer. */
export function audible(rows: readonly VoiceRow[], choice: Choice): VoiceLine[] {
  const chosen = (r: VoiceRow) => r.lines.filter((l) => choice.lines.has(l.id));
  if (choice.mode === 'all' || choice.mine === null) return rows.flatMap(chosen);
  if (choice.mode === 'without') return rows.filter((r) => r.key !== choice.mine).flatMap(chosen);
  const mine = rows.find((r) => r.key === choice.mine);
  return mine === undefined ? [] : chosen(mine).length > 0 ? chosen(mine) : [mine.lines[0]!];
}

/** Choose a singer of a voice: alone, or — „together" — beside the others of this voice; a singer pressed again there goes. */
export function choose(rows: readonly VoiceRow[], now: ReadonlySet<string>, key: string, line: string | null, together: boolean): ReadonlySet<string> {
  const row = rows.find((r) => r.key === key), next = new Set(now);
  if (row === undefined) return now;
  if (line !== null && together && now.has(line)) { next.delete(line); return next; }
  if (line === null || !together) for (const l of row.lines) next.delete(l.id);
  if (line !== null) next.add(line);
  return next;
}

/** The choice in a link: `glosy=…&tryb=…&moj=…&t=…`. Lines of a narrower circle are left out — whoever gets the link learns nothing of them. */
export function choiceText(rows: readonly VoiceRow[], choice: Choice, seconds = 0): string {
  const lines = rows.flatMap((r) => r.lines).filter((l) => l.circle === null && choice.lines.has(l.id)).map((l) => l.id);
  const q = new URLSearchParams({ glosy: lines.length === 0 ? '-' : lines.join('.') });
  if (choice.mode !== 'all') q.set('tryb', choice.mode);
  if (choice.mine !== null && rows.some((r) => r.key === choice.mine && r.lines.some((l) => l.circle === null))) q.set('moj', choice.mine);
  if (seconds >= 1) q.set('t', String(Math.floor(seconds)));
  return q.toString();
}

/** A choice out of a link; what is not here (gone, or not for this reader) is left out. `null`: the link says nothing. */
export function choiceOf(rows: readonly VoiceRow[], q: URLSearchParams): { readonly choice: Choice; readonly seconds: number } | null {
  const said = q.get('glosy');
  if (said === null) return null;
  const ids = new Set(said.split('.')), mode = q.get('tryb'), mine = q.get('moj'), at = Number(q.get('t') ?? 0);
  return {
    choice: {
      lines: new Set(rows.flatMap((r) => r.lines).filter((l) => ids.has(l.id)).map((l) => l.id)),
      mode: mode === 'without' || mode === 'only' ? mode : 'all', mine: rows.some((r) => r.key === mine) ? mine : null
    },
    seconds: Number.isFinite(at) && at > 0 ? at : 0
  };
}

/* -- Who may be heard by everyone ------------------------------------------------------------------------------------------------------- */

const listsOf = (kind: string, data: EntryData): Item[] => {
  const from = kind === ADDITION_KIND ? (data.items as Item | undefined)?.tracks : kind === 'work' ? data.tracks : undefined;
  return (Array.isArray(from) ? from : []).filter((i): i is Item => typeof i === 'object' && i !== null);
};
const filesOf = (item: Item): string[] => [mediaOf(item.file), mediaOf(item.listen)].flatMap((f) => (f === null ? [] : [f.file.toLowerCase()]));

/** The files of an entry in which a singer is heard: each needs that singer's yes before it may lie in a public area. */
export const voiceFilesOf = (kind: string, data: EntryData): string[] => listsOf(kind, data).filter(isVoiceItem).flatMap(filesOf);

/** The entry for a reader without an account: a voice nobody was asked about is not in it. */
export function shownToVisitors(kind: string, data: EntryData, agreed: ReadonlySet<string>): EntryData {
  const list = listsOf(kind, data);
  if (list.every((i) => !isVoiceItem(i))) return data;
  const kept = list.filter((i) => !isVoiceItem(i) || filesOf(i).every((f) => agreed.has(f)));
  return kept.length === list.length ? data : kind === ADDITION_KIND ? { ...data, items: { ...(data.items as Item), tracks: kept } } : { ...data, tracks: kept };
}
