/**
 * THE ONE IMPORT PAGE — WHICH IMPORT IS A DOCUMENT FOR? Read from the document itself. The answer is the id of its check in
 * `importCheck/registry.ts` (as `list_import_formats` names it). Light on purpose: `ui/JsonPanel.tsx` asks it too, so no planner is
 * loaded here; `scripts/app-import-one-check.mjs` compares this table with the registry and with the formats of the planners.
 */

import { isObject } from '../core/jsonKit';
import { readJsonText } from '../core/jsonText';

/** A check of the registry, or the one format that has an import but no check. */
export type ImportId = string;

/** `format` of a document → the check it belongs to, where the word alone says it. */
export const BY_FORMAT: Readonly<Record<string, ImportId>> = {
  'recreatio.cogita.course': 'knowledge-base', 'recreatio.cogita.schema': 'knowledge-base', 'recreatio.cogita.entities': 'knowledge-base', 'recreatio.cogita.flow': 'knowledge-base',
  'recreatio/learn-progress': 'learn-progress', 'recreatio/page': 'page', 'recreatio/part': 'page', 'recreatio/module': 'page', 'recreatio/area': 'area',
  'recreatio/community': 'community', 'recreatio/addresses': 'addresses', 'recreatio/library': 'library', 'recreatio/source-text': 'source-text', 'recreatio/quotes': 'quotes', 'recreatio/rights': 'rights',
  'recreatio/liturgy': 'liturgy', 'recreatio.liturgy': 'liturgy', 'recreatio/scriptorium': 'scriptorium', 'recreatio/work-template': 'work-template',
  'recreatio/calendar': 'calendar', 'recreatio/scheme': 'calendar-scheme', 'recreatio/plan': 'calendar-plan', 'recreatio/tasks': 'tasks', 'recreatio/masses': 'masses',
  'recreatio/bookings': 'bookings', 'recreatio/registry': 'registry', 'recreatio/entries': 'form-entries', 'recreatio/contacts': 'contacts', 'recreatio/roles': 'roles',
  'recreatio/chat': 'chat', 'recreatio/lamps': 'lamps', 'recreatio/persons': 'persons', 'recreatio/workspace-view': 'workspace-view', 'recreatio/collection-set': 'collection-set',
  'recreatio/orbis-world': 'orbis-world', 'recreatio/orbis-region': 'orbis-region', 'recreatio/orbis-tower': 'orbis-tower', 'recreatio/orbis-filter': 'orbis-filter', 'recreatio/orbis-story': 'orbis-story',
  /* No check in the registry: a recording session of the Cantorium. */
  'recreatio.cantorium.session': 'cantorium'
};

export interface Detected {
  readonly id: ImportId | null;
  /** The word the document names itself with; empty: none. */
  readonly format: string;
}

const HEAD = new Set(['format', 'version', 'part', 'collection', 'state', 'title', 'name', 'library']);

export function detect(value: unknown): Detected {
  if (!isObject(value)) return { id: null, format: '' };
  const format = typeof value.format === 'string' ? value.format.trim().toLowerCase() : '';
  if (format === '') {
    /* A kit of scenes sent alone, or a course without its head. */
    return { id: Array.isArray(value.kits) ? 'knowledge-base' : null, format };
  }
  const id = Object.prototype.hasOwnProperty.call(BY_FORMAT, format) ? BY_FORMAT[format]! : null;
  if (format === 'recreatio/source-text' && isObject(value.work)) return { id: 'work-with-text', format };
  if (format === 'recreatio/module' && value.kind === 'form') return { id: 'form', format };
  if (format === 'recreatio.cogita.schema' && Array.isArray(value.addForms) && Object.keys(value).every((k) => HEAD.has(k) || k === 'addForms')) return { id: 'knowledge-forms', format };
  return { id, format };
}

export type ReadText =
  | { readonly value: unknown; readonly repaired: number }
  /** `empty`: nothing there; `notJson`: with what the reader said. */
  | { readonly fault: 'empty' | 'notJson'; readonly detail: string };

export function readText(text: string): ReadText {
  const read = readJsonText(text.replace(/^\uFEFF/, ''));
  if (read === null) return { fault: 'empty', detail: '' };
  return 'error' in read ? { fault: 'notJson', detail: read.error } : { value: read.value, repaired: read.repaired };
}

/** One text as its documents: a list at the top counts as several. */
export function splitDocuments(text: string): string[] {
  const read = readText(text);
  if ('fault' in read || !Array.isArray(read.value) || read.value.length === 0 || !read.value.every(isObject)) return [text];
  return read.value.map((one) => JSON.stringify(one, null, 2));
}
