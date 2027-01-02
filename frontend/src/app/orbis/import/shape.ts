/**
 * ORBIS IMPORT — ONE DOCUMENT READ BY ITS FORMAT (`formats.ts`): the sort of every value, unknown fields by name, computed ones refused.
 * What comes back holds only what was usable; every part knows its place (`at`), so that later findings can name it.
 */

import { isObject } from '../../core/jsonKit';
import { QUESTION_TYPES } from '../../cogita/questionTypes';
import { FIRST_MAX, FIRST_MIN, GROWTH_MAX, GROWTH_MIN, UNIT_MS } from '../../cogita/spacing';
import { readSync, type SyncSpan } from '../../cogita/story/sync';
import { STEP_TYPES, type Saying, type Slide, type StepType, type StoryValue, type Words } from '../content/content';
import { CLASS_MAX } from '../core/filters';
import { isLangMap } from '../questions/card';
import type { ErrorCode, Finding, WarningCode } from './findings';
import { keyed } from './findings';
import { ASK_ELSEWHERE, ASK_SHARED, COMPUTED, DOCUMENT, NAME, OWN_OR_BASE, type DocKind, type FieldSpec, type NodeSpec, type Sort, type THINGS } from './formats';

interface At { readonly at: string }
interface Named extends At { readonly name: string; readonly was?: string }
export interface DocSlide extends Named { readonly text?: Words; readonly drawing?: unknown; readonly image?: At & { readonly alt?: Words; readonly package?: string } | null; readonly audio?: DocSound | null; readonly groups?: readonly string[]; readonly picture?: Slide['picture'] | null; readonly says?: readonly (Saying & At)[] | null }
export interface DocSound extends At { readonly package?: string; readonly words?: Words | null; /** Only at a question: `false` is only read aloud. */ readonly needed?: boolean }
export interface DocPicture extends Named { readonly board?: unknown }
export interface DocEntrance extends Named { readonly title?: Words | null; readonly needs?: readonly string[]; readonly slides?: readonly DocSlide[] }
export interface DocGroup extends Named { readonly title?: Words }
export interface DocMistake extends At { readonly answer: unknown; readonly loses: Readonly<Record<string, number>> }
export interface DocQuestion extends Named {
  readonly groups?: readonly string[]; readonly covers?: Readonly<Record<string, number>>; readonly ask?: Readonly<Record<string, unknown>>; readonly audio?: DocSound | null; readonly mistakes?: readonly DocMistake[];
}
export interface DocBridge extends Named { readonly to?: string; readonly slides?: readonly DocSlide[] }
export interface DocRest extends At { readonly on: string; readonly place?: string; readonly role?: string }
export type InTower = 'questions' | 'groups' | 'slides' | 'entrances' | 'bridges' | 'pictures';
export interface DocTower extends Named {
  readonly title?: Words; readonly minutes?: number; readonly slides?: readonly DocSlide[]; readonly entrances?: readonly DocEntrance[]; readonly groups?: readonly DocGroup[];
  readonly questions?: readonly DocQuestion[]; readonly bridges?: readonly DocBridge[]; readonly pictures?: readonly DocPicture[]; readonly rests?: readonly DocRest[]; readonly remove?: At & { readonly [K in InTower]?: readonly string[] };
}
export interface DocRegion extends Named { readonly in?: string | null; readonly title?: Words; readonly question?: Words }
export interface DocShelf extends Named { readonly part: 'lexicon' | 'bibliotheca'; readonly library?: string }
/** `first` in minutes. */
export interface DocSpacing extends At { readonly first: number; readonly growth: number; readonly locked?: boolean }
export interface DocWorld extends At { readonly title?: Words; readonly language?: string; readonly audience?: string; readonly viewpoint?: string; readonly spacing?: DocSpacing | null; readonly cityLevel?: number | null; readonly shelves?: readonly DocShelf[] }

export type Listed = (typeof THINGS)[number];
export type DocThings = At & { readonly [K in Listed]?: readonly string[] };
export interface DocTitled extends At { readonly name: string; readonly title?: Words }
export interface DocFilter extends Named, DocThings {
  readonly title?: Words; readonly for?: Words; readonly curriculum?: DocTitled | null; readonly subject?: DocTitled; readonly class?: number; readonly since?: number | null; readonly except?: DocThings; readonly remove?: DocThings;
}

