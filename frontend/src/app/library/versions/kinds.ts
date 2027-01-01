/**
 * VERSIONS — THE TWO KINDS (they lie in a Library, beside works and quotations):
 *   wording    a version: its own words, or where they stand (`from`); its places, its divisions, whose translation it is
 *   textwork   a text as such, in no particular words ("Our Father", "the song about the river"): what its versions are versions of
 *
 * Neither is a tab of the Library and neither stands in the description every import reads; the page of a text carries its own.
 */
import type { EntryData, LibField, LibKind, Lookup } from '../libraryKinds';
import { str } from '../../core/jsonKit';
import { t } from '../../core/i18n';

const YES = [{ value: 'yes', label: 'common.yes' }, { value: 'no', label: 'common.no' }];
const pair: LibField['read'] = (value, warn, where) => {
  const v = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/\s*[-–]\s*/).map(Number) : [value, value];
  if (v.length === 2 && v.every((n) => Number.isInteger(n) && n > 0) && v[0] <= v[1]) return [v[0], v[1]];
  warn(t('versionKinds.warn.words', { where }));
  return null;
};
const list: LibField['read'] = (value) => (Array.isArray(value) ? value : null);

const f = (key: string, type: LibField['type'], path: string, more: Partial<LibField> = {}): LibField =>
  ({ key, type, label: `versionKinds.${path}.label`, says: `versionKinds.${path}.says`, ...more });

/** Which words are meant and where they stand (`types.ts`): in a version, and at a place of an arrangement. */
export const CARRIER: readonly LibField[] = [
  f('in', 'select', 'from.in', { options: ['source', 'liturgy', 'text', 'quote', 'wording'].map((value) => ({ value, label: `versionKinds.carriers.${value}` })) }),
  f('work', 'ref', 'from.work', { to: ['work'] }), f('locator', 'line', 'from.locator'), f('part', 'line', 'from.part'), f('words', 'json', 'from.words', { read: pair }),
  f('entry', 'ref', 'from.entry', { to: ['quote', 'text', 'delivery', 'work', 'lit_text', 'wording'] }),
  f('field', 'select', 'from.field', { options: ['body', 'plan', 'transcript', 'lyrics'].map((value) => ({ value, label: `versionKinds.ownFields.${value}` })) }),
  f('units', 'json', 'from.units', { read: list }), f('from', 'number', 'from.from'), f('to', 'number', 'from.to'), f('rev', 'line', 'from.rev'), f('key', 'line', 'from.key')
];
const PLACE: readonly LibField[] = [
  f('id', 'line', 'place.id'), f('work', 'ref', 'place.work', { to: ['work', 'lit_edition'] }), f('locator', 'line', 'place.locator'),
  f('role', 'select', 'place.role', { options: ['original', 'quoted', 'printed'].map((value) => ({ value, label: `versionKinds.roles.${value}` })) }),
  f('part', 'line', 'from.part'), f('words', 'json', 'from.words', { read: pair }), f('rev', 'line', 'place.rev'), f('asPrinted', 'select', 'place.asPrinted', { options: YES }),
  f('breaks', 'line', 'place.breaks'), f('note', 'text', 'place.note'), f('after', 'line', 'place.after')
];
const DIVISION: readonly LibField[] = [
  f('id', 'line', 'division.id'), f('title', 'line', 'division.title'), f('source', 'line', 'division.source'), f('on', 'line', 'division.on'), f('units', 'json', 'division.units', { read: list })
];

const first = (words: string): string => { const s = words.replace(/\s+/g, ' ').trim(); return s.length > 80 ? `${s.slice(0, 79)}…` : s; };

export const WORDING: LibKind = {
  kind: 'wording', keyed: true,
  label: 'versionKinds.wording.label', plural: 'versionKinds.wording.plural', says: 'versionKinds.wording.says',
  fields: [
    f('title', 'line', 'title'), f('of', 'refs', 'of', { to: ['textwork', 'lit_work'] }), f('lang', 'line', 'lang'), f('text', 'text', 'text'),
    f('from', 'object', 'from', { item: CARRIER }),
    f('translates', 'ref', 'translates', { to: ['wording', 'quote', 'lit_text', 'text'] }), f('translator', 'line', 'translator'),
    f('own', 'select', 'own', { options: YES }), f('ai', 'select', 'ai', { options: YES }), f('readBy', 'line', 'readBy'),
    f('places', 'items', 'places', { item: PLACE }), f('divisions', 'items', 'divisions', { item: DIVISION }), f('note', 'markup', 'note')
  ],
  title: (data: EntryData, look: Lookup) => {
    const named = str(data.title).trim() || first(str(data.text));
    if (named !== '') return named;
    const of = Array.isArray(data.of) ? look.get(String(data.of[0])) : undefined, name = of === undefined ? '' : str(of.data.title);
    return name || str((data.from as EntryData | undefined)?.locator) || t('versionKinds.wording.label');
  },
  sort: (entry) => (str(entry.data.title) || first(str(entry.data.text))).toLowerCase().slice(0, 60),
  example: { key: 'pani-rzeki', data: { title: 'Pieśń o rzece', lang: 'pl', text: 'Rzeko cicha, rzeko jasna,\nnieś nas do domu.' } } // i18n-ignore
};
export const TEXTWORK: LibKind = {
  kind: 'textwork', keyed: true,
  label: 'versionKinds.textwork.label', plural: 'versionKinds.textwork.plural', says: 'versionKinds.textwork.says',
  fields: [f('title', 'line', 'textwork.title'), f('names', 'tags', 'textwork.names'), f('textKind', 'line', 'textwork.textKind'), f('about', 'markup', 'textwork.about')],
  title: (data) => str(data.title).trim() || t('versionKinds.textwork.label'),
  sort: (entry) => str(entry.data.title).toLowerCase().slice(0, 60),
  example: { key: 'piesn-o-rzece', data: { title: 'Pieśń o rzece', names: ['Rzeko cicha'], textKind: 'pieśń' } } // i18n-ignore
};
export const VERSION_KINDS: readonly LibKind[] = [TEXTWORK, WORDING];
export const isVersionKind = (kind: string): boolean => kind === 'wording' || kind === 'textwork';
