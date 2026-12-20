/**
 * 2026-12-21 — IS A TEXT KIT RIGHT (`"kind": "text"`), and does a scene with texts fit its kit? Pure; the texts of the
 * messages are in `locales/<lang>/textLab.json` (`check.*`). `kitCheck.ts` calls `textKitProblems` for every kit of this
 * kind, a `Program` reports `textWorldProblems` like the problems of its expressions.
 */

import { t } from '../../../core/i18n';
import { isObject, record } from '../../../core/jsonKit';
import { compile, isExprError } from '../expr';
import { STRUCTURE_TYPES, TEXT_RULES, TEXT_SHOWS, type TextWorld } from './textModel';

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** The names a readout may read: a structure's own values (and the readouts before it). */
export const STRUCTURE_VALUES = ['levels', 'stones', 'top', 'mirrored', 'wordsCovered', 'wordsInRange', 'pairs'] as const;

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
  for (const x of list(kit.ruleLayers).filter(isObject)) {
    const id = str(x.id);
    if (!(TEXT_RULES as readonly unknown[]).includes(x.rule)) { out.push(t('textLab.check.rule', { id, rule: String(x.rule ?? ''), rules: TEXT_RULES.join(', ') })); continue; }
    if (x.show !== undefined && !(TEXT_SHOWS as readonly unknown[]).includes(x.show)) out.push(t('textLab.check.show', { id, show: String(x.show), shows: TEXT_SHOWS.join(', ') }));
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