export type DocWhen =
  | { readonly value: string; readonly is?: StoryValue; readonly atLeast?: number; readonly atMost?: number } | { readonly step: string; readonly is: string } | { readonly visited: string; readonly is?: boolean }
  | { readonly group: string; readonly atLeast?: number; readonly atMost?: number } | { readonly tower: string; readonly won?: boolean } | { readonly any: readonly DocWhen[] } | { readonly not: readonly DocWhen[] };
type Effect = { readonly set?: Readonly<Record<string, StoryValue>>; readonly add?: Readonly<Record<string, number>> };
export interface DocOption extends At, Effect { readonly name?: string; readonly text: Words; readonly to: string | null; readonly when?: readonly DocWhen[] }
export const WAYS = ['next', 'yes', 'no', 'right', 'wrong', 'partial'] as const;
export interface DocStep extends Named, Effect, Partial<Record<(typeof WAYS)[number], string | null>> {
  readonly type?: StepType; readonly title?: Words | null; readonly text?: Words | null; readonly speaker?: Words | null; readonly drawing?: unknown; readonly image?: string | null; readonly alt?: Words; readonly audio?: string | null;
  readonly piece?: readonly [number, number] | null; readonly sync?: readonly SyncSpan[] | null; readonly syncFile?: string; readonly music?: string | null; readonly video?: string | null; readonly rest?: Words | null; readonly question?: string;
  readonly predict?: boolean; readonly options?: readonly DocOption[]; readonly once?: boolean; readonly when?: readonly DocWhen[];
}
export interface DocMedium extends Named { readonly title?: Words; readonly mime?: string; readonly duration?: number; readonly package?: string }
export type DocLinks = At & { readonly towers?: readonly string[]; readonly groups?: readonly string[] };
export interface DocStory extends Named {
  readonly title?: Words; readonly says?: Words; readonly regions?: readonly string[]; readonly towers?: readonly string[]; readonly groups?: readonly string[]; readonly needs?: DocLinks; readonly introduces?: DocLinks; readonly minutes?: number;
  readonly start?: string; readonly pause?: number; readonly media?: readonly DocMedium[]; readonly steps?: readonly DocStep[]; readonly remove?: At & { readonly steps?: readonly string[]; readonly media?: readonly string[] };
}

interface Head extends At { readonly collection?: string; readonly state?: number }
export interface WorldDoc extends Head { readonly kind: 'world'; readonly world?: DocWorld; readonly regions?: readonly DocRegion[]; readonly remove?: At & { readonly regions?: readonly string[]; readonly shelves?: readonly string[] } }
export interface RegionDoc extends Head { readonly kind: 'region'; readonly region?: DocRegion; readonly towers?: readonly DocTower[]; readonly remove?: At & { readonly towers?: readonly string[] } }
export interface TowerDoc extends Head { readonly kind: 'tower'; readonly region?: string; readonly tower?: DocTower }
export interface FilterDoc extends Head { readonly kind: 'filter'; readonly filters?: readonly DocFilter[]; readonly remove?: At & { readonly filters?: readonly string[] } }
export interface StoryDoc extends Head { readonly kind: 'story'; readonly stories?: readonly DocStory[]; readonly remove?: At & { readonly stories?: readonly string[] } }
export type Doc = WorldDoc | RegionDoc | TowerDoc | FilterDoc | StoryDoc;

export interface Say {
  readonly error: (path: string, code: ErrorCode, values?: Finding['values']) => void;
  readonly warn: (path: string, code: WarningCode, values?: Finding['values']) => void;
}

/** A name made of any words: what to propose instead of a wrong one. */
export const nameFrom = (text: string): string =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0142/gi, 'l').replace(/\u00df/g, 'ss').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'name';

/** The known field that is nearly written like this one. */
function near(key: string, known: readonly string[]): string {
  const plain = (s: string): string => s.toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, '');
  return known.find((k) => plain(k) === plain(key)) ?? '';
}
const unknown = (path: string, key: string, known: readonly string[], say: Say): void => {
  if (key.startsWith('//') || key.startsWith('$')) return;
  say.warn(path === '' ? key : `${path}.${key}`, 'unknownField', { field: key, near: near(key, known) || '—', known: known.join(', ') });
};

const isWords = (v: unknown): v is Words => typeof v === 'string' || (isLangMap(v) && Object.values(v).every((x) => typeof x === 'string'));

export const MINUTE = UNIT_MS.minute;
const within = (v: unknown, low: number, high: number): boolean => typeof v === 'number' && v >= low && v <= high;

