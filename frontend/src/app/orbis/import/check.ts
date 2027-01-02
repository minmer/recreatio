/**
 * ORBIS IMPORT — CHECKING A DOCUMENT WITHOUT THE WORLD IT IS FOR (`importCheck/registry.ts`, the MCP tool `check_import`): everything that can be
 * known from the document alone, and the names of what could not be looked up. The same `plan` as beside the import.
 */

import type { RawCheck } from '../../importCheck/check';
import { t } from '../../core/i18n';
import { isObject } from '../../core/jsonKit';
import { changeLine } from './changes';
import { findingLine, infoLine } from './findings';
import { FORMAT_OF, NAME, type DocKind } from './formats';
import { mimeAt } from './media';
import { plan } from './plan';
import { recogniseAll } from './recognise';
import { emptyState } from './state';

/**
 * What is known of the world a document belongs to, when the caller reads it (the connector, `AiMcp.OrbisRead.cs`). `stored`: the document is
 * that world itself and not something to be brought in.
 */
export interface Around {
  readonly stored?: boolean;
  readonly handle?: string | null;
  readonly language?: string | null;
  readonly towers?: readonly { readonly name: string; readonly needs?: readonly string[] }[];
  readonly regions?: readonly string[];
}

/** The ZIP the documents came in: the paths of its files, and the texts of those with times (`.vtt`). The sounds themselves are not read. */
export interface Packed { readonly packageFiles?: readonly string[]; readonly packageTexts?: ReadonlyMap<string, string> }
const named = ({ packageFiles, packageTexts }: Packed): ReadonlyMap<string, Blob> | undefined => packageFiles === undefined ? undefined
  : new Map(packageFiles.map((path) => { const text = packageTexts?.get(path) ?? ''; return [path, { size: text.length, type: mimeAt(path), text: () => Promise.resolve(text) } as Blob]; }));

/** `kind`: what the caller said it is; a list may hold documents of all kinds. */
export async function checkOrbis(doc: unknown, kind: DocKind, around: Around = {}, zip: Packed = {}): Promise<RawCheck> {
  const docs = recogniseAll(doc);
  const head = docs.map((d) => d.value).filter(isObject);
  const handle = head.map((d) => d.collection).find((c): c is string => typeof c === 'string' && NAME.test(c));
  const world = head.map((d) => d.world).find(isObject);
  const media = named(zip);
  const made = await plan([doc], emptyState(handle ?? around.handle ?? 'world', typeof world?.language === 'string' ? world.language : around.language ?? 'en'), { alone: true, ...(media === undefined ? {} : { media }) });
  const count = made.documents.length;
  const other = count === 1 && made.documents[0] != null && made.documents[0] !== kind ? [t('orbisImport.note.otherKind', { said: FORMAT_OF[kind], format: FORMAT_OF[made.documents[0]] })] : [];
  /* The name of a tower or region that stands in the known world has been seen after all; its groups are not known here. */
  const there = new Set([...(around.towers ?? []).map((x) => x.name), ...around.regions ?? []]);
  const unseen = made.unseen.filter((name) => !there.has(name));
  /* A stored picture is not in the document, and it is not missing. */
  const warnings = around.stored === true ? made.warnings.filter((w) => w.code !== 'pictureMissing' && w.code !== 'mediaWaits') : made.warnings;
  const states = head.map((d) => d.state).filter((s): s is number => typeof s === 'number');
  const line = (c: Parameters<typeof changeLine>[0]): string => changeLine(c);
  return {
    changes: made.changes.filter((c) => c.act !== 'deleted').map(line), removals: made.changes.filter((c) => c.act === 'deleted').map(line),
    errors: made.errors.map((e) => findingLine(e, count)), warnings: [...other, ...warnings.map((w) => findingLine(w, count))],
    note: [
      t('orbisImport.note.alone'), ...(unseen.length === 0 ? [] : [t('orbisImport.note.unseen', { list: unseen.slice(0, 40).join(', ') + (unseen.length > 40 ? ' …' : '') })]),
      ...made.infos.map((i) => infoLine(i)), ...(states.length === 0 ? [] : [t('orbisImport.note.newer', { state: Math.min(...states) })])
    ].join(' ')
  };
}
