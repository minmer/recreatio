/**
 * FORMS — WHICH PROJECT IS AN ARRANGEMENT, and how one begins: the light part, for lists, menus and links (`arrangement.ts` reads one).
 *
 *   project  projectType "form", `formOrder` "fixed" | "date"
 *   node     a place: `from` which exact words stand here (a `Carrier`, versions/types.ts), `division`; or `block` + `line`; `title`, `number`, `order`, `day`
 *
 *   #/workspace/scriptorium/<library>/<arrangement>[/dzien/<date>|/poz/<place>|/uloz|/ekran[/<date>]]
 *   #/workspace/scriptorium/<library>/<songbook>/uklad[/…]          a songbook read as an arrangement; nothing about it is changed
 */
import { newId } from '../../core/ids';
import { viewPath } from '../../routes';
import { str, type EntryData, type LibEntry } from '../libraryKinds';
import type { SaveInput } from '../libraryStore';
import type { Carrier } from '../versions/types';

export const FORM = 'form', AS_FORM = 'uklad', DAY = 'dzien', PLACE = 'poz', ARRANGE = 'uloz', SCREEN = 'ekran', ALL_FIELDS = 'dane';
export const isForm = (e: LibEntry | undefined): boolean => e !== undefined && e.kind === 'project' && str(e.data, 'projectType') === FORM;
export const isByDate = (e: LibEntry): boolean => str(e.data, 'formOrder') === 'date';
export const formPath = (libraryId: string, project: string, ...rest: readonly string[]): string => viewPath('scriptorium', libraryId, project, ...rest);

export const newForm = (title: string, byDate: boolean): SaveInput & { readonly id: string } =>
  ({ id: newId(), kind: 'project', data: { projectType: FORM, title: title.trim(), status: 'writing', formOrder: byDate ? 'date' : 'fixed' } });
/** One place of an arrangement. */
export const placeInput = (project: string, order: number, data: EntryData): SaveInput & { readonly id: string } => ({ id: newId(), kind: 'node', data: { project, order, ...data } });
export const passageData = (from: Carrier, division?: string): EntryData => ({ block: 'passage', from, ...(division === undefined ? {} : { division }) });
