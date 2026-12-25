/**
 * A WHOLE FOLDER OF RECORDINGS AT ONCE (2026-12-23) — the author's script cuts the sermons out of the recorder's files and names
 * them by date, time and track. Each file goes to the delivery held on that date at that time. Pure; the screen is
 * `CaptureMode.tsx` (FolderMatch).
 *
 * <code>
 *   2026-06-07_1109_Tr1.mp3       date 2026-06-07, 11:09, track Tr1
 *   070626_110947_Tr1.mp3         the recorder's own name: 07.06.26, 11:09:47, track Tr1
 *   2026-06-07_1109_Tr1.vtt       the timed transcript beside it (same name) — goes with the recording
 * </code>
 *
 * The time of a delivery: a recording already named like that (`label` "070626_110947_Tr1"), else the time in its occasion
 * ("Msza 11.00", "o 10:30"). A file goes to the delivery of its date whose time is nearest within the Mass window (from 15
 * minutes before the Mass begins until 90 minutes after — a sermon is said after the Gospel); with no time known, the one
 * delivery of that date. Two deliveries that fit equally: the file is offered to both and the author chooses.
 */

import { itemsOf, str, type EntryData, type LibEntry } from '../../../library/libraryKinds';

/** What counts of a file — `File` in the browser, a plain object in the check. */
export interface NamedFile { readonly name: string }

export interface Stamp {
  /** YYYY-MM-DD. */
  readonly date: string;
  /** Minutes after midnight; `null`: no time in the name. */
  readonly minute: number | null;
  /** "Tr1", or ''. */
  readonly track: string;
}

const real = (y: number, m: number, d: number): string => {
  const at = new Date(Date.UTC(y, m - 1, d));
  return y >= 1950 && y <= 2100 && at.getUTCFullYear() === y && at.getUTCMonth() === m - 1 && at.getUTCDate() === d
    ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
};
const minuteOf = (h: number, m: number): number | null => (h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : null);

const LONG = /(?<!\d)(\d{4})-(\d{2})-(\d{2})[_ T.-]?(?:(\d{2})[.:h]?(\d{2})(?:[.:]?(\d{2}))?)?(?!\d)/u;
const COMPACT = /(?<!\d)(\d{4})(\d{2})(\d{2})[_ T-](\d{2})(\d{2})(\d{2})?(?!\d)/u;
/** The recorder: ddmmyy_hhmmss. */
const RECORDER = /(?<!\d)(\d{2})(\d{2})(\d{2})[_ -](\d{2})(\d{2})(\d{2})(?!\d)/u;
const TRACK = /(?:^|[_ .-])(tr(?:ack)?\s*\d{1,2})(?=$|[_ .-])/iu;

/** The track in a file or recording name ("Tr1"), or ''. */
export function trackOf(name: string): string {
  const hit = TRACK.exec(name.replace(/\.[a-z0-9]{2,4}$/iu, ''));
  return hit === null ? '' : hit[1]!.replace(/\s+/gu, '').replace(/^track/iu, 'Tr').replace(/^tr/iu, 'Tr');
}

/** Date, time and track in a file or recording name; `null`: no date in it. */
export function stampOf(name: string): Stamp | null {
  const base = name.replace(/\.[a-z0-9]{2,4}$/iu, '');
  const track = trackOf(base);
  let m = LONG.exec(base);
  if (m !== null) {
    const date = real(Number(m[1]), Number(m[2]), Number(m[3]));
    if (date !== '') return { date, minute: m[4] === undefined ? null : minuteOf(Number(m[4]), Number(m[5])), track };
  }
  m = COMPACT.exec(base);
  if (m !== null) {
    const date = real(Number(m[1]), Number(m[2]), Number(m[3]));
    if (date !== '') return { date, minute: minuteOf(Number(m[4]), Number(m[5])), track };
  }
  m = RECORDER.exec(base);
  if (m !== null) {
    const date = real(2000 + Number(m[3]), Number(m[2]), Number(m[1]));
    if (date !== '') return { date, minute: minuteOf(Number(m[4]), Number(m[5])), track };
  }
  return null;
}

/** "Msza 11.00", "o 10:30", "18h" → minutes; the first time in the words. */
export function timeInWords(words: string): number | null {
  const m = /(?<![\d.,:])([01]?\d|2[0-3])[.:h](\d{2})(?![\d])/u.exec(words) ?? /(?<![\d.,:])([01]?\d|2[0-3])\s?h(?![\w])/u.exec(words);
  return m === null ? null : minuteOf(Number(m[1]), Number(m[2] ?? 0));
}

export interface DeliveryTime {
  readonly minute: number | null;
  /** `true`: from the name of a recording (the second it began), `false`: from the occasion (when the Mass began). */
  readonly exact: boolean;
}

