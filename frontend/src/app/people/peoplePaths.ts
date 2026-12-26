/** The addresses of „Osoby": a group with its people, one person of it, and one person alone — each a whole page. */

import { viewPath } from '../routes';
import { groupFilterText, type GroupFilter } from './peopleGroups';
import { refKey, type PersonRef } from './refs';

export const GROUP = 'group';
export const PERSON = 'person';

export const groupPath = (key: string, filter?: GroupFilter): string =>
  `${viewPath('people', GROUP, key)}${filter === undefined ? '' : groupFilterText(filter)}`;
export const groupPersonPath = (key: string, person: string, filter: GroupFilter): string =>
  `${viewPath('people', GROUP, key, person)}${groupFilterText(filter)}`;
export const personPagePath = (refs: readonly PersonRef[]): string => viewPath('people', PERSON, refs.map(refKey).join(','));
