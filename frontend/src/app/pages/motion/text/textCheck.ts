/**
 * 2026-12-21 — IS A TEXT KIT RIGHT (`"kind": "text"`), and does a scene with texts fit its kit? Pure; the texts of the
 * messages are in `locales/<lang>/textLab.json` (`check.*`). `kitCheck.ts` calls `textKitProblems` for every kit of this
 * kind, a `Program` reports `textWorldProblems` like the problems of its expressions.
 */

import { t } from '../../../core/i18n';
import { wordForm, wordsOf } from '../../../library/words';
import { isObject, record } from '../../../core/jsonKit';
import { compile, isExprError, type KitFunction } from '../expr';
import { STRUCTURE_TYPES, TEXT_RULES, TEXT_SHOWS, TEXT_THINGS, type TextWorld } from './textModel';

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** The functions a layer's expression may call (`textRun.ts` gives them their work; here only their names and arity count). */
const TEXT_FUNCTIONS: ReadonlyMap<string, KitFunction> = new Map(([['segments', 0, 2], ['links', 0, 1], ['words', 1, 2], ['stones', 1, 1], ['members', 1, 1], ['groups', 0, 0], ['alike', 1, 1]] as const).map(([name, min, max]) => [name, { min, max, live: true, run: () => 0 }]));

/** The names a readout may read: a structure's own values (and the readouts before it). */
export const STRUCTURE_VALUES = ['levels', 'stones', 'top', 'mirrored', 'wordsCovered', 'wordsInRange', 'pairs'] as const;

/** The dictionary (`"forms": { "bell": ["bells"] }`): lists of single words, each form under one headword. */
export function formsProblems(raw: unknown): string[] {
  if (raw === undefined) return [];
  if (!isObject(raw)) return [t('textLab.check.forms')];
  const out: string[] = [];
  const of = new Map<string, string>();
  for (const [head, forms] of Object.entries(raw)) {
    if (!Array.isArray(forms) || forms.some((f) => typeof f !== 'string')) { out.push(t('textLab.check.formsList', { word: head })); continue; }
    for (const f of [head, ...forms as string[]]) {
      if (wordsOf(f).length !== 1) { out.push(t('textLab.check.formOne', { word: head, form: f })); continue; }
      const k = wordForm(f.trim());
      const had = of.get(k);
      if (had !== undefined && had !== head) out.push(t('textLab.check.formTwice', { form: f, a: had, b: head }));
      else of.set(k, head);
    }
  }
  const most = 20;
  return out.length <= most ? out : [...out.slice(0, most), t('textLab.check.formsMore', { n: out.length - most })];
}

