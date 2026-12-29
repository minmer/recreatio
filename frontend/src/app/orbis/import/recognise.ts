/** ORBIS IMPORT — WHICH FORMAT IS THIS? Found in the document itself; a document of another part is told where it belongs. */

import { t } from '../../core/i18n';
import { isObject } from '../../core/jsonKit';
import { readJsonText } from '../../core/jsonText';
import type { ErrorCode, Finding, ImportError } from './findings';
import { FORMAT_OF, kindOf, ORBIS_PART, ORBIS_VERSION, type DocKind } from './formats';

export type Recognised =
  /** `repaired`: how many places had to be mended before it could be read as JSON. */
  | { readonly kind: DocKind; readonly value: Readonly<Record<string, unknown>>; readonly repaired: number }
  | { readonly fault: ImportError; readonly value: unknown };

/** Earlier formats → the place where they are imported (`orbisImport.belongs.<place>`). */
const BELONGS: readonly (readonly [RegExp, string])[] = [
  [/^recreatio\.cogita\.|^recreatio\/(knowledge|learn-progress)/, 'lexicon'],
  [/^recreatio\/(library|source-text|quotes)$|^recreatio[./]liturgy/, 'bibliotheca'],
  [/^recreatio\/(scriptorium|work-template|plan)$/, 'scriptorium'],
  [/^recreatio\.cantorium/, 'cantorium'],
  [/^recreatio[./]/, 'other']
];

/** One document, as text or already read. `document`: its number among several. */
export function recognise(given: unknown, document = 0): Recognised {
  const no = (code: ErrorCode, values: Finding['values'] = {}, value: unknown = given): Recognised => ({ fault: { code, document, path: '', thing: '', values }, value });
  let value = given;
  let repaired = 0;
  if (typeof given === 'string') {
    const read = readJsonText(given.replace(/^\uFEFF/, ''));
    if (read === null) return no('empty');
    if ('error' in read) return no('notJson', { error: read.error });
    ({ value, repaired } = read);
  }
  if (!isObject(value)) return no('notObject', {}, value);
  const format = typeof value.format === 'string' ? value.format.trim() : '';
  const formats = Object.values(FORMAT_OF).join(', ');
  if (format === '') return no('noFormat', { formats }, value);
  const kind = kindOf(format);
  if (kind === null) {
    const place = BELONGS.find(([is]) => is.test(format))?.[1];
    return place === undefined || format.startsWith('recreatio/orbis') ? no('unknownFormat', { format, formats }, value) : no('earlierFormat', { format, place: t(`orbisImport.belongs.${place}`) }, value);
  }
  if (typeof value.version === 'number' && value.version > ORBIS_VERSION) return no('newerVersion', { version: value.version, known: ORBIS_VERSION }, value);
  if (value.part !== undefined && value.part !== ORBIS_PART) return no('otherPart', { part: String(value.part) }, value);
  return { kind, value, repaired };
}

/** Text with one document or a list of them (`[ {…}, {…} ]`): several documents are one import. */
export function recogniseAll(given: unknown): Recognised[] {
  let value = given;
  if (typeof given === 'string') {
    const read = readJsonText(given.replace(/^\uFEFF/, ''));
    if (read === null || 'error' in read || !Array.isArray(read.value)) return [recognise(given)];
    value = read.value;
  }
  return Array.isArray(value) && value.length > 0 ? value.map((one: unknown, i) => recognise(one, i)) : [recognise(value)];
}
