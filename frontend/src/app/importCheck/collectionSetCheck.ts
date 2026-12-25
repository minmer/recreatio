/**
 * 2026-12-25 (order „Circles", package 5) — THE CHECK OF A WHOLE SET (`recreatio/collection-set`): the file itself (circles,
 * parts, order), the names between parts (a wider circle never uses a name made only in a narrower one), and every part with
 * its own check, per circle. A name a part takes from a wider circle of the same file is not „missing" there.
 */

import { t } from '../core/i18n';
import { inwardLine, inwardNames, namesWithin, PART_FORMAT, readSet, type SetPartDoc } from '../library/collectionSet';
import type { RawCheck } from './check';

type PartCheck = (format: string, doc: unknown) => Promise<RawCheck>;

/** `checkPart`: the registry's check of one format (passed in, so this file does not import the registry). */
export async function checkCollectionSet(doc: unknown, checkPart: PartCheck, packageText?: (path: string) => string | undefined): Promise<RawCheck> {
  const read = readSet(doc);
  if ('errors' in read) return { errors: [...read.errors] };
  const { set } = read;
  const errors: string[] = [];
  const warnings: string[] = [];
  const changes: string[] = [];
  const removals: string[] = [];
  const docOf = (p: SetPartDoc): unknown => {
    if (typeof p.document !== 'string') return p.document;
    const text = packageText?.(p.document);
    if (text === undefined) return undefined;
    try { return JSON.parse(text); } catch { return undefined; }
  };
  for (const x of inwardNames(set, docOf)) errors.push(inwardLine(x));
  const circleName = (id: string) => set.circles.find((c) => c.id === id)?.name ?? id;
  for (const p of set.parts) {
    const head = `${circleName(p.circle)} · ${p.part}`;
    const document = docOf(p);
    if (document === undefined) {
      if (typeof p.document === 'string') warnings.push(t('collectionSet.check.zipPart', { head, path: p.document }));
      continue;
    }
    const within = namesWithin(set, p, docOf);
    const known = (line: string) => [...line.matchAll(/@([^\s"'„”,;:)]+)/g)].some((m) => within.has(m[1]!.toLowerCase()));
    const raw = await checkPart(PART_FORMAT[p.part], document);
    for (const e of raw.errors ?? []) if (!known(e)) errors.push(`${head}: ${e}`);
    for (const w of raw.warnings ?? []) if (!known(w)) warnings.push(`${head}: ${w}`);
    for (const c of raw.changes ?? []) changes.push(`${head}: ${c}`);
    for (const r of raw.removals ?? []) removals.push(`${head}: ${r}`);
  }
  return {
    errors, warnings, changes, removals,
    note: t('collectionSet.check.note', { circles: set.circles.map((c) => c.name).join(' ← '), parts: set.parts.length })
  };
}
