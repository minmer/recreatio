/**
 * PEOPLE IN CTRL K (package 6, joint 8) — the rows of „Osoby" (`peopleList.ts`): what this tab has, else what this
 * device kept, else the fresh list if it comes in time. A hit opens the person's window through
 * `#/workspace/people/<entry>`. Only the name and where someone comes from are searched — never the notes.
 */

import { t } from '../core/i18n';
import { viewPath } from '../routes';
import type { SearchEntry } from '../shell/search';
import { registerSearch } from '../shell/searchSources';
import { filterPeople, fromWords, keptPeople, peopleHere, peopleNow, type PeopleRow } from './peopleList';

/** Pure — a row as a hit. */
export const personEntry = (row: PeopleRow): SearchEntry => ({
  id: `person:${row.key}`,
  label: row.name,
  kind: t('shell.search.kind.person'),
  href: viewPath('people', row.key),
  hint: fromWords(row.from)
});

async function rowsNow(): Promise<readonly PeopleRow[]> {
  const here = peopleHere();
  if (here !== null) return here.rows;
  const asked = peopleNow();
  const kept = await keptPeople();
  return kept?.rows ?? (await asked).rows;
}

registerSearch({
  id: 'people',
  order: 10,
  load: async (query) => filterPeople(await rowsNow(), query).slice(0, 12).map(personEntry)
});
