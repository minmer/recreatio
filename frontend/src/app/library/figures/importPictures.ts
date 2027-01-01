/**
 * A TEXT THAT COMES IN WITH ITS PICTURES: one ZIP holds the document (`recreatio/source-text`) and the files its figures name — `"file": "images/f1.png"`
 * at a figure, or a name in its caption or description. The ZIP goes through the same preview as the document alone and through the same matching as
 * pictures that come later; the text is saved first, then the pictures.
 *
 * `file` is read here and never saved in the text: a figure of a text is what the book says. Without the ZIP the names are remembered beside the text.
 */

import { isObject } from '../../core/jsonKit';
import { readJsonText } from '../../core/jsonText';
import { t } from '../../core/i18n';
import { forgetOnLeaving } from '../../core/leaving';
import { WorkspaceError } from '../../core/session';
import { portionDocs, readManifest, SOURCE_FORMAT, type SourceBlock, type TexCheck } from '../sourceText';
import type { TextChangePlan } from '../textEdit';
import { progressText, sizeWords } from '../uploadRun';
import { findingsOfPart, linesOf } from '../textCheck/findings';
import { namesOfText, withNames, type FigureItem, type FigurePlace } from './figures';
import { matchPictures } from './match';
import { picturesMayStand } from './mayHold';
import { hasPictures, openPack, type OpenPack } from './open';
import { figuresOfText, itemsNow, partsOf, putPictures, PutStopped, rememberNames, type PictureStore } from './put';

/* -- The ZIP ----------------------------------------------------------------------------------- */

/* The package of the document that is on its way: in the memory of this tab only, one at a time. */
let held: { readonly keys: ReadonlySet<string>; readonly pack: OpenPack } | null = null;
const keys = new WeakMap<object, string>();
const keyOf = (doc: unknown): string => {
  if (typeof doc !== 'object' || doc === null) return '';
  let key = keys.get(doc);
  if (key === undefined) { key = JSON.stringify(doc); keys.set(doc, key); }
  return key;
};
export const packFor = (doc: unknown): OpenPack | null => (held !== null && held.keys.has(keyOf(doc)) ? held.pack : null);
forgetOnLeaving(() => { held = null; });

const isText = (v: unknown): boolean => isObject(v) && v.format === SOURCE_FORMAT;

/** The document in a ZIP, as text for the import field; its files wait for it. Several documents of this format become one list. */
export async function openTextPack(file: File): Promise<string> {
  const pack = await openPack([file]);
  const docs: unknown[] = [];
  let broken = '';
  for (const f of pack.files.filter((x) => /\.json$/i.test(x.path)).sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }))) {
    const read = readJsonText(await (await pack.take(f.path)).text());
    if (read === null) continue;
    if (!('value' in read)) { broken = f.path; continue; }
    for (const one of Array.isArray(read.value) ? read.value : [read.value]) if (isText(one)) docs.push(one);
  }
  if (docs.length === 0) throw new WorkspaceError(broken !== '' ? t('sourceFigures.pack.broken', { path: broken }) : t('sourceFigures.pack.noText'));
  const doc: unknown = docs.length === 1 ? docs[0] : docs;
  /* The common import page takes a list apart: each of its documents keeps the package. */
  held = { keys: new Set([doc, ...docs].map((d) => JSON.stringify(d))), pack };
  return JSON.stringify(doc, null, 2);
}

/* -- The names at the figures ------------------------------------------------------------------- */

/** By part (its key) and number of the figure in it. */
export type Named = ReadonlyMap<string, ReadonlyMap<number, string>>;

const fileOf = (b: Record<string, unknown>): string => (typeof b.file === 'string' ? b.file.trim().slice(0, 300) : '');
const bare = (b: Record<string, unknown>): boolean => ['label', 'text', 'alt'].every((k) => typeof b[k] !== 'string' || (b[k] as string).trim() === '');

