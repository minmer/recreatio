/**
 * VERSIONS — THE SHAPES, and how a stored carrier is read. Light on purpose: the kinds of the Library and the guard of public things load this
 * with the first picture, everything that reads books comes later (`carrier.ts`, `load.ts`).
 */
import type { Unit } from '../liturgy/schema';

/** First and last word, counted from 1 through everything that stands at the place. */
export type WordRange = readonly [number, number];
/** Where an entry of mine holds its words. */
export type OwnField = 'body' | 'plan' | 'transcript' | 'lyrics';
export interface Mark { readonly rev: string; readonly key?: string }
export type Carrier =
  /** A source text. `part`: the key of the part, for a book whose places say nothing (no pages, no numbers). */
  | Mark & { readonly in: 'source'; readonly work: string; readonly locator: string; readonly part?: string; readonly words?: WordRange }
  /** A text of Liturgia: whole, some of its units, or some of its words. */
  | Mark & { readonly in: 'liturgy'; readonly entry: string; readonly units?: readonly string[]; readonly words?: WordRange }
  /** My own text as written (a building block without a body: its points), or a delivery as spoken (`from`, `to`: seconds of the recording). */
  | Mark & { readonly in: 'text'; readonly entry: string; readonly field: OwnField; readonly words?: WordRange; readonly from?: number; readonly to?: number }
  | Mark & { readonly in: 'quote'; readonly entry: string; readonly words?: WordRange }
  | Mark & { readonly in: 'wording'; readonly entry: string; readonly units?: readonly string[]; readonly words?: WordRange };

/** A unit of a division; `sec`: when it is said in the recording. */
export type VUnit = Unit & { readonly sec?: readonly [number, number] };
/** One way to divide the words. It holds for the wording with the hash `on` and for no other. */
export interface Division { readonly id: string; readonly title?: string; readonly source?: string; readonly on: string; readonly units: readonly VUnit[] }

export type Missing = 'text' | 'place' | 'words' | 'unit';
export type Words =
  | { readonly state: 'same'; readonly text: string; readonly rev: string; readonly divisions: readonly Division[]; readonly signs?: true;
    /** Where the words stand now, if they are counted. */
    readonly words?: WordRange; readonly moved?: true }
  | { readonly state: 'changed'; readonly now: string }
  | { readonly state: 'missing'; readonly why: Missing }
  | { readonly state: 'closed' };
export const CLOSED: Words = { state: 'closed' };
export const missing = (why: Missing): Words => ({ state: 'missing', why });

/* -- Reading a stored one --------------------------------------------------------------------------------------------------------- */

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const range = (v: unknown): WordRange | undefined => (Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && (n as number) > 0) && (v[0] as number) <= (v[1] as number) ? [v[0] as number, v[1] as number] : undefined);
const idList = (v: unknown): string[] | undefined => { const out = (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string' && x !== ''); return out.length === 0 ? undefined : out; };
const seconds = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
const FIELDS: readonly OwnField[] = ['body', 'plan', 'transcript', 'lyrics'];

/** A carrier as it is stored; `null`: it is none, or it does not say which words it means. */
export function readCarrier(raw: unknown): Carrier | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>, rev = text(o.rev), key = text(o.key);
  if (!/^v[0-9a-f]{16}$/.test(rev)) return null;
  const mark = { rev, ...(/^k[0-9a-f]{16}$/.test(key) ? { key } : {}) }, words = range(o.words), units = idList(o.units);
  if (o.in === 'source') return text(o.work) === '' ? null : { in: 'source', work: text(o.work), locator: text(o.locator), ...(text(o.part) === '' ? {} : { part: text(o.part) }), ...(words === undefined ? {} : { words }), ...mark };
  if (text(o.entry) === '') return null;
  const entry = text(o.entry);
  switch (o.in) {
    case 'liturgy': case 'wording': return { in: o.in, entry, ...(units === undefined ? {} : { units }), ...(words === undefined || units !== undefined ? {} : { words }), ...mark };
    case 'quote': return { in: 'quote', entry, ...(words === undefined ? {} : { words }), ...mark };
    case 'text': {
      const field = FIELDS.find((f) => f === o.field), from = seconds(o.from), to = seconds(o.to);
      if (field === undefined) return null;
      return { in: 'text', entry, field, ...(words === undefined ? {} : { words }), ...(from === undefined || to === undefined || to <= from ? {} : { from, to }), ...mark };
    }
    default: return null;
  }
}
/** The entry or work a carrier names. */
export const targetOf = (c: Carrier): string => (c.in === 'source' ? c.work : c.entry);
