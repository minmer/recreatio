/** DAS BEISPIEL DER KAZANIA in der Beschreibung des Formats (2026-12-20): Rekolekcje — das Gemeinsame einmal, ein Tag für zwei Kreise, eines nur für Männer, ein Kazanie mit allem, was nach dem Halten dazukommt. */

import { t } from '../../core/i18n';
import { SCRIPTORIUM_FORMAT } from '../../library/libraryJson';

const x = (key: string): string => t(`sermons.format.example.${key}`);

export const sermonExample = () => ({
  format: SCRIPTORIUM_FORMAT, version: 1,
  entries: [
    { kind: 'project', key: 'retreat', data: {
      projectType: 'retreat', title: x('retreat'), intro: x('intro'), konspekt: x('whole'), readings: 'Ps 139', kinds: ['retreat'], // i18n-ignore
      terms: [{ term: x('term'), kind: 'term', says: x('termSays') }], levels: [{ name: t('sermons.organize.day') }],
      dimensions: [{ key: 'audience', name: t('sermons.fields.audience'), values: [{ key: 'children', name: x('children') }, { key: 'adults', name: x('adults') }] }]
    } },
    { kind: 'node', key: 'retreat/day1', data: { project: '@retreat', order: 1, title: x('day1'), konspekt: x('day1Core'), split: 'audience' } },
    { kind: 'node', key: 'retreat/day1/children', data: { project: '@retreat', parent: '@retreat/day1', order: 1, variant: 'children' } },
    { kind: 'node', key: 'retreat/day1/adults', data: { project: '@retreat', parent: '@retreat/day1', order: 2, variant: 'adults', text: '@day1-adults' } },
    { kind: 'node', key: 'retreat/men', data: { project: '@retreat', order: 9, title: x('men'), tags: ['men'] } },
    { kind: 'text', key: 'day1-adults', data: {
      title: x('title'), readings: 'J 6,24-35', topics: [x('topic')], konspekt: x('konspekt'), // i18n-ignore
      materials: [{ kind: 'link', label: x('material'), url: 'https://example.org/' }]
    } },
    { kind: 'delivery', key: 'day1-adults-said', data: {
      texts: ['@day1-adults'], date: '2026-03-08', transcript: x('transcript'), summary: x('summary'),
      corrections: [{ at: '6:12', quote: x('quote'), was: x('was'), right: x('right'), kind: 'error' }, { at: '9:40', quote: x('contextQuote'), was: x('contextWas'), right: x('contextRight'), kind: 'context' }]
    } }
  ]
});
