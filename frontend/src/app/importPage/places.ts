/**
 * THE ONE IMPORT PAGE — WHERE DOES EACH IMPORT LIVE? Three ways, one per format:
 *   orbis  the whole import is on this page (`OrbisImport.tsx`)
 *   here   the import field of the part stands on this page (`ImportPage.tsx`, `Here`)
 *   pick   the person says which collection; then straight to its import, with the document filled in
 *   go     the page of the part, where the document is filled in as soon as its import field opens
 */

import { partPath, type View } from '../routes';
import type { ImportId } from './formats';

export type Collection = 'knowledge' | 'books' | 'liturgy' | 'writing';
export interface Place {
  readonly way: 'orbis' | 'here' | 'pick' | 'go';
  /** Under which part it stands. */
  readonly view: View;
  readonly collection?: Collection;
  /** `pick`: the address inside the chosen collection. */
  readonly inside?: (id: string) => string;
}

const go = (view: View): Place => ({ way: 'go', view });
const here = (view: View): Place => ({ way: 'here', view });
const orbis: Place = { way: 'orbis', view: 'orbis' };
const pick = (view: View, collection: Collection, inside: (id: string) => string): Place => ({ way: 'pick', view, collection, inside });

const lexicon = pick('knowledge', 'knowledge', (id) => partPath('knowledge', id, 'json'));
const library = pick('library', 'books', (id) => partPath('library', id, 'json'));
const work = pick('library', 'books', (id) => partPath('library', id));

export const PLACES: Readonly<Record<ImportId, Place>> = {
  'orbis-world': orbis, 'orbis-region': orbis, 'orbis-tower': orbis, 'orbis-filter': orbis, 'orbis-story': orbis,
  persons: here('account'), 'workspace-view': here('account'), area: here('areas'),
  'knowledge-base': lexicon, 'knowledge-forms': lexicon,
  'learn-progress': pick('learn', 'knowledge', (id) => partPath('learn', id, 'postepy')),
  library, 'work-with-text': work, 'source-text': work, quotes: work,
  rights: pick('library', 'books', (id) => partPath('library', id, 'prawa')),
  liturgy: pick('library', 'liturgy', (id) => partPath('library', id, 'import')),
  scriptorium: pick('scriptorium', 'writing', (id) => partPath('scriptorium', id, 'json')),
  'text-plan': pick('scriptorium', 'writing', (id) => partPath('scriptorium', id)),
  'work-template': pick('scriptorium', 'writing', (id) => partPath('scriptorium', id)),
  'collection-set': go('library'), cantorium: go('cantorium'),
  page: go('pages'), form: go('forms'), community: go('wspolnoty'), addresses: go('addresses'),
  calendar: go('calendar'), 'calendar-scheme': go('calendar'), 'calendar-plan': go('calendar'), tasks: go('tasks'), masses: go('masses'),
  bookings: go('bookings'), registry: go('registry'), 'form-entries': go('forms'), contacts: go('contacts'), roles: go('roles'), chat: go('chat'), lamps: go('lamps')
};