export function textKitProblems(kit: Record<string, unknown>): string[] {
  const out: string[] = [];
  const ids = (key: string): string[] => list(kit[key]).map((x) => str(record(x).id)).filter((id) => id !== '');
  const categories = ids('categories');
  const linkKinds = ids('linkKinds');
  const structures = ids('structures');
  if (categories.length === 0 && linkKinds.length === 0 && structures.length === 0) out.push(t('textLab.check.empty'));
  if (kit.unit !== undefined && kit.unit !== 'word' && kit.unit !== 'verse') out.push(t('textLab.check.unit', { unit: String(kit.unit) }));
  const all = [...categories, ...linkKinds, ...ids('ruleLayers'), ...structures, ...ids('readouts')];
  for (const id of new Set(all.filter((x, i) => all.indexOf(x) !== i))) out.push(t('textLab.check.twice', { id }));
  for (const key of ['categories', 'linkKinds', 'ruleLayers', 'structures', 'readouts']) {
    list(kit[key]).forEach((x, i) => { if (!isObject(x) || str(x.id) === '') out.push(t('textLab.check.noId', { where: `${key}[${i}]` })); });
  }
  if (kit.overlap !== undefined && typeof kit.overlap !== 'boolean') out.push(t('textLab.check.overlap'));
  if (kit.options !== undefined) {
    if (!isObject(kit.options)) out.push(t('textLab.check.options', { things: TEXT_THINGS.join(', ') }));
    else for (const [k, v] of Object.entries(kit.options)) if (!(TEXT_THINGS as readonly string[]).includes(k) || !Array.isArray(v) || v.some((x) => typeof x !== 'string')) out.push(t('textLab.check.optionsOf', { thing: k, things: TEXT_THINGS.join(', ') }));
  }
  for (const x of list(kit.linkKinds).filter(isObject)) if (x.mutual !== undefined && typeof x.mutual !== 'boolean') out.push(t('textLab.check.mutual', { id: str(x.id) }));
  for (const key of ['categories', 'linkKinds']) for (const x of list(kit[key]).filter(isObject)) {
    if (x.options !== undefined && (!Array.isArray(x.options) || x.options.some((o) => typeof o !== 'string'))) out.push(t('textLab.check.optionsList', { id: str(x.id) }));
  }
  for (const x of list(kit.ruleLayers).filter(isObject)) {
    const id = str(x.id);
    if (x.words !== undefined) {
      /* a layer of its own: an expression over a word (`it`) */
      const e = typeof x.words === 'string' ? compile(x.words, { lists: true, known: () => true, functions: TEXT_FUNCTIONS }) : null;
      if (e === null || isExprError(e)) out.push(t('textLab.check.words', { id, error: e === null ? '"words"' : e.error }));
      else for (const name of e.reads) if (name !== 'it' && name !== 'i') out.push(t('textLab.check.wordsReads', { id, name }));
      if (x.show !== undefined && !(TEXT_SHOWS as readonly unknown[]).includes(x.show)) out.push(t('textLab.check.show', { id, show: String(x.show), shows: TEXT_SHOWS.join(', ') }));
      continue;
    }
    if (!(TEXT_RULES as readonly unknown[]).includes(x.rule)) { out.push(t('textLab.check.rule', { id, rule: String(x.rule ?? ''), rules: TEXT_RULES.join(', ') })); continue; }
    if (x.show !== undefined && !(TEXT_SHOWS as readonly unknown[]).includes(x.show)) out.push(t('textLab.check.show', { id, show: String(x.show), shows: TEXT_SHOWS.join(', ') }));
    if (x.by !== undefined && x.by !== 'form' && x.by !== 'word') out.push(t('textLab.check.by', { id, by: String(x.by) }));
    const of = str(x.of);
    if (x.rule !== 'sameForm' && linkKinds.length === 0) out.push(t('textLab.check.needsLinks', { id }));
    else if (of !== '' && !linkKinds.includes(of)) out.push(t('textLab.check.linkKind', { id, kind: of }));
  }
  for (const x of list(kit.structures).filter(isObject)) {
    const id = str(x.id);
    if (x.type !== undefined && !(STRUCTURE_TYPES as readonly unknown[]).includes(x.type)) out.push(t('textLab.check.type', { id, type: String(x.type), types: STRUCTURE_TYPES.join(', ') }));
    const pair = str(x.pairLink);
    if (pair !== '' && !linkKinds.includes(pair)) out.push(t('textLab.check.linkKind', { id, kind: pair }));
  }
  out.push(...formsProblems(kit.forms));
  const readable = new Set<string>(STRUCTURE_VALUES);
  for (const x of list(kit.readouts).filter(isObject)) {
    const id = str(x.id);
    const of = str(x.of);
    if (!structures.includes(of)) out.push(t('textLab.check.structure', { id, structure: of }));
    const e = compile(str(x.value), { lists: true });
    if (isExprError(e)) out.push(t('textLab.check.value', { id, error: e.error }));
    else for (const name of e.reads) if (!readable.has(name)) out.push(t('textLab.check.reads', { id, name, names: [...readable].join(', ') }));
    readable.add(id);
  }
  return [...new Set(out)];
}

/** What a scene's texts do not fit: places not in a text, offered things the kit does not have, a structure over no text. */
export function textWorldProblems(world: TextWorld): string[] {
  const out = world.problems.map((what) => t('textLab.check.world', { what }));
  const kit = world.kit;
  const offered: [string, readonly string[] | null, readonly string[]][] = [
    ['categories', world.offer.categories, kit.categories.map((c) => c.id)],
    ['linkKinds', world.offer.linkKinds, kit.linkKinds.map((c) => c.id)],
    ['layers', world.offer.layers, kit.layers.map((c) => c.id)],
    ['structures', world.offer.structures, kit.structures.map((c) => c.id)]
  ];
  for (const [key, ids, has] of offered) for (const id of ids ?? []) if (!has.includes(id)) out.push(t('textLab.check.offer', { key, id }));
  for (const b of world.bindings) {
    if (!kit.structures.some((s) => s.id === b.id)) out.push(t('textLab.check.binding', { id: b.id }));
    else if (b.text !== '' && !world.texts.some((x) => x.id === b.text)) out.push(t('textLab.check.bindingText', { id: b.id, text: b.text }));
  }
  for (const s of world.segments) if (s.cat !== null && !kit.categories.some((c) => c.id === s.cat)) out.push(t('textLab.check.category', { id: s.id, cat: s.cat }));
  return [...new Set(out)];
}
