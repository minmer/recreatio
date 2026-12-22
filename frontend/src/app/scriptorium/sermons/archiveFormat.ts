/**
 * THE ARCHIVE IN THE IMPORT FORMAT (2026-12-23) — the chapter of the „scriptorium" format description (`get_import_format
 * scriptorium`, the app's „Import / eksport") that explains what the field list alone does not: every kind of text, origin,
 * fiction, lang, the one picture per series, building blocks and point ids `z5/t3`, the board and notes, strands
 * (`{strand=key}` headings), point markers (`{point=z3}`), the omission block, places of service (`station`) and the package
 * (ZIP: `scriptorium.json` + files, `"package"` on file fields, `.vtt` beside `.mp3`, PDFs → material role original, > 50 MB →
 * a web address). The words are in `locales/<lang>/sermonFormat.json`; the example is made up.
 */

import { t } from '../../core/i18n';
import { SCRIPTORIUM_FORMAT } from '../../library/libraryJson';

const x = (key: string): string => t(`sermonFormat.example.${key}`);

/** A small archive: Roraty with its picture and a booklet with strands, a block, a sermon that takes it, a delivery from the package. */
export const archiveExample = () => ({
  format: SCRIPTORIUM_FORMAT, version: 1,
  entries: [
    { kind: 'station', key: 'mistrzowice', data: { place: x('stationPlace'), parish: x('stationParish'), from: '2018-08', to: '2021-06', role: 'vicar' } },
    { kind: 'project', key: 'roraty-2024', data: {
      projectType: 'roraty', title: x('roraty'), lang: 'pl', levels: [{ name: x('dayLevel') }],
      picture: { package: 'roraty-2024.jpg', alt: x('pictureAlt'), credit: x('pictureCredit'), focus: { x: 0.5, y: 0.35 } }
    } },
    { kind: 'node', key: 'roraty-2024/d5', data: {
      project: '@roraty-2024', order: 5, title: x('day5'), text: '@roraty-2024-d5',
      materials: [{ id: 'm1', kind: 'text', role: 'meditation', label: x('bookletDay'), ref: '@ksiazeczka-2024/d5' }]
    } },
    { kind: 'project', key: 'ksiazeczka-2024', data: {
      projectType: 'book', title: x('booklet'), lang: 'pl',
      strands: [{ key: 'slowa-mszy', name: x('strandWords') }, { key: 'opowiesc', name: x('strandStory'), description: x('strandStorySays') }],
      materials: [{ id: 'pdf', kind: 'file', role: 'original', label: x('original'), package: 'ksiazeczka-2024.pdf' }]
    } },
    { kind: 'node', key: 'ksiazeczka-2024/d5', data: { project: '@ksiazeczka-2024', order: 5, title: x('day5'), text: '@ksiazeczka-2024-d5' } },
    { kind: 'text', key: 'ksiazeczka-2024-d5', data: { title: x('bookletDayTitle'), kinds: ['booklet'], fiction: 'story', fictionNote: x('fictionNote'), body: x('bookletBody') } },
    { kind: 'text', key: 'mango', data: {
      use: 'block', title: x('blockTitle'), topics: [x('blockTopic')],
      plan: [{ id: 't1', text: x('t1'), short: x('t1Short'), depth: 0 }, { id: 't2', text: x('t2'), depth: 0 }, { id: 't3', text: x('t3'), depth: 0 }]
    } },
    { kind: 'text', key: 'roraty-2024-d5', data: {
      title: x('sermonTitle'), date: '2024-12-06', kinds: ['roraty'], lang: 'pl',
      plan: [{ id: 'z1', text: x('z1'), short: x('z1Short'), depth: 0 }, { id: 'z5', include: '@mango', skip: ['t3'], order: ['t2', 't1'], depth: 0 }],
      board: { core: x('core'), groups: [{ id: 'g1', title: x('group'), points: ['z1', 'z5'] }], links: [{ id: 'l1', from: 'z5/t2', to: 'z1', kind: 'returns' }] },
      improve: [{ id: 'i1', kind: 'add', point: 'z5/t1', text: x('note'), sentence: x('sentence'), state: 'open', public: 'no' }],
      body: x('articleBody')
    } },
    { kind: 'delivery', key: 'roraty-2024-d5-said', data: {
      texts: ['@roraty-2024-d5'], date: '2024-12-06', lang: 'pl', recordings: [{ id: 'r1', package: '2024-12-06.mp3' }],
      coverage: [{ point: 'z1', state: 'said', at: '0:00' }, { point: 'z5/t2', state: 'said', at: '2:40' }, { point: 'z5/t1', state: 'short', at: '4:05' }]
    } },
    { kind: 'text', key: 'ze-skarbca-1', data: { title: x('interview'), kinds: ['interview'], fiction: 'character', fictionNote: x('characterNote') } },
    { kind: 'text', key: 'zywot', data: { title: x('quotedTitle'), origin: 'quoted', source: x('quotedSource') } }
  ]
});

/** The chapter, with its example (the words of the app's language). */
export const archiveFormatGuide = (): string => t('sermonFormat.guide', { example: JSON.stringify(archiveExample(), null, 2) });