/** The document as the import takes it: a figure that says nothing but its file would be left out, so its file name becomes its description. */
export function withPictureNames(doc: unknown): { readonly doc: unknown; readonly named: Named } {
  const named = new Map<string, Map<number, string>>();
  let changed = false;
  const blocks = (list: readonly unknown[], see: (file: string) => void): unknown[] => list.map((b) => {
    if (!isObject(b)) return b;
    if (Array.isArray(b.blocks)) return { ...b, blocks: blocks(b.blocks, see) };
    if (b.type !== 'figure') return b;
    const file = fileOf(b);
    if (bare(b) && file === '') return b;
    see(file);
    if (!bare(b)) return b;
    changed = true;
    return { ...b, alt: file };
  });
  const one = (d: unknown): unknown => {
    if (!isObject(d)) return d;
    if (Array.isArray(d.portions)) return { ...d, portions: d.portions.map(one) };
    if (!Array.isArray(d.blocks)) return d;
    const portion = isObject(d.portion) ? d.portion : d;
    const key = typeof portion.key === 'string' ? portion.key.trim() : '';
    const mine = new Map<number, string>();
    let n = 0;
    const next = blocks(d.blocks, (file) => { n += 1; if (file !== '') mine.set(n, file); });
    if (mine.size > 0) named.set(key, mine);
    return { ...d, blocks: next };
  };
  const out = Array.isArray(doc) ? doc.map(one) : one(doc);
  return { doc: changed ? out : doc, named };
}

const naming = (named: Named, keyOfPart: (id: string) => string, places: readonly FigurePlace[]): FigurePlace[] => places.map((p) => {
  const name = named.get(keyOfPart(p.part))?.get(p.n);
  return name === undefined || p.names.includes(name) ? p : { ...p, names: [name, ...p.names] };
});

/* -- In the preview ----------------------------------------------------------------------------- */

const some = (list: readonly string[]): string => list.filter((x) => x !== '').slice(0, 6).join(', ') + (list.length > 6 ? ' …' : '');

/** What the plan of an import says about pictures and pages: lines for the preview, found by the same rules as the page of all texts. */
export function pictureLines(doc: unknown, plan: Pick<TextChangePlan, 'writes' | 'manifest'>, items: readonly FigureItem[], publicArea: boolean, tex?: TexCheck): { readonly lines: string[]; readonly warnings: string[] } {
  const lines: string[] = [], warnings: string[] = [];
  const pack = packFor(doc);
  if (plan.manifest === null || plan.writes.length === 0) {
    /* The same package again, the text unchanged: its pictures still go on where they stopped. */
    if (pack !== null && hasPictures(pack)) lines.push(t('sourceFigures.pack.again'));
    return { lines, warnings };
  }
  const { named } = withPictureNames(doc);
  const parts = plan.writes.map((w) => ({ id: w.id, key: w.key, blocks: w.plan.blocks as readonly SourceBlock[] }));
  const text = figuresOfText(parts, items);
  const keyBy = new Map(parts.map((p) => [p.id, p.key]));
  const places = withNames(naming(named, (id) => keyBy.get(id) ?? '', text.places), text.has);
  const has = (p: FigurePlace) => text.has(p)?.file !== undefined;
  if (pack !== null && places.length + text.inText.length > 0) {
    if (!picturesMayStand(publicArea)) warnings.push(t('libraryData.store.picturesPublic'));
    else {
      const m = matchPictures(places, pack.files.filter((f) => !/\.json$/i.test(f.path)), has, pack.hints, text.inText);
      const paths = new Set([...m.fits.flatMap((x) => [x.path, ...(x.more ?? [])]), ...m.inText.map((x) => x.path)]);
      lines.push(t('sourceFigures.pack.fits', { count: m.fits.length + m.inText.length, size: sizeWords(pack.files.reduce((n, f) => n + (paths.has(f.path) ? f.size : 0), 0)) }));
      const gone = [...m.missing.map((p) => p.label ?? p.names[0] ?? ''), ...m.missingInText.map((x) => x.name)];
      if (gone.length > 0) warnings.push(t('sourceFigures.pack.missing', { count: gone.length, list: some(gone) }));
      if (m.loose.length > 0) warnings.push(t('sourceFigures.pack.loose', { count: m.loose.length, list: some(m.loose.map((f) => f.path)) }));
      if (m.tooBig.length > 0) warnings.push(t('sourceFigures.pack.tooBig', { count: m.tooBig.length, list: some(m.tooBig.map((f) => f.path)) }));
    }
  }
  /* Formulas, dollars and references are already warned about by the import itself, block by block. */
  const after = readManifest(plan.manifest);
  const written = new Set(parts.map((p) => p.id));
  const found = linesOf({ scheme: after.scheme, parts: after.parts.filter((p) => written.has(p.id)) }, new Map(parts.map((p) => [p.id, findingsOfPart(p.id, p.blocks, after.edition.macros ?? {}, tex)])), items);
  const missing = found.filter((x) => x.kind === 'picture');
  if (pack === null && missing.length > 0) warnings.push(t('sourceFigures.pack.none', { count: missing.length, list: some(missing.map((x) => x.what)) }));
  if (found.some((x) => x.kind === 'pages' && x.part === '')) warnings.push(t('textCheck.noPages'));
  return { lines, warnings };
}

