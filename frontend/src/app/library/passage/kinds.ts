/**
 * PASSAGES — THE KIND `passage`: a passage of a book everybody can find in their own copy, without the book lying here. It holds numbers, percentages
 * and a handful of words, never the text (`entry.ts` cuts whatever comes in), and it does not say from which copy it was computed. What a person
 * has written over the computed hints is named in `hand` and stays.
 */
import { t } from '../../core/i18n';
import { str } from '../../core/jsonKit';
import type { EntryData, LibField, LibKind, Lookup } from '../libraryKinds';

const f = (key: string, type: LibField['type'], more: Partial<LibField> = {}): LibField =>
  ({ key, type, label: `passageKinds.fields.${key}.label`, says: `passageKinds.fields.${key}.says`, ...more });
const e = (key: string, type: LibField['type'], more: Partial<LibField> = {}): LibField =>
  ({ key, type, label: `passageKinds.editions.${key}.label`, says: `passageKinds.editions.${key}.says`, ...more });

export const PASSAGE_KIND = 'passage';
export const PASSAGE: LibKind = {
  kind: PASSAGE_KIND, keyed: true,
  label: 'passageKinds.label', plural: 'passageKinds.plural', says: 'passageKinds.says',
  fields: [
    f('work', 'ref', { to: ['work'] }), f('locator', 'line'), f('scene', 'text'),
    f('first', 'line'), f('last', 'line'), f('search', 'line'), f('around', 'tags'),
    f('chapter', 'line'), f('chapterNumber', 'number'), f('volume', 'number'), f('paragraph', 'number'), f('percent', 'number'), f('percentTo', 'number'),
    f('time', 'line'), f('lang', 'line'), f('note', 'markup'),
    f('editions', 'items', { item: [e('name', 'line'), e('first', 'number'), e('last', 'number'), e('page', 'number')] }),
    f('hand', 'tags')
  ],
  title: (data: EntryData, look: Lookup) => {
    const work = look.get(str(data.work)), where = str(data.locator) || (str(data.first) === '' ? '' : `„${str(data.first)}…”`);
    return [str(work?.data.title).trim() || t('passageKinds.label'), where].filter((x) => x !== '').join(', ');
  },
  sort: (entry) => `${str(entry.data.locator)} ${str(entry.data.first)}`.toLowerCase().slice(0, 60),
  example: { key: 'noc-nad-rzeka', data: { work: '@a-book', locator: 'rozdz. 4', scene: 'Dwoje ludzi czeka nocą na prom.', first: 'Noc była cicha i', search: 'cicha i ciepła jak', chapterNumber: 4, paragraph: 12, percent: 41.5 } } // i18n-ignore
};