/** When a delivery was held: from a recording named by the recorder, else from its occasion. */
export function deliveryTime(data: EntryData): DeliveryTime {
  for (const r of itemsOf(data, 'recordings')) {
    const file = r.file as { name?: unknown } | undefined;
    for (const name of [str(r, 'label'), typeof file?.name === 'string' ? file.name : '']) {
      const s = name === '' ? null : stampOf(name);
      if (s !== null && s.minute !== null) return { minute: s.minute, exact: true };
    }
  }
  return { minute: timeInWords(str(data, 'occasion')), exact: false };
}

/** The Mass window: from 15 minutes before it begins to 90 minutes after; a recording's own time: 3 minutes either way. */
export const BEFORE = 15;
export const AFTER = 90;
const EXACT = 3;

export type MatchHow = 'time' | 'date' | 'choose' | 'none';

export interface FileMatch<F extends NamedFile> {
  readonly file: F;
  /** The timed transcript beside it (same name, `.vtt`). */
  readonly vtt: F | null;
  readonly stamp: Stamp | null;
  /** The delivery it goes to; `null`: none (yet). */
  readonly delivery: string | null;
  /** Every delivery that fits, the best first — two or more with `how: 'choose'`. */
  readonly candidates: readonly string[];
  readonly how: MatchHow;
  /** The delivery has a recording of the same track already (`replacedIn`): it is replaced only when the author says so. */
  readonly replaces: boolean;
  /**
   * 2026-12-23 — this very file (by its name) is stored at that delivery already: an earlier run got so far. It is not uploaded
   * again; only a ticked „replace" sends it once more.
   */
  readonly stored: boolean;
}

export interface FolderMatch<F extends NamedFile> {
  readonly files: readonly FileMatch<F>[];
  /** Deliveries on the folder's dates that got no file. */
  readonly without: readonly string[];
  /** Files that are neither a recording nor its transcript. */
  readonly ignored: readonly F[];
}

const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|mp4|webm)$/iu;
const VTT = /\.vtt$/iu;
const stem = (name: string): string => name.replace(/\.[a-z0-9]{2,4}$/iu, '').toLowerCase();

const hasFile = (r: Record<string, unknown>): boolean => r.file !== undefined && r.file !== null && r.file !== '';
const fileName = (r: Record<string, unknown>): string => { const f = r.file as { name?: unknown } | undefined; return typeof f?.name === 'string' ? f.name : ''; };

/** 2026-12-23 — does the delivery hold this file already (a recording whose stored file has that name)? */
export const storedIn = (data: EntryData, name: string): boolean =>
  itemsOf(data, 'recordings').some((r) => hasFile(r) && fileName(r).toLowerCase() === name.toLowerCase());

/**
 * THE RECORDING A FILE WOULD REPLACE: the one of the same track (by its label, else its file's name). A file without a track,
 * or a track the delivery does not have yet, replaces nothing — it comes beside the others. So Tr1 and Tr2 of one Mass never
 * push each other out.
 */
export function replacedIn(data: EntryData, name: string): Record<string, unknown> | null {
  const track = trackOf(name);
  if (track === '') return null;
  return itemsOf(data, 'recordings').find((r) => hasFile(r) && (trackOf(str(r, 'label')) || trackOf(fileName(r))) === track) ?? null;
}

/** Where one recording belongs: the delivery, every one that fits (the best first), and how it was found. */
export interface DeliveryFit {
  readonly stamp: Stamp | null;
  readonly delivery: string | null;
  readonly candidates: readonly string[];
  readonly how: MatchHow;
}

/**
 * 2026-12-25 (common goal package 8) — THE ONE FUNCTION that finds the delivery a recording belongs to, by the date and time
 * in its name: for a folder (`matchFolder`), for Zapis (a dropped folder goes through it; what it does not place becomes a
 * new sermon) and for a package (a recording the document names nowhere is said to fit, `package.ts`). Deliveries of
 * sermons only — lessons in classes are left out by the caller.
 */
export function deliveryFor(name: string, deliveries: readonly LibEntry[]): DeliveryFit {
  const stamp = stampOf(name);
  const none: DeliveryFit = { stamp, delivery: null, candidates: [], how: 'none' };
  if (stamp === null) return none;
  const day = deliveries.filter((d) => str(d.data, 'date').slice(0, 10) === stamp.date);
  if (day.length === 0) return none;
  const timed = day.map((d) => ({ d, at: deliveryTime(d.data) }));
  if (stamp.minute !== null && timed.some((x) => x.at.minute !== null)) {
    const fit = timed.flatMap(({ d, at }) => {
      if (at.minute === null) return [];
      const diff = stamp.minute! - at.minute;
      const ok = at.exact ? Math.abs(diff) <= EXACT : diff >= -BEFORE && diff <= AFTER;
      /* Distance: a Mass that began before the file counts as nearer than one that begins after it. */
      return ok ? [{ d, far: at.exact ? Math.abs(diff) / 10 : diff >= 0 ? diff : -diff * 4 }] : [];
    }).sort((a, b) => a.far - b.far);
    if (fit.length === 0) {
      /* No timed delivery fits: the deliveries of that day without a time are still open (one: it; several: choose). */
      const open = timed.filter((x) => x.at.minute === null).map((x) => x.d.id);
      return open.length === 0 ? none : open.length === 1 ? { ...none, delivery: open[0]!, candidates: open, how: 'date' } : { ...none, candidates: open, how: 'choose' };
    }
    const candidates = fit.map((x) => x.d.id);
    const tie = fit.length > 1 && Math.abs(fit[0]!.far - fit[1]!.far) < 1;
    return tie ? { ...none, candidates, how: 'choose' } : { ...none, delivery: fit[0]!.d.id, candidates, how: 'time' };
  }
  const candidates = day.map((d) => d.id);
  return day.length === 1 ? { ...none, delivery: day[0]!.id, candidates, how: 'date' } : { ...none, candidates, how: 'choose' };
}

