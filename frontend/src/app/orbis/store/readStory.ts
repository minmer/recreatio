/** ORBIS STORE — A STORY, its entry and its steps, read tolerantly as all others (`read.ts`). */

import { isObject } from '../../core/jsonKit';
import { STEP_TYPES, type StepType, type StoryEntry, type StoryFile, type StoryMedia, type StoryOption, type StoryStep, type StoryThings, type StoryValue, type StoryWhen } from '../content/content';
import { readInnerId, readTowerId } from '../core/ids';
import { count, fileRef, finite, items, strings, text, words, type Miss } from './read';

type Raw = Record<string, unknown>;
const isTower = (id: string): boolean => readTowerId(id) !== null;
const isInner = (kind: 'group' | 'question') => (id: string): boolean => readInnerId(id)?.kind === kind;
const things = (raw: unknown): StoryThings => { const d = isObject(raw) ? raw : {}; return { towers: strings(d.towers).filter(isTower), groups: strings(d.groups).filter(isInner('group')) }; };

function medium(raw: Raw): StoryMedia | null {
  if (text(raw.name) === '' || text(raw.mime) === '') return null;
  const ref = fileRef(raw);
  return { name: text(raw.name), package: text(raw.package), mime: text(raw.mime), ...(raw.title == null ? {} : { title: words(raw.title) }), ...(finite(raw.duration) && raw.duration > 0 ? { duration: raw.duration } : {}), ...(ref ?? {}) };
}

export function readStory(d: Raw, miss: Miss): StoryEntry | null {
  const content = fileRef(d.content);
  if (text(d.name) === '' || content === null) return null;
  return {
    v: 1, name: text(d.name), title: words(d.title), says: words(d.says), regions: strings(d.regions).filter(isTower), towers: strings(d.towers).filter(isTower), groups: strings(d.groups).filter(isInner('group')),
    needs: things(d.needs), introduces: things(d.introduces), minutes: finite(d.minutes) && d.minutes > 0 ? d.minutes : 0, steps: count(d.steps), ...(d.sound === true ? { sound: true } : {}),
    questions: strings(d.questions).filter(isInner('question')), content, media: items(d.media, 'media', miss, medium)
  };
}

const isValue = (v: unknown): v is StoryValue => typeof v === 'string' || typeof v === 'boolean' || finite(v);
const values = (v: unknown): Record<string, StoryValue> | null => { const out = Object.entries(isObject(v) ? v : {}).filter((e): e is [string, StoryValue] => isValue(e[1])); return out.length === 0 ? null : Object.fromEntries(out); };
const sums = (v: unknown): Record<string, number> | null => { const out = Object.entries(isObject(v) ? v : {}).filter((e): e is [string, number] => finite(e[1])); return out.length === 0 ? null : Object.fromEntries(out); };
const between = (r: Raw): { atLeast?: number; atMost?: number } => ({ ...(finite(r.atLeast) ? { atLeast: r.atLeast } : {}), ...(finite(r.atMost) ? { atMost: r.atMost } : {}) });

/** A condition that cannot be read never holds: then the way goes on by "no", and an option is not offered. */
const NEVER: StoryWhen = { any: [] };
function when(raw: unknown): StoryWhen {
  if (!isObject(raw)) return NEVER;
  const list = (v: unknown): StoryWhen[] => (Array.isArray(v) ? v.map(when) : []);
  if (text(raw.value) !== '') return { value: text(raw.value), ...(isValue(raw.is) ? { is: raw.is } : {}), ...between(raw) };
  if (text(raw.step) !== '' && text(raw.is) !== '') return { step: text(raw.step), is: text(raw.is) };
  if (text(raw.visited) !== '') return { visited: text(raw.visited), ...(raw.is === false ? { is: false } : {}) };
  if (text(raw.group) !== '') return { group: text(raw.group), ...between(raw) };
  if (text(raw.tower) !== '') return { tower: text(raw.tower), ...(raw.won === false ? { won: false } : {}) };
  return Array.isArray(raw.any) ? { any: list(raw.any) } : Array.isArray(raw.not) ? { not: list(raw.not) } : NEVER;
}
const whens = (v: unknown): { when?: StoryWhen[] } => (Array.isArray(v) && v.length > 0 ? { when: v.map(when) } : {});
const to = (raw: Raw, key: 'next' | 'yes' | 'no' | 'right' | 'wrong' | 'partial'): Partial<Record<typeof key, string | null>> => (raw[key] === null ? { [key]: null } : text(raw[key]) === '' ? {} : { [key]: text(raw[key]) });
const effect = (raw: Raw): Pick<StoryOption, 'set' | 'add'> => { const set = values(raw.set), add = sums(raw.add); return { ...(set === null ? {} : { set }), ...(add === null ? {} : { add }) }; };
const option = (raw: Raw): StoryOption | null => (text(raw.name) === '' ? null : { name: text(raw.name), text: words(raw.text), to: text(raw.to) === '' ? null : text(raw.to), ...whens(raw.when), ...effect(raw) });

function step(raw: Raw, miss: Miss): StoryStep | null {
  if (text(raw.name) === '') return null;
  const said = (key: 'title' | 'text' | 'speaker' | 'alt' | 'rest') => (raw[key] == null ? {} : { [key]: words(raw[key]) });
  const named = (key: 'image' | 'audio' | 'video' | 'question') => (text(raw[key]) === '' ? {} : { [key]: text(raw[key]) });
  const pair = (v: unknown): [number, number] | null => (Array.isArray(v) && finite(v[0]) && finite(v[1]) ? [v[0], v[1]] : null);
  const piece = pair(raw.piece), sync = items(raw.sync, 'sync', miss, (s) => { const t = pair(s.t); return t === null || text(s.text) === '' ? null : { t, text: text(s.text) }; });
  const options = items(raw.options, 'options', miss, option);
  return {
    name: text(raw.name), type: (STEP_TYPES as readonly unknown[]).includes(raw.type) ? raw.type as StepType : 'show', ...said('title'), ...said('text'), ...said('speaker'), ...(raw.drawing == null ? {} : { drawing: raw.drawing }),
    ...named('image'), ...said('alt'), ...named('audio'), ...named('video'), ...(raw.music === null ? { music: null } : text(raw.music) === '' ? {} : { music: text(raw.music) }), ...(piece === null ? {} : { piece }), ...(sync.length === 0 ? {} : { sync }), ...said('rest'),
    ...named('question'), ...(raw.predict === true ? { predict: true } : {}), ...(options.length === 0 ? {} : { options }), ...(raw.once === true ? { once: true } : {}), ...whens(raw.when), ...effect(raw),
    ...to(raw, 'next'), ...to(raw, 'yes'), ...to(raw, 'no'), ...to(raw, 'right'), ...to(raw, 'wrong'), ...to(raw, 'partial')
  };
}

export function readStoryFile(d: unknown, miss: Miss): StoryFile | null {
  if (!isObject(d) || text(d.start) === '') return null;
  const steps = items(d.steps, 'steps', miss, step);
  return steps.length === 0 ? null : { v: 1, start: text(d.start), ...(finite(d.pause) ? { pause: d.pause } : {}), steps };
}
