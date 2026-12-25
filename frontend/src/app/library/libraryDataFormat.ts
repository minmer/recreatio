/**
 * 2026-12-25 (package 3/4) — music being made and versions of a score in the import format of the Library (`get_import_format
 * library`). Words in `locales/<lang>/sermonFormat.json` (`dataGuideLibrary`, `dataExample`); the example is made up.
 */

import { t } from '../core/i18n';

const x = (key: string): string => t(`sermonFormat.dataExample.${key}`);

export const libraryDataExample = () => ({
  format: 'recreatio/library', version: 1,
  entries: [
    { kind: 'work', key: 'nr-7', data: { workType: 'piece', title: x('song') } },
    { kind: 'work', key: 'nr-7-nuty', data: { workType: 'score', title: x('score'), piece: '@nr-7', files: [
      { id: 'v1', label: 'MusicXML', version: '2026-12-01', current: 'no', file: { file: '11111111-1111-4111-8111-111111111111', type: 'file', name: 'nr7.mxl' } },
      { id: 'v2', label: 'MusicXML', version: '2026-12-20', current: 'yes', file: { file: '22222222-2222-4222-8222-222222222222', type: 'file', name: 'nr7.musicxml' } }
    ] } },
    { kind: 'work', key: 'nr-8', data: { workType: 'piece', title: x('newSong'), status: 'draft' } }
  ]
});

export const libraryDataGuide = (): string => t('sermonFormat.dataGuideLibrary', { example: JSON.stringify(libraryDataExample(), null, 2) });