/**
 * MATCH A FOLDER to the deliveries (any order of files; deliveries of sermons only — lessons in classes are left out by the
 * caller). Each delivery gets at most one file per track; a second file of the same time with another track goes with it.
 */
export function matchFolder<F extends NamedFile>(files: readonly F[], deliveries: readonly LibEntry[]): FolderMatch<F> {
  const vtts = new Map(files.filter((f) => VTT.test(f.name)).map((f) => [stem(f.name), f]));
  const media = files.filter((f) => AUDIO.test(f.name)).sort((a, b) => a.name.localeCompare(b.name));
  const ignored = files.filter((f) => !AUDIO.test(f.name) && !VTT.test(f.name));
  const taken = new Set<string>();
  const out: FileMatch<F>[] = media.map((file): FileMatch<F> => ({
    file, vtt: vtts.get(stem(file.name)) ?? null, replaces: false, stored: false, ...deliveryFor(file.name, deliveries)
  })).map((m) => {
    if (m.delivery === null) return m;
    /* One file per track and delivery: a second one of the same track is offered, not taken. */
    const key = `${m.delivery}|${m.stamp?.track ?? ''}`;
    if (taken.has(key)) return { ...m, delivery: null, how: 'choose' as const };
    taken.add(key);
    return m;
  }).map((m) => {
    const d = m.delivery === null ? undefined : deliveries.find((x) => x.id === m.delivery);
    return d === undefined ? m : { ...m, replaces: replacedIn(d.data, m.file.name) !== null, stored: storedIn(d.data, m.file.name) };
  });
  const dates = new Set(out.flatMap((m) => (m.stamp === null ? [] : [m.stamp.date])));
  const got = new Set(out.flatMap((m) => (m.delivery === null ? [] : [m.delivery])));
  const without = deliveries.filter((d) => dates.has(str(d.data, 'date').slice(0, 10)) && !got.has(d.id)).map((d) => d.id);
  return { files: out, without, ignored };
}

/** The author's choice for a file: another delivery (or none). */
export function chooseDelivery<F extends NamedFile>(m: FileMatch<F>, delivery: string | null, deliveries: readonly LibEntry[]): FileMatch<F> {
  const d = delivery === null ? undefined : deliveries.find((x) => x.id === delivery);
  return { ...m, delivery: d?.id ?? null, replaces: d === undefined ? false : replacedIn(d.data, m.file.name) !== null, stored: d === undefined ? false : storedIn(d.data, m.file.name) };
}

/**
 * THE NEW RECORDINGS OF A DELIVERY: `replace` — the recording of the same track (`replacedIn`) gives way, its id stays; with
 * none of that track (or `replace` false) the file comes beside the others. Apply the files of one delivery one after another. The label is the file's name without its ending (as the recorder named it).
 */
export function recordingsWith(data: EntryData, add: { readonly name: string; readonly file: unknown; readonly vtt?: unknown }, replace: boolean): Record<string, unknown>[] {
  const list = itemsOf(data, 'recordings');
  const label = add.name.replace(/\.[a-z0-9]{2,4}$/iu, '');
  const item = (id: string): Record<string, unknown> => ({ id, label, file: add.file, ...(add.vtt === undefined || add.vtt === null ? {} : { vtt: add.vtt }) });
  const old = replace ? replacedIn(data, add.name) : null;
  if (old !== null) {
    const at = list.indexOf(old);
    return list.map((r, i) => (i === at ? item(str(r, 'id') || `n${i + 1}`) : r));
  }
  let n = list.length + 1;
  while (list.some((r) => r.id === `n${n}`)) n += 1;
  return [...list, item(`n${n}`)];
}

/** The stored files of a recording (its sound and its VTT) that belong to this library — what to remove once it gave way. */
export function ownFiles(recording: Record<string, unknown>, libraryId: string): string[] {
  return [recording.file, recording.vtt].flatMap((ref) => {
    const r = ref as { file?: unknown; library?: unknown } | null | undefined;
    return r !== null && typeof r === 'object' && typeof r.file === 'string' && r.file !== '' && (r.library === undefined || r.library === libraryId) ? [r.file] : [];
  });
}

/** "11:09" for minutes after midnight. */
export const clockOf = (minute: number | null): string => (minute === null ? '' : `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`);
