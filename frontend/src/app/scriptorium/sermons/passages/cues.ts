/**
 * THE EXACT TIMES OF A RECORDING (2026-12-27) — every cue of a subtitle file with its start and end in milliseconds, and the time of each
 * word where the file has them. The transcript stays the one text the author reads and corrects; the cues say WHEN.
 *
 * Stored as the delivery's field `cues` (sealed like everything; never for a visitor: they hold the words before they were corrected), one
 * line per cue:
 * <code>
 *   start_ms ⟨space⟩ length_ms ⟨tab⟩ words [⟨tab⟩ offset of each word in ms, separated by spaces]
 * </code>
 * Pure: read by the import check in the service too.
 */

export interface Cue {
  /** Milliseconds. */
  readonly at: number;
  readonly end: number;
  readonly words: string;
  /** The start of every word, from `at`. */
  readonly offsets?: readonly number[];
}

const STAMP = String.raw`(?:(\d{1,3}):)?(\d{1,3}):(\d{2})(?:[.,](\d{1,3}))?`;
const ARROW = new RegExp(String.raw`^\s*${STAMP}\s*-->\s*${STAMP}`);
const INNER = new RegExp(String.raw`<${STAMP}>`, 'g');
const ms = (h: string | undefined, m: string | undefined, s: string | undefined, f: string | undefined): number =>
  ((Number(h ?? 0) * 60 + Number(m ?? 0)) * 60 + Number(s ?? 0)) * 1000 + Number((f ?? '0').padEnd(3, '0'));
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const wordsOf = (text: string): string[] => text.split(/\s+/).filter((w) => w !== '');

/** A cue without an end lasts until the next one, at most as long as its words take. */
function closed(list: readonly { at: number; end: number | null; words: string; offsets?: number[] }[]): Cue[] {
  return list.map((c, i) => {
    const next = list[i + 1]?.at ?? Infinity;
    const end = c.end !== null && c.end > c.at ? c.end : Math.min(next, c.at + 600 + wordsOf(c.words).length * 450);
    return { at: c.at, end, words: c.words, ...(c.offsets === undefined ? {} : { offsets: c.offsets }) };
  });
}

/** What a program for writing down speech delivers (VTT, SRT, the JSON of Whisper) as cues; `null`: none of them. */
export function cuesFrom(raw: string): Cue[] | null {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (/^\s*[{[]/.test(text)) return fromJson(text);
  const lines = text.split('\n');
  if (!lines.some((line) => ARROW.test(line))) return null;
  const out: { at: number; end: number; words: string; offsets?: number[] }[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const rows = block.split('\n');
    const i = rows.findIndex((line) => ARROW.test(line));
    if (i < 0) continue;
    const m = ARROW.exec(rows[i]!)!;
    const at = ms(m[1], m[2], m[3], m[4]);
    const end = ms(m[5], m[6], m[7], m[8]);
    const body = rows.slice(i + 1).join(' ');
    const words = body.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (words !== '') { const offsets = innerTimes(body, at); out.push({ at, end, words, ...(offsets === null ? {} : { offsets }) }); }
  }
  return closed(out);
}

/** "<00:01.200><c> word</c>" — a time before each word; `null`: the cue has none. */
function innerTimes(body: string, at: number): number[] | null {
  if (body.search(INNER) < 0) return null;
  const out: number[] = [];
  let now = 0;
  let last = 0;
  const take = (piece: string) => { for (const _w of wordsOf(piece.replace(/<[^>]+>/g, ''))) out.push(now); };
  for (const m of body.matchAll(INNER)) {
    take(body.slice(last, m.index));
    now = Math.max(0, ms(m[1], m[2], m[3], m[4]) - at);
    last = m.index + m[0].length;
  }
  take(body.slice(last));
  return out;
}

function fromJson(text: string): Cue[] | null {
  let doc: unknown;
  try { doc = JSON.parse(text); } catch { return null; }
  const list = Array.isArray(doc) ? doc : isObj(doc) ? doc.segments : null;
  if (!Array.isArray(list)) return null;
  const sec = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) : null);
  const out = list.filter(isObj).flatMap((s) => {
    const at = sec(s.start);
    const words = typeof s.text === 'string' ? s.text.replace(/\s+/g, ' ').trim() : '';
    if (at === null || words === '') return [];
    const each = Array.isArray(s.words) ? s.words.filter(isObj).map((w) => sec(w.start)) : [];
    const offsets = each.length === wordsOf(words).length && each.every((x) => x !== null) ? each.map((x) => Math.max(0, x! - at)) : undefined;
    return [{ at, end: sec(s.end), words, ...(offsets === undefined ? {} : { offsets }) }];
  });
  return out.length === 0 ? null : closed(out);
}

