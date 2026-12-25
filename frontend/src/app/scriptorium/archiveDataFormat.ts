/**
 * 2026-12-25 (package 3/4) — THE DATA OF THE ARCHIVE IN THE IMPORT FORMAT: finished or being built, an index with its entrance,
 * open points, a draft of a new version, the music of a text, a parish that is an area — the chapter after the archive guide in
 * `get_import_format scriptorium`, and a shorter one in `library` (score versions, a work being made). Words in
 * `locales/<lang>/sermonFormat.json` (`data*`); the example is made up.
 */

import { t } from '../core/i18n';
import { LIBRARY_FORMAT, SCRIPTORIUM_FORMAT } from '../library/libraryJson';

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

export const libraryDataExample = () => ({
  format: LIBRARY_FORMAT, version: 1,
  entries: [
    { kind: 'work', key: 'nr-7', data: { workType: 'piece', title: x('song') } },
    { kind: 'work', key: 'nr-7-nuty', data: { workType: 'score', title: x('score'), piece: '@nr-7', files: [
      { id: 'v1', label: 'MusicXML', version: '2026-12-01', current: 'no', file: { file: '11111111-1111-4111-8111-111111111111', type: 'file', name: 'nr7.mxl' } },
      { id: 'v2', label: 'MusicXML', version: '2026-12-20', current: 'yes', file: { file: '22222222-2222-4222-8222-222222222222', type: 'file', name: 'nr7.musicxml' } }
    ] } },
    { kind: 'work', key: 'nr-8', data: { workType: 'piece', title: x('newSong'), status: 'draft' } }
  ]
});

export const archiveDataGuide = (): string => t('sermonFormat.dataGuide', { example: JSON.stringify(archiveDataExample(), null, 2) });
export const libraryDataGuide = (): string => t('sermonFormat.dataGuideLibrary', { example: JSON.stringify(libraryDataExample(), null, 2) });
