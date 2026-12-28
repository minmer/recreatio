/**
 * 2026-12-25 (order „Circles", package 5) — THE CHECK OF A WHOLE SET (`recreatio/collection-set`): the file itself (circles,
 * parts, order), the names between parts (a wider circle never uses a name made only in a narrower one), and every part with
 * its own check, per circle. A name a part takes from a wider circle of the same file is not „missing" there.
 *
 * 2026-12-26 — with the paths of a package (`packageFiles`) also the files, as the app gives them out (`collectionSetFiles.ts`): per part how
 * many it names and which are missing; a file nobody names is never uploaded, and never offered to another circle.
 */

import { t } from '../core/i18n';
import { inwardLine, inwardNames, namesWithin, PART_FORMAT, readSet, type SetPartDoc } from '../library/collectionSet';
import { allotFiles, namedPaths } from '../library/collectionSetFiles';
import type { RawCheck } from './check';

type PartCheck = (format: string, doc: unknown, circle: string) => Promise<RawCheck>;

/** `checkPart`: the registry's check of one format (passed in, so this file does not import the registry). */
export async function checkCollectionSet(doc: unknown, checkPart: PartCheck, packageText?: (path: string) => string | undefined, packageFiles?: readonly string[]): Promise<RawCheck> {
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
    const raw = await checkPart(PART_FORMAT[p.part], document, p.circle);
    /* 2026-12-27 — what a passage says about a board of the same set was really looked up (it names its guide): it is never a name „made elsewhere". */
    for (const e of raw.errors ?? []) if ((p.part === 'scriptorium' && e.includes('guide-sermon')) || !known(e)) errors.push(`${head}: ${e}`);
    for (const w of raw.warnings ?? []) if (!known(w)) warnings.push(`${head}: ${w}`);
    for (const c of raw.changes ?? []) changes.push(`${head}: ${c}`);
    for (const r of raw.removals ?? []) removals.push(`${head}: ${r}`);
  }
  const docPaths = new Set(['collection-set.json', ...set.parts.flatMap((p) => (typeof p.document === 'string' ? [p.document.toLowerCase()] : []))]);
  const files = (packageFiles ?? []).map((path) => ({ path: path.replace(/\\/g, '/').replace(/^\.?\//, ''), size: 0 })).filter((f) => !docPaths.has(f.path.toLowerCase()) && !f.path.endsWith('/'));
  const allotted = allotFiles(set.parts.map((p) => ({ index: p.index, doc: docOf(p) })), files);
  for (const p of set.parts) {
    const named = namedPaths(docOf(p));
    if (named.length === 0) continue;
    const head = `${circleName(p.circle)} · ${p.part}`;
    changes.push(`${head}: ${t('collectionSet.check.files', { count: named.length })}`);
    if (packageFiles === undefined) continue;
    const here = new Set((allotted.of.get(p.index) ?? []).map((f) => f.path.toLowerCase()));
    const missing = named.filter((n) => !here.has(n.toLowerCase()));
    if (missing.length > 0) warnings.push(`${head}: ${t('collectionSet.check.filesMissing', { count: missing.length, list: missing.slice(0, 20).join(', ') + (missing.length > 20 ? ' …' : '') })}`);
  }
  if (allotted.nobody.length > 0) warnings.push(t('collectionSet.check.nobody', { count: allotted.nobody.length, list: allotted.nobody.slice(0, 20).join(', ') + (allotted.nobody.length > 20 ? ' …' : '') }));
  return {
    errors, warnings, changes, removals,
    note: t('collectionSet.check.note', { circles: set.circles.map((c) => c.name).join(' ← '), parts: set.parts.length })
  };
}
