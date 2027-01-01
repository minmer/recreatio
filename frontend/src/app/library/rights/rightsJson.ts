/**
 * RIGHTS AS JSON (`recreatio/rights`, version 1) — what is said about the sources of a library, out and in. Coming in it is a proposal like a table: it
 * goes into the list of the page "Rights", somebody looks at it and confirms once. No import ever changes how far a text goes by itself.
 *
 * <code>
 *   { "format": "recreatio/rights", "version": 1,
 *     "rights": [ { "of": "@key | id | title", "author"?, "part"?, "state", "why"?, "licence"?, "from"?, "for"?, "until"?, "uses"? } ] }
 * </code>
 */

import { t } from '../../core/i18n';
import { isObject } from '../../core/jsonKit';
import { isUuid } from '../library';
import { ids, personName, str, type LibEntry, type Lookup } from '../libraryKinds';
import { type Column, type Line, type Table } from './csv';
import { RIGHTS_KIND } from './kind';
import { readRights, STATES, USES, type RightsState, type Use } from './rights';
import type { Choice } from './run';

export const RIGHTS_FORMAT = 'recreatio/rights';
export const RIGHTS_VERSION = 1;

/** One line of the document: which thing (`line`, as in a table), which part of it, and what is said. */
export interface Said { readonly line: Line; readonly part?: string; readonly choice: Choice }
export interface RightsDoc { readonly said: readonly Said[]; readonly warnings: readonly string[] }

const KEYS = ['of', 'title', 'author', 'part', 'state', 'why', 'licence', 'from', 'for', 'until', 'uses'] as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function readRightsDoc(doc: unknown): RightsDoc | { readonly error: string } {
  if (!isObject(doc) || doc.format !== RIGHTS_FORMAT) return { error: t('rights.json.format', { format: RIGHTS_FORMAT }) };
  if (doc.version !== RIGHTS_VERSION) return { error: t('rights.json.version', { version: RIGHTS_VERSION }) };
  if (!Array.isArray(doc.rights)) return { error: t('rights.json.list') };
  const said: Said[] = [], warnings: string[] = [];
  doc.rights.forEach((raw: unknown, i) => {
    const n = i + 1, one = isObject(raw) ? raw : {}, word = (k: string): string => (typeof one[k] === 'string' ? (one[k] as string).trim() : '');
    for (const key of Object.keys(one)) if (!(KEYS as readonly string[]).includes(key)) warnings.push(t('rights.json.unknownKey', { n, key }));
    const of = word('of'), state = word('state');
    if (of === '' && word('title') === '') { warnings.push(t('rights.json.noThing', { n })); return; }
    if (!STATES.includes(state as RightsState)) { warnings.push(t('rights.json.noState', { n, state, list: STATES.join(', ') })); return; }
    if ((state === 'permission' && word('from') === '') || (state === 'licence' && word('licence') === '')) { warnings.push(t(`rights.json.${state === 'licence' ? 'noLicence' : 'noFrom'}`, { n })); return; }
    if (word('until') !== '' && !DAY.test(word('until'))) { warnings.push(t('rights.json.noDay', { n })); return; }
    const uses = Array.isArray(one.uses) ? one.uses.filter((u): u is Use => USES.includes(u as Use)) : undefined;
    if (Array.isArray(one.uses) && uses!.length < one.uses.length) warnings.push(t('rights.json.noUse', { n, list: USES.join(', ') }));
    const at: Partial<Record<Column, string>> = isUuid(of) ? { id: of } : of.startsWith('@') ? { key: of } : { title: of === '' ? word('title') : of };
    const text = (k: 'licence' | 'from' | 'for' | 'until'): Partial<Choice> => (word(k) === '' ? {} : { [k]: word(k) });
    said.push({
      line: { row: n, cells: { ...at, ...(word('author') === '' ? {} : { author: word('author') }) } }, ...(word('part') === '' ? {} : { part: word('part') }),
      choice: { state: state as RightsState, why: word('why') || 'table', by: 'table', ...text('licence'), ...text('from'), ...text('for'), ...text('until'), ...(uses === undefined ? {} : { uses }) }
    });
  });
  return { said, warnings };
}
/** The lines as a table, for the same meeting of lines and sources. */
export const tableOf = (doc: RightsDoc): Table => ({ lines: doc.said.map((s) => s.line), found: ['id', 'key', 'title', 'author'], unknown: [] });

/** What is said in these entries. Receipts of a run stay at home. */
export function exportRights(entries: readonly LibEntry[], look: Lookup): Record<string, unknown> {
  return {
    format: RIGHTS_FORMAT, version: RIGHTS_VERSION,
    rights: entries.filter((e) => e.kind === RIGHTS_KIND && readRights(e.data) !== null).map((e) => {
      const of = look.get(str(e.data, 'of')), title = of === undefined ? '' : str(of.data, 'title'), author = of === undefined ? '' : ids(of.data, 'authors').flatMap((id) => { const p = look.get(id); return p === undefined ? [] : [personName(p.data)]; }).join(', ');
      const text = (k: string, v = str(e.data, k)): Record<string, string> => (v === '' ? {} : { [k]: v });
      return { of: str(e.data, 'of'), ...text('title', title), ...text('author', author), ...text('part', str(e.data, 'item')), state: str(e.data, 'state'), ...text('why'), ...text('licence'), ...text('from'), ...text('for'), ...text('until'), ...(Array.isArray(e.data.uses) ? { uses: e.data.uses } : {}) };
    })
  };
}

/** Invented. */
export const RIGHTS_SAMPLE = { // i18n-ignore
  format: RIGHTS_FORMAT, version: RIGHTS_VERSION,
  rights: [
    { of: '@opowiesci1899', state: 'free', why: 'The author died in 1899.' },
    { of: 'Das erfundene Buch', author: 'Erna Beispiel', state: 'permission', from: 'Wydawnictwo Zmyślone', for: 'one class', until: '2027-06-30', uses: ['read', 'class'] }, // i18n-ignore
    { of: '@notatki2001', state: 'protected', why: 'The author is alive.' }
  ]
};

/** The description beside the import, also for an AI that writes such a document. */
export const rightsDescription = (): string => [
  t('rights.json.says'), '', JSON.stringify(RIGHTS_SAMPLE, null, 2), '',
  ...KEYS.map((k) => `- ${k}: ${t(`rights.json.keys.${k}`)}`), '',
  ...STATES.map((s) => `- state "${s}": ${t(`rights.states.${s}.says`)}`), '', ...USES.map((u) => `- uses "${u}": ${t(`rights.uses.${u}`)}`)
].join('\n');
