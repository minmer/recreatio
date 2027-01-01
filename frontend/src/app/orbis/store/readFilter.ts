/** ORBIS STORE — THE ENTRY OF A FILTER, read tolerantly as all others (`read.ts`), and its ids short and whole: a curriculum names thousands. */

import { isObject } from '../../core/jsonKit';
import type { FilterEntry, FilterThings, Named } from '../content/content';
import { CLASS_MAX } from '../core/filters';
import { readInnerId, readTowerId } from '../core/ids';
import type { LayerId } from '../core/types';
import { finite, strings, text, words, type Miss } from './read';

/** `<layer>:1#2` of the layer itself is stored as `:1#2`. */
const short = (id: string, layer: LayerId): string => id.split(/(?=[#?])/).map((p) => (p.startsWith(`${layer}:`) ? p.slice(layer.length) : /^[#?]/.test(p) && p.startsWith(`${layer}:`, 1) ? p[0] + p.slice(layer.length + 1) : p)).join('');
const whole = (id: string, layer: LayerId): string => id.replace(/^:/, `${layer}:`).replace(/([#?]):/, `$1${layer}:`);

const LISTS = ['regions', 'towers', 'groups', 'questions'] as const;
const FITS: { readonly [K in (typeof LISTS)[number]]: (id: string) => boolean } = {
  regions: (id) => readTowerId(id) !== null, towers: (id) => readTowerId(id) !== null, groups: (id) => readInnerId(id)?.kind === 'group', questions: (id) => readInnerId(id)?.kind === 'question'
};

function things(raw: unknown, layer: LayerId, part: string, miss: Miss): FilterThings {
  const d = isObject(raw) ? raw : {};
  const list = (key: (typeof LISTS)[number]): string[] => {
    const said = strings(d[key]).map((id) => whole(id, layer)), out = [...new Set(said.filter(FITS[key]))];
    if ((d[key] !== undefined && !Array.isArray(d[key])) || said.some((id) => !FITS[key](id))) miss(`${part}${key}`);
    return out;
  };
  return { regions: list('regions'), towers: list('towers'), groups: list('groups'), questions: list('questions') };
}
const named = (raw: unknown): Named | undefined => (isObject(raw) && text(raw.name) !== '' ? { name: text(raw.name), title: words(raw.title) } : undefined);

export function readFilter(d: Record<string, unknown>, layer: LayerId, miss: Miss): FilterEntry | null {
  if (text(d.name) === '') return null;
  const curriculum = named(d.curriculum), subject = named(d.subject);
  const at = finite(d.class) && Number.isInteger(d.class) && d.class >= 0 && d.class <= CLASS_MAX ? d.class : undefined;
  const step = curriculum !== undefined && subject !== undefined && at !== undefined;
  /* Half a step is none: it would stand among the extras and bring a class nobody chose. */
  if (!step && (d.curriculum !== undefined || d.subject !== undefined || d.class !== undefined)) return null;
  const list = (key: 'more' | 'less'): readonly string[] => things({ groups: d[key] }, layer, `${key}.`, miss).groups;
  const more = list('more'), less = list('less');
  return {
    v: 1, name: text(d.name), title: words(d.title), for: words(d.for), ...(step ? { curriculum, subject, class: at, ...(finite(d.since) ? { since: d.since } : {}) } : {}),
    ...things(d, layer, '', miss), except: things(d.except, layer, 'except.', miss), ...(more.length === 0 ? {} : { more }), ...(less.length === 0 ? {} : { less })
  };
}

/** As it goes into the entry. */
export function storedFilter(f: FilterEntry, layer: LayerId): FilterEntry {
  const ids = (list: readonly string[]): string[] => list.map((id) => short(id, layer));
  const all = (t: FilterThings): FilterThings => ({ regions: ids(t.regions), towers: ids(t.towers), groups: ids(t.groups), questions: ids(t.questions) });
  return { ...f, ...all(f), except: all(f.except), ...(f.more === undefined ? {} : { more: ids(f.more) }), ...(f.less === undefined ? {} : { less: ids(f.less) }) };
}