/* -- After the text ------------------------------------------------------------------------------- */

/** The text is saved: now its pictures, out of the package or at least their names. What goes wrong here leaves the text as it is and says how to go on. */
export async function picturesAfter(store: PictureStore & { ownTexts(workId: string): readonly { readonly id: string; readonly data: Record<string, unknown> }[] }, workId: string, doc: unknown, publicArea: boolean, stage: (what: string) => void): Promise<{ readonly lines: string[]; readonly warnings: string[] }> {
  const pack = packFor(doc);
  const { named } = withPictureNames(doc);
  const entry = store.ownTexts(workId)[0];
  if (entry === undefined || (pack === null && named.size === 0)) return { lines: [], warnings: [] };
  if (!picturesMayStand(publicArea)) return { lines: [], warnings: pack === null ? [] : [t('libraryData.store.picturesPublic')] };
  const manifest = readManifest(entry.data);
  /* Only the parts of this document: a ZIP with chapter 3 looks for nothing in chapter 1. */
  const keys1 = new Set(portionDocs(doc).flatMap((d) => (isObject(d) ? [isObject(d.portion) ? String(d.portion.key ?? '').trim() : String(d.key ?? '').trim()] : [])));
  const parts = await partsOf(store, { ...manifest, parts: manifest.parts.filter((p) => keys1.has(p.key)) });
  const all = manifest.parts.map((p) => p.id);
  const items = itemsNow(store, entry.id);
  const text = figuresOfText(parts, items.filter((x) => all.includes(x.part)));
  const keyBy = new Map(parts.map((p) => [p.id, p.key]));
  const places = naming(named, (id) => keyBy.get(id) ?? '', text.places);
  if (pack === null) {
    const list = text.places.flatMap((place, i) => { const name = places[i]!.names[0]; return name === undefined || place.names.includes(name) ? [] : [{ place, name }]; });
    const count = await rememberNames(store, entry.id, list, text.has);
    return { lines: count === 0 ? [] : [t('sourceFigures.pack.remembered', { count })], warnings: [] };
  }
  const known = new Set(namesOfText(store.all(), entry.id).map((x) => x.name));
  const m = matchPictures(withNames(places, text.has), pack.files.filter((f) => !/\.json$/i.test(f.path)), (p) => text.has(p)?.file !== undefined, pack.hints, text.inText, known);
  const bytesOf = (path: string): number => pack.files.find((f) => f.path === path)?.size ?? 0;
  try {
    const result = await putPictures({ store, textId: entry.id, take: pack.take, has: text.has, put: [...m.fits.map((x) => ({ place: x.place, path: x.path, bytes: bytesOf(x.path), ...(x.more === undefined ? {} : { more: x.more }) })), ...m.inText.map((x) => ({ inText: x.name, path: x.path, bytes: bytesOf(x.path) }))], say: (n, total, bytes, sum) => stage(progressText(Math.min(n + 1, total), total, bytes, sum)) });
    return { lines: [t('sourceFigures.bring.put', { count: result.put })], warnings: [...(result.unreadable.length === 0 ? [] : [t('sourceFigures.bring.unreadable', { list: some(result.unreadable) })]), ...(m.missing.length === 0 ? [] : [t('sourceFigures.pack.missing', { count: m.missing.length, list: some(m.missing.map((p) => p.label ?? '')) })])] };
  } catch (e) {
    const cause = e instanceof PutStopped ? e.cause : e;
    return { lines: [], warnings: [t('sourceFigures.pack.broke', { count: e instanceof PutStopped ? e.put : 0, reason: cause instanceof WorkspaceError ? cause.message : t('common.failed') })] };
  }
}