/** `undefined`: not usable, and said. */
function value(sort: Sort, v: unknown, path: string, key: string, say: Say): unknown {
  const wrong = (want: Sort): undefined => { say.error(path, 'wrongType', { field: key, want }); return undefined; };
  switch (sort) {
    case 'name': case 'newName': {
      if (typeof v !== 'string') return wrong('name');
      const text = v.trim();
      if ((sort === 'name' ? NAME : OWN_OR_BASE).test(text)) return text;
      say.error(path, 'badName', { name: text, try: nameFrom(text) });
      return undefined;
    }
    case 'text': case 'ref': return typeof v === 'string' ? v.trim() : wrong(sort);
    case 'words': return isWords(v) ? v : wrong(sort);
    case 'count': return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : wrong(sort);
    case 'interval': return within(v, FIRST_MIN / MINUTE, FIRST_MAX / MINUTE) ? v : wrong(sort);
    case 'growth': return within(v, GROWTH_MIN, GROWTH_MAX) ? v : wrong(sort);
    case 'class': return within(v, 0, CLASS_MAX) && Number.isInteger(v) ? v : wrong(sort);
    case 'year': return within(v, 1900, 2999) && Number.isInteger(v) ? v : wrong(sort);
    case 'level': return within(v, 1, 9) && Number.isInteger(v) ? v : wrong(sort);
    case 'above': return v === true || (within(v, 1, 99) && Number.isInteger(v)) ? v : v === false ? undefined : wrong(sort);
    case 'picture': return typeof v === 'string' && v.trim() !== '' ? v.trim() : isObject(v) && isObject(v.board) ? { board: v.board } : wrong(sort);
    case 'yesNo': return typeof v === 'boolean' ? v : wrong(sort);
    case 'part': return v === 'lexicon' || v === 'bibliotheca' ? v : wrong(sort);
    case 'refs': case 'names': return Array.isArray(v) && v.every((x) => typeof x === 'string') ? v.map((x: string) => x.trim()) : wrong(sort);
    case 'shares': case 'losses': {
      if (!isObject(v)) return wrong(sort);
      const out: Record<string, number> = {};
      for (const [group, share] of Object.entries(v)) {
        const low = sort === 'shares' ? 1 : 0;
        if (typeof share === 'number' && share >= low && share <= 100) out[group.trim()] = share;
        else say.error(keyed(path, group), sort === 'shares' ? 'share' : 'loss', { group, share: typeof share === 'number' ? share : String(JSON.stringify(share)), try: typeof share === 'number' && share > 0 && share < 1 ? Math.round(share * 1000) / 10 : 60 });
      }
      return out;
    }
    case 'ask': return isObject(v) ? ask(v, path, say) : wrong(sort);
    case 'stepType': return (STEP_TYPES as readonly unknown[]).includes(v) ? v : wrong(sort);
    case 'medium': return typeof v === 'string' && v.trim() !== '' ? v.trim() : wrong(sort);
    case 'span': return Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && x >= 0) && v[1] > v[0] ? v : wrong(sort);
    case 'sync': { const spans = readSync(v); return Array.isArray(v) && spans.length === v.length ? spans : wrong(sort); }
    case 'values': return isObject(v) && Object.values(v).every(isValue) ? v : wrong(sort);
    case 'sums': return isObject(v) && Object.values(v).every((x) => typeof x === 'number' && Number.isFinite(x)) ? v : wrong(sort);
    case 'when': { const all = (Array.isArray(v) ? v : [v]).map(condition); return all.length > 0 && all.every((c) => c !== null) ? all : wrong(sort); }
    case 'any': case 'fixed': return v;
  }
}

const isValue = (v: unknown): v is StoryValue => typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v));
const CONDITIONS: Readonly<Record<string, readonly string[]>> = { value: ['is', 'atLeast', 'atMost'], step: ['is'], visited: ['is'], group: ['atLeast', 'atMost'], tower: ['won'], any: [], not: [] };
/** One condition of a story: exactly one of the seven, with what belongs to it. `null`: none. */
function condition(v: unknown): DocWhen | null {
  if (!isObject(v)) return null;
  const sorts = Object.keys(v).filter((k) => CONDITIONS[k] !== undefined), sort = sorts[0];
  if (sorts.length !== 1 || sort === undefined || Object.keys(v).some((k) => k !== sort && !CONDITIONS[sort]!.includes(k))) return null;
  if (sort === 'any' || sort === 'not') {
    const inner = (Array.isArray(v[sort]) ? v[sort] as unknown[] : [v[sort]]).map(condition);
    return inner.length > 0 && inner.every((c): c is DocWhen => c !== null) ? { [sort]: inner } as unknown as DocWhen : null;
  }
  const number = (k: string): boolean => v[k] === undefined || (typeof v[k] === 'number' && Number.isFinite(v[k])), some = v.atLeast !== undefined || v.atMost !== undefined;
  const good = typeof v[sort] === 'string' && v[sort] !== '' && number('atLeast') && number('atMost')
    && (sort === 'value' ? (v.is === undefined ? some : isValue(v.is) && !some) : sort === 'step' ? typeof v.is === 'string' : sort === 'visited' ? v.is === undefined || typeof v.is === 'boolean' : sort === 'group' ? some : v.won === undefined || typeof v.won === 'boolean');
  return good ? v as unknown as DocWhen : null;
}

