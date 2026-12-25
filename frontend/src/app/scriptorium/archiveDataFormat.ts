/**
 * 2026-12-25 (package 3/4) — THE DATA OF THE ARCHIVE IN THE IMPORT FORMAT: finished or being built, an index with its entrance,
 * open points, a draft of a new version, the music of a text, a parish that is an area — the chapter after the archive guide in
 * `get_import_format scriptorium` (the Library's part: `library/libraryDataFormat.ts`). Words in
 * `locales/<lang>/sermonFormat.json` (`data*`); the example is made up.
 */

import { t } from '../core/i18n';
import { SCRIPTORIUM_FORMAT } from '../library/libraryJson';

const x = (key: string): string => t(`sermonFormat.dataExample.${key}`);

export const archiveDataExample = () => ({
  format: SCRIPTORIUM_FORMAT, version: 1,
  entries: [
    { kind: 'station', key: 'parafia-a', data: { place: x('place'), parish: 'area:0aaaaaaa-0000-4000-8000-000000000001', from: '2020-08-25', to: '2023-08-24', role: 'vicar' } },
    { kind: 'project', key: 'siedem-pytan', data: { projectType: 'index', entrance: 'theme', title: x('index'), levels: [{ name: x('question') }] } },
    { kind: 'node', key: 'siedem-pytan/zepsute', data: { project: '@siedem-pytan', order: 2, title: x('nodeTitle'), intro: x('intro'), text: '@przeglad-zepsute', about: ['@@ze-skarbca:@zs/t/grzech'], topics: [x('topic')] } },
    { kind: 'text', key: 'przeglad-zepsute', data: { title: x('overview'), status: 'draft', body: x('overviewBody') } },
    { kind: 'text', key: 'chleb', data: {
      title: x('sermon'), date: '2021-03-07', status: 'final', kinds: ['sunday'],
      materials: [{ id: 'm1', kind: 'source', role: 'music', label: x('song'), ref: '@nr-7' }],
      questions: [{ id: 'q1', text: x('point'), at: '12:40', hold: 'yes' }]
    } },
    { kind: 'text', key: 'chleb-2', data: { revises: '@chleb', title: x('newVersion'), status: 'revision', body: x('newBody') } },
    { kind: 'delivery', id: '0aaaaaaa-0000-4000-8000-000000000002', data: { texts: ['@chleb'], date: '2021-03-07', questions: [{ id: 'd1', text: x('deliveryPoint'), at: '3:00' }] } },
    { kind: 'project', key: 'musical-a', data: { projectType: 'musical', title: x('musical'), levels: [{ name: 'Akt' }, { name: 'Numer' }, { name: 'Część' }] } } // i18n-ignore — level names of the owner's musical, data
  ]
});

export const archiveDataGuide = (): string => t('sermonFormat.dataGuide', { example: JSON.stringify(archiveDataExample(), null, 2) });