export const cuesText = (cues: readonly Cue[]): string =>
  cues.map((c) => `${c.at} ${Math.max(0, c.end - c.at)}\t${c.words.replace(/\s+/g, ' ')}${c.offsets === undefined ? '' : `\t${c.offsets.join(' ')}`}`).join('\n');

/** The stored field back as cues; what is no such line is left out. */
export function readCues(stored: string): Cue[] {
  const out: Cue[] = [];
  for (const line of stored.split('\n')) {
    const [head = '', words = '', offsets] = line.split('\t');
    const m = /^(\d+) (\d+)$/.exec(head);
    if (m === null || words === '') continue;
    const at = Number(m[1]);
    const each = offsets === undefined ? [] : offsets.split(' ').map(Number);
    out.push({ at, end: at + Number(m[2]), words, ...(each.length > 0 && each.every(Number.isFinite) ? { offsets: each } : {}) });
  }
  return out;
}
/** What a file or a hand wrote into the field: a raw subtitle becomes the stored form, the stored form stays; `null`: neither. */
export function cuesField(value: string): string | null {
  if (value.trim() === '') return '';
  const cues = cuesFrom(value);
  if (cues !== null) return cuesText(cues);
  return readCues(value).length > 0 ? value : null;
}

/* -- Words with a time -------------------------------------------------------------------------------------------------------------- */

export interface TimedWord {
  readonly word: string;
  /** Without accents and signs; '' for a word made of signs alone. */
  readonly folded: string;
  readonly at: number;
  readonly end: number;
}
export const foldWord = (w: string): string => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[^\p{L}\p{N}]+/gu, ''); // i18n-ignore

/** Every word of the cues with its time: the file's own, else spread over the cue by the length of the words. */
export function timedWords(cues: readonly Cue[]): TimedWord[] {
  const out: TimedWord[] = [];
  for (const c of cues) {
    const words = wordsOf(c.words);
    const total = words.reduce((sum, w) => sum + w.length + 1, 0);
    let before = 0;
    words.forEach((word, i) => {
      const own = c.offsets?.[i];
      const at = own !== undefined ? c.at + own : c.at + ((c.end - c.at) * before) / total;
      before += word.length + 1;
      const next = c.offsets?.[i + 1];
      const end = c.offsets !== undefined ? (next === undefined ? c.end : c.at + next) : c.at + ((c.end - c.at) * before) / total;
      out.push({ word, folded: foldWord(word), at: Math.round(at), end: Math.round(Math.max(at, end)) });
    });
  }
  return out;
}

/**
 * THE AUTHOR'S WORDS OVER THE CUES: which cue word each word of a text is, so a corrected word keeps the time of its place. `from`, `to`: the
 * part of the cue words that comes into question. Returns one time per word of the text.
 */