/** The question itself: fields of a knowledge base are refused with the place where Orbis has them. */
function ask(v: Record<string, unknown>, path: string, say: Say): Record<string, unknown> {
  const form = typeof v.form === 'string' && v.form !== '' ? v.form : 'text';
  const known = [...ASK_SHARED, ...(QUESTION_TYPES.find((x) => x.form === form)?.fields ?? QUESTION_TYPES.flatMap((x) => x.fields)).filter((f) => f !== 'tags')];
  const out: Record<string, unknown> = {};
  for (const [key, one] of Object.entries(v)) {
    const place = ASK_ELSEWHERE[key];
    if (place !== undefined) say.error(`${path}.${key}`, 'askElsewhere', { field: key, place });
    else if (COMPUTED.has(key)) say.error(`${path}.${key}`, 'computed', { field: key });
    else if (known.includes(key)) out[key] = one;
    else unknown(path, key, known, say);
  }
  return out;
}

function read(spec: NodeSpec, v: Record<string, unknown>, path: string, say: Say): Record<string, unknown> & At {
  const out: Record<string, unknown> & At = { at: path };
  const known = Object.keys(spec.fields);
  const inside = (key: string): string => (path === '' ? key : `${path}.${key}`);
  for (const key of Object.keys(v)) {
    if (known.includes(key)) continue;
    if (COMPUTED.has(key)) say.error(inside(key), 'computed', { field: key }); else unknown(path, key, known, say);
  }
  for (const [key, field] of Object.entries(spec.fields)) {
    const got = v[key];
    if (got === undefined || (got === null && field.clear !== true)) {
      if (field.must === true) say.error(inside(key), 'missing', { field: key });
      continue;
    }
    const one = got === null ? null : fieldValue(field, got, inside(key), key, say);
    if (one !== undefined) (out as Record<string, unknown>)[key] = one;
  }
  return out;
}

function fieldValue(field: FieldSpec, v: unknown, path: string, key: string, say: Say): unknown {
  const { sort } = field;
  if (typeof sort === 'string') return value(sort, v, path, key, say);
  if (field.list !== true) {
    const raw = field.short !== undefined && typeof v === 'string' ? { [field.short === true ? 'name' : field.short]: v } : v;
    if (!isObject(raw)) { say.error(path, 'wrongType', { field: key, want: 'object' }); return undefined; }
    const one = read(sort, raw, path, say);
    /* What cannot be named says nothing; that it is missing is said already. */
    return field.short === true && one.name === undefined ? undefined : one;
  }
  if (!Array.isArray(v)) { say.error(path, 'wrongType', { field: key, want: 'list' }); return undefined; }
  const names = new Map<string, number>();
  return v.flatMap((raw: unknown, i) => {
    const at = `${path}[${i}]`;
    if (!isObject(raw)) { say.error(at, 'wrongType', { field: key, want: 'object' }); return []; }
    const one = read(sort, raw, at, say);
    if (Object.entries(sort.fields).some(([k, f]) => f.must === true && one[k] === undefined)) return [];
    if (typeof one.name === 'string') {
      const had = names.get(one.name);
      if (had !== undefined) { say.error(at, 'twice', { name: one.name, first: `${path}[${had}]` }); return []; }
      names.set(one.name, i);
    }
    return [one];
  });
}

export function readDocument(kind: DocKind, v: Record<string, unknown>, say: Say): Doc {
  /* Without a list and with nothing to remove it would be taken in without a word, and nothing would come of it. */
  if (kind === 'filter' && v.filters == null && !(isObject(v.remove) && v.remove.filters != null)) say.error('filters', 'missing', { field: 'filters' });
  if (kind === 'story' && v.stories == null && !(isObject(v.remove) && v.remove.stories != null)) say.error('stories', 'missing', { field: 'stories' });
  return { ...read(DOCUMENT[kind], v, '', say), kind } as unknown as Doc;
}
