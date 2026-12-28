/**
 * 2026-12-25 (package 4) — WHAT BELONGS WHERE, once in the code (COMMON-GOAL §3 with decisions 7 and 9, and Liturgia, songs,
 * songbooks and prayers). It feeds the import formats (`libraryDescription`, `scriptoriumDescription`, the format
 * `guide-where`), the MCP instructions (through `guide-where`, `AiMcp.Instructions`) and, later, the help page „Gdzie co jest".
 *
 * Ask in this order: does it organise who, when, where? Recreatio. Am I still working on it? Scriptorium. Is it finished, to
 * be used? the shelf. Is it the wording of what is prayed and sung together? Liturgia. Is it knowledge? Cogita.
 */

import { t } from '../core/i18n';

export type Home = 'recreatio' | 'notes' | 'scriptorium' | 'shelf' | 'library' | 'liturgy' | 'cogita';

export interface Belongs {
  /** what it is (i18n key) */
  readonly what: string;
  readonly home: Home;
  /** how it stands there (i18n key) */
  readonly how: string;
}

const row = (key: string, home: Home): Belongs => ({ what: `libraryData.belongs.rows.${key}.what`, home, how: `libraryData.belongs.rows.${key}.how` });

/** The table. The order is the order of the questions above. */
export const BELONGS: readonly Belongs[] = [
  row('contact', 'recreatio'),
  row('officeNotes', 'recreatio'),
  row('myNotes', 'notes'),
  row('nextSermon', 'scriptorium'),
  row('newVersion', 'scriptorium'),
  row('openPoints', 'scriptorium'),
  row('musicalPlan', 'scriptorium'),
  row('finishedText', 'shelf'),
  row('whereToWrite', 'scriptorium'),
  row('forOthers', 'shelf'),
  row('forSome', 'scriptorium'),
  row('songbook', 'shelf'),
  row('sources', 'library'),
  row('music', 'library'),
  row('prayers', 'liturgy'),
  row('versions', 'liturgy'),
  row('songWords', 'liturgy'),
  row('knowledge', 'cogita'),
  row('boards', 'cogita'),
  row('passages', 'scriptorium')
];

export const homeLabel = (home: Home): string => t(`libraryData.belongs.home.${home}`);

/** The table as Markdown, in the language of the moment (the formats are written in Polish). */
export function belongsTable(): string {
  return [
    `### ${t('libraryData.belongs.title')}`,
    '',
    t('libraryData.belongs.ask'),
    '',
    `| ${t('libraryData.belongs.colWhat')} | ${t('libraryData.belongs.colHome')} | ${t('libraryData.belongs.colHow')} |`,
    '|---|---|---|',
    ...BELONGS.map((b) => `| ${t(b.what)} | ${homeLabel(b.home)} | ${t(b.how)} |`)
  ].join('\n');
}