export function alignWords(text: readonly string[], cue: readonly TimedWord[], from = 0, to = cue.length): { at: number; end: number }[] {
  const n = text.length;
  const m = to - from;
  if (n === 0) return [];
  if (m <= 0) { const at = cue[Math.min(from, cue.length - 1)]?.at ?? 0; return text.map(() => ({ at, end: at })); }
  const a = text.map(foldWord);
  const hit = new Array<number>(n).fill(-1);
  if (n * m <= 4_000_000) {
    /* the longest common run of words, in one table */
    const w = m + 1;
    const table = new Uint16Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) table[i * w + j] = a[i] !== '' && a[i] === cue[from + j]!.folded ? table[(i + 1) * w + j + 1]! + 1 : Math.max(table[(i + 1) * w + j]!, table[i * w + j + 1]!);
    for (let i = 0, j = 0; i < n && j < m;) {
      if (a[i] !== '' && a[i] === cue[from + j]!.folded) { hit[i] = from + j; i += 1; j += 1; } else if (table[(i + 1) * w + j]! >= table[i * w + j + 1]!) i += 1; else j += 1;
    }
  } else {
    /* a long text without times of its own: piece by piece, each piece near where it should stand */
    const size = 400;
    const out: { at: number; end: number }[] = [];
    for (let i = 0; i < n; i += size) {
      const lo = Math.max(from, from + Math.floor((i / n) * m) - 900);
      const hi = Math.min(to, from + Math.ceil(((i + size) / n) * m) + 900);
      out.push(...alignWords(text.slice(i, i + size), cue, lo, hi));
    }
    return out;
  }
  /* what found no partner lies between its neighbours */
  const out: { at: number; end: number }[] = [];
  for (let i = 0; i < n; i += 1) {
    if (hit[i]! >= 0) { out.push({ at: cue[hit[i]!]!.at, end: cue[hit[i]!]!.end }); continue; }
    let j = i;
    while (j < n && hit[j]! < 0) j += 1;
    const start = i === 0 ? cue[from]!.at : out[i - 1]!.end;
    const stop = Math.max(start, j < n ? cue[hit[j]!]!.at : cue[to - 1]!.end);
    for (let k = i; k < j; k += 1) out.push({ at: Math.round(start + ((stop - start) * (k - i)) / (j - i)), end: Math.round(start + ((stop - start) * (k - i + 1)) / (j - i)) });
    i = j - 1;
  }
  return out;
}

/* -- Does this quote stand there? -------------------------------------------------------------------------------------------------- */

/** How well a run of words stands at a place: the share of its words found in order within a window a little longer than itself. */
function shareAt(words: readonly string[], cue: readonly TimedWord[], at: number): number {
  let found = 0;
  let j = at;
  const stop = Math.min(cue.length, at + words.length + 3);
  for (const w of words) { let k = j; while (k < stop && cue[k]!.folded !== w) k += 1; if (k < stop) { found += 1; j = k + 1; } }
  return found / words.length;
}
const ENOUGH = 0.7;

export interface QuotePlace { readonly ok: boolean; /** Seconds: where the words really stand, when not at the given time. */ readonly nearest?: number }

/** Whether the first words of a passage stand at its beginning (seconds); two and a half seconds to either side count as "there". */
export function quoteAt(quote: string, cues: readonly TimedWord[], from: number): QuotePlace {
  const words = quote.split(/\s+/).map(foldWord).filter((w) => w !== '').slice(0, 14);
  if (words.length === 0 || cues.length === 0) return { ok: true };
  const near = 2500;
  let best: { at: number; share: number } | null = null;
  for (let i = 0; i < cues.length; i += 1) {
    if (cues[i]!.folded !== words[0] && cues[i]!.folded !== words[1]) continue;
    const share = shareAt(words, cues, i);
    if (share < ENOUGH) continue;
    const away = Math.abs(cues[i]!.at - from * 1000);
    if (away <= near) return { ok: true };
    if (best === null || share > best.share + 0.15 || (share >= best.share - 0.15 && away < Math.abs(best.at - from * 1000))) best = { at: cues[i]!.at, share };
  }
  return best === null ? { ok: false } : { ok: false, nearest: Math.round(best.at / 100) / 10 };
}

/** The words said between two moments (seconds). */
export const wordsBetween = (cues: readonly TimedWord[], from: number, to: number): TimedWord[] => cues.filter((w) => w.end > from * 1000 && w.at < to * 1000);
