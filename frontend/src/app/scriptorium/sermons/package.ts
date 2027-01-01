/**
 * THE SCRIPTORIUM PACKAGE (2026-12-23) — the archive comes in as ONE ZIP: `scriptorium.json` (the ordinary Scriptorium document)
 * and the files it names. Pure where it can be: the plan works on paths and sizes; only `openPackage` reads the ZIP (in the browser)
 * and the panel (`pictures/PackagePanel.tsx`) uploads. The same code runs in `check_import` (`importCheck/parts.ts`) with the paths
 * the service lists.
 *
 * <code>
 *   any file field          a record of a field with a media sub-field says where its file lies in the ZIP:
 *                           "package": "path" (fills `file`), "<sub>Package": "path" (fills `<sub>`, e.g. vttPackage → vtt)
 *                           — recordings, materials, picture (project, node, text, station), the text inside a node
 *   x.vtt beside x.mp3      the recording gets "vttPackage" by itself; its delivery's `transcript`, when it has none, is read from it
 *   a PDF named nowhere     a material of its project: role "original", „Oryginał (PDF)" (folder or name = the project's key; else
 *                           the only project of the document)
 *   again with the files    a record whose stored twin (same id, else same package path) already has the file takes it over:
 *                           nothing is uploaded twice, no material is added twice
 *   a recording named nowhere  said where it fits by the date and time in its name (`deliveryFor`, the one function of
 *                           folder, Zapis and package) — never attached on its own: the document names it
 *   an addition             (2026-12-26) the files of its list items and fillings, the same way: "items": {"materials": [{"package": …}]}
 *   a set of circles        (2026-12-26, `strict`) every file goes only where a document names it by its whole path: nothing is paired,
 *                           guessed or hung at a project on its own (`library/collectionSetFiles.ts` lists what nobody names)
 *   larger than 50 MB       not uploaded; a warning, and a web address in its place when the author gives one
 * </code>
 */

import { t } from '../../core/i18n';
import type { MediaRef } from '../../cogita/schema';
import { zipData, zipEntries, ZipError, type ZipEntry } from '../../cogita/media/zipRead';
import { isKey, kindOf, slug, str, tidyKey, type EntryData, type LibEntry } from '../../library/libraryKinds';
import { cuesField } from './passages/cues';
import { transcriptFrom } from './transcript';
import { fileLimit } from '../../cogita/media/fileLimit';
import { deliveryFor } from './home/folderMatch';

/** The document inside the ZIP. */
export const PACKAGE_DOC = 'scriptorium.json';

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const hasMedia = (x: unknown): boolean => isObj(x) && typeof x.file === 'string' && x.file !== '';

/** A file of the package as the plan sees it: path and size. The bytes stay where they are. */
export interface PackFile { readonly path: string; readonly size: number }

/** Where the stored entries are looked up (a library store, or the check's empty base). */
export interface StoredLook {
  get(id: string): Pick<LibEntry, 'id' | 'kind' | 'data'> | undefined;
  byKey(key: string): Pick<LibEntry, 'id' | 'kind' | 'data'> | undefined;
}

export const cleanPath = (path: string): string => path.replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '').trim();
const baseName = (path: string): string => (cleanPath(path).split('/').pop() ?? '').toLowerCase();
const stem = (path: string): string => cleanPath(path).replace(/\.[^./]+$/, '').toLowerCase();
const ext = (path: string): string => (/\.([^./]+)$/.exec(path)?.[1] ?? '').toLowerCase();

const AUDIO_VIDEO = new Set(['mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wav', 'flac', 'mp4', 'm4v', 'mov', 'webm', 'mkv']);
const VIDEO = new Set(['mp4', 'm4v', 'mov', 'webm', 'mkv']);
const MIME: Readonly<Record<string, string>> = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', avif: 'image/avif',
  pdf: 'application/pdf', vtt: 'text/vtt', srt: 'text/plain', txt: 'text/plain', md: 'text/markdown', json: 'application/json'
};
export const mimeOfPath = (path: string): string => MIME[ext(path)] ?? 'application/octet-stream';

/** The file a path means: exactly, else ignoring case, else by its name alone when only one file has that name. */
export function findPath(paths: readonly string[], wanted: string): string | undefined {
  const w = cleanPath(wanted);
  if (w === '') return undefined;
  const exact = paths.find((p) => cleanPath(p) === w);
  if (exact !== undefined) return exact;
  const lower = w.toLowerCase();
  const loose = paths.find((p) => cleanPath(p).toLowerCase() === lower);
  if (loose !== undefined) return loose;
  const named = paths.filter((p) => baseName(p) === baseName(w));
  return named.length === 1 ? named[0] : undefined;
}

/* -- Where a document names files ---------------------------------------------------------------------------------------- */

/** One place in the document that wants a file. */
export interface FileSlot {
  /** Steps from the document's entry list to the record (`[3, 'data', 'recordings', 0]`). */
  readonly at: readonly (string | number)[];
  readonly entry: number;
  /** The kind whose field it is (`text` for the text written inside a node). */
  readonly kind: string;
  readonly title: string;
  readonly field: string;
  /** The media sub-field it fills (`file`, `vtt`). */
  readonly sub: string;
  /** The key that holds the path (`package`, `vttPackage`). */
  readonly pathKey: string;
  readonly path: string;
  /** The record already has its file (given, or kept from the stored entry). */
  readonly attached: boolean;
}

const pathKeyOf = (sub: string): string => (sub === 'file' ? 'package' : `${sub}Package`);

const entriesOf = (doc: unknown): unknown[] => (Array.isArray(doc) ? doc : isObj(doc) && Array.isArray(doc.entries) ? doc.entries : []);

const titleOf = (raw: Json, data: Json): string =>
  str(data, 'title').trim() || str(data, 'name').trim() || str(data, 'place').trim() || str(data, 'date').trim() || (typeof raw.key === 'string' ? raw.key : '') || str(data, 'of').trim();

/** The records of one entry's data that have media sub-fields with a path key. */
function recordSlots(kind: string, data: Json, at: readonly (string | number)[], entry: number, title: string, out: FileSlot[]): void {
  const def = kindOf(kind);
  if (def === undefined) return;
  for (const field of def.fields) {
    if (field.type !== 'items' && field.type !== 'object') continue;
    const subs = (field.item ?? []).filter((s) => s.type === 'media' && (field.item ?? []).some((x) => x.key === pathKeyOf(s.key)));
    if (subs.length === 0) continue;
    const value = data[field.key];
    const records: [Json, (string | number)[]][] = field.type === 'object'
      ? (isObj(value) ? [[value, [...at, field.key]]] : [])
      : (Array.isArray(value) ? value.flatMap((r, i): [Json, (string | number)[]][] => (isObj(r) ? [[r, [...at, field.key, i]]] : [])) : []);
    for (const [record, where] of records) {
      for (const sub of subs) {
        const pathKey = pathKeyOf(sub.key);
        const path = typeof record[pathKey] === 'string' ? cleanPath(record[pathKey] as string) : '';
        if (path === '') continue;
        out.push({ at: where, entry, kind, title, field: field.key, sub: sub.key, pathKey, path, attached: hasMedia(record[sub.key]) });
      }
    }
  }
}

/** The kind whose list field holds files with a path in the package — for the lists of an addition, which carries no kind of its own. */
const ADDED_KINDS = ['text', 'delivery'] as const;
const holdsPackage = (kind: string, field: string): boolean => (kindOf(kind)?.fields.find((f) => f.key === field)?.item ?? []).some((s) => s.key === 'package');

/** The files an addition names: in its list items (`items.materials[]`, `items.recordings[]`) and in its fillings (`fill.<place>`). */
function additionSlots(data: Json, at: readonly (string | number)[], entry: number, title: string, out: FileSlot[]): void {
  if (isObj(data.items)) {
    for (const [field, list] of Object.entries(data.items)) {
      const kind = ADDED_KINDS.find((k) => holdsPackage(k, field));
      if (kind !== undefined) recordSlots(kind, { [field]: list }, [...at, 'items'], entry, title, out);
    }
  }
  if (isObj(data.fill)) {
    for (const [place, value] of Object.entries(data.fill)) {
      const path = isObj(value) && typeof value.package === 'string' ? cleanPath(value.package) : '';
      if (path !== '') out.push({ at: [...at, 'fill', place], entry, kind: 'text', title, field: 'materials', sub: 'file', pathKey: 'package', path, attached: hasMedia((value as Json).file) });
    }
  }
}

/** Every place of the document that names a file of the package. */
export function fileSlots(doc: unknown): FileSlot[] {
  const out: FileSlot[] = [];
  entriesOf(doc).forEach((raw, i) => {
    if (!isObj(raw) || typeof raw.kind !== 'string' || !isObj(raw.data)) return;
    const title = titleOf(raw, raw.data);
    if (raw.kind === 'addition') { additionSlots(raw.data, [i, 'data'], i, title, out); return; }
    recordSlots(raw.kind, raw.data, [i, 'data'], i, title, out);
    /* A node may bring its text along (`"text": {…}`, scriptoriumJson `liftTexts`). */
    if (raw.kind === 'node' && isObj(raw.data.text)) recordSlots('text', raw.data.text, [i, 'data', 'text'], i, titleOf(raw, raw.data.text as Json) || title, out);
  });
  return out;
}

const recordAt = (list: unknown[], at: readonly (string | number)[]): Json | undefined => {
  let cur: unknown = list;
  for (const step of at) cur = isObj(cur) || Array.isArray(cur) ? (cur as Record<string | number, unknown>)[step] : undefined;
  return isObj(cur) ? cur : undefined;
};

/* -- Preparing a document for its files ------------------------------------------------------------------------------------ */

export interface PackageReport {
  /** Files of the package (without the document). */
  readonly files: readonly PackFile[];
  readonly slots: readonly FileSlot[];
  /** Slots that will be uploaded (file there, not attached, not too big) — one upload each. */
  readonly upload: readonly FileSlot[];
  /** Slots whose file is already stored (kept from the stored entry, or given in the document). */
  readonly kept: readonly FileSlot[];
  /** Paths named but not in the package (and not stored yet). */
  readonly missing: readonly FileSlot[];
  /** Named files over the limit — not uploaded; `address` when the author gave a web address instead. */
  readonly tooBig: readonly (FileSlot & { readonly size: number; readonly address: string; readonly limit: number })[];
  /** Files of the package nobody names. */
  readonly unused: readonly string[];
  /** 2026-12-25 — of those, the recordings whose name says which delivery of the document they belong to. */
  readonly fits?: readonly { readonly path: string; readonly date: string; readonly title: string }[];
  /** `x.vtt` found beside `x.mp3`. */
  readonly paired: readonly { readonly media: string; readonly vtt: string; readonly title: string }[];
  /** Deliveries whose transcript is read from the VTT. */
  readonly transcripts: readonly { readonly vtt: string; readonly title: string }[];
  /** PDFs that became materials of a project. */
  readonly pdfs: readonly { readonly path: string; readonly project: string }[];
  /** PDFs nobody names and no project could take. */
  readonly loosePdfs: readonly string[];
}

export interface PrepareOptions {
  /** The stored entries: a re-import takes over the files they already have. */
  readonly look?: StoredLook;
  /** The text of VTT files (path → text), for the delivery's transcript. */
  readonly texts?: ReadonlyMap<string, string>;
  /** A web address for a file too large to store (path → url). */
  readonly addresses?: ReadonlyMap<string, string>;
  /** 2026-12-23 — ids for the entries without id and key (`packageIds`), so their stored twins are found as well. */
  readonly ids?: (index: number) => string;
  /** 2026-12-26 — only what the document itself names, by its whole path (a set of circles: nothing is guessed between them). */
  readonly strict?: boolean;
}

/** The stored entry an entry of the document changes (by id, else by key) — as the import resolves it. */
function storedOf(raw: Json, look: StoredLook | undefined): Pick<LibEntry, 'id' | 'kind' | 'data'> | undefined {
  if (look === undefined) return undefined;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const key = typeof raw.key === 'string' ? raw.key.trim().replace(/^@/, '') : '';
  const hit = (id === '' ? undefined : look.get(id)) ?? (key === '' ? undefined : look.byKey(key) ?? look.byKey(tidyKey(key)));
  return hit !== undefined && hit.kind === raw.kind ? hit : undefined;
}

/** The stored entry a slot's record lives in: the entry, or (for a text inside a node) the node's linked text. */
function storedEntryOf(list: unknown[], slot: FileSlot, look: StoredLook | undefined): Pick<LibEntry, 'id' | 'kind' | 'data'> | undefined {
  const raw = list[slot.entry];
  if (!isObj(raw)) return undefined;
  if (slot.at[2] === 'text' && raw.kind === 'node') {
    const node = storedOf(raw, look);
    const linked = node === undefined ? undefined : (Array.isArray(node.data.text) ? node.data.text[0] : node.data.text);
    const viaNode = typeof linked === 'string' ? look?.get(linked) : undefined;
    const key = typeof raw.key === 'string' ? `${raw.key.trim().replace(/^@/, '')}-text` : '';
    const hit = viaNode ?? (key === '' ? undefined : look?.byKey(key) ?? look?.byKey(tidyKey(key)));
    return hit?.kind === 'text' ? hit : undefined;
  }
  return storedOf(raw, look);
}

const storedDataOf = (list: unknown[], slot: FileSlot, look: StoredLook | undefined): EntryData | undefined => storedEntryOf(list, slot, look)?.data;

/** Where a slot's records stand inside the entry's data: `['recordings']`, `['items', 'materials']`, `['fill', '<place>']`, `['picture']`. */
const holderPath = (slot: FileSlot): readonly string[] =>
  slot.at.slice(slot.at[2] === 'text' && slot.kind === 'text' ? 3 : 2).filter((x): x is string => typeof x === 'string');
const valueAt = (data: unknown, path: readonly string[]): unknown => path.reduce<unknown>((v, k) => (isObj(v) ? v[k] : undefined), data);
const withValue = (data: Json, path: readonly string[], value: unknown): Json =>
  (path.length === 0 ? data : { ...data, [path[0]!]: path.length === 1 ? value : withValue(isObj(data[path[0]!]) ? data[path[0]!] as Json : {}, path.slice(1), value) });

/** The stored twin of a record: same `id`, else the same path under the same key. */
function storedTwin(stored: EntryData | undefined, slot: FileSlot, record: Json): Json | undefined {
  if (stored === undefined) return undefined;
  const value = valueAt(stored, holderPath(slot));
  const list = Array.isArray(value) ? value.filter(isObj) : isObj(value) ? [value] : [];
  const id = typeof record.id === 'string' && record.id !== '' ? record.id : null;
  return (id === null ? undefined : list.find((r) => r.id === id))
    ?? list.find((r) => typeof r[slot.pathKey] === 'string' && cleanPath(r[slot.pathKey] as string).toLowerCase() === slot.path.toLowerCase());
}

/**
 * The record laid out in the stored record's key order (so a re-import compares equal), with the stored file. What the document
 * does not name stays as stored (the focal point and accent the author set in the app) — except a file the document now names
 * under another path (`skip`).
 */
function takeOver(record: Json, twin: Json, skip: readonly string[]): Json {
  const out: Json = {};
  for (const k of Object.keys(twin)) {
    if (k in record) out[k] = record[k];
    else if (!skip.includes(k)) out[k] = twin[k];
  }
  for (const k of Object.keys(record)) if (!(k in out)) out[k] = record[k];
  return out;
}

const setAt = (list: unknown[], at: readonly (string | number)[], value: Json): void => {
  let holder: unknown = list;
  for (const step of at.slice(0, -1)) holder = (holder as Record<string | number, unknown>)[step];
  (holder as Record<string | number, unknown>)[at[at.length - 1]!] = value;
};

const samePath = (a: unknown, b: unknown): boolean =>
  typeof a === 'string' && typeof b === 'string' && a.trim() !== '' && cleanPath(a).toLowerCase() === cleanPath(b).toLowerCase();

const projectSlug = (raw: Json): string[] => {
  const data = isObj(raw.data) ? raw.data : {};
  return [typeof raw.key === 'string' ? slug(raw.key.replace(/^@/, '')) : '', slug(str(data, 'title') || str(data, 'name'))].filter((s) => s !== '');
};

/**
 * THE DOCUMENT, READY FOR ITS FILES: VTT paired with its recording, PDFs as materials, stored files taken over, addresses for
 * files too large — and the report of what is there, what is missing, what nobody names. Pure; the document is not changed.
 */
export function preparePackage(doc: unknown, files: readonly PackFile[], options: PrepareOptions = {}): { doc: unknown; report: PackageReport } {
  const copy: unknown = options.ids === undefined ? JSON.parse(JSON.stringify(doc ?? null)) : withIds(doc, options.ids);
  const list = entriesOf(copy);
  const paths = files.map((f) => cleanPath(f.path)).filter((p) => p !== '' && p.toLowerCase() !== PACKAGE_DOC);
  const sizeOf = new Map(files.map((f) => [cleanPath(f.path), f.size]));
  const used = new Set<string>();
  const strict = options.strict === true;
  const find = (path: string): string | undefined => (strict ? paths.find((p) => p.toLowerCase() === cleanPath(path).toLowerCase()) : findPath(paths, path));

  /* 1. x.vtt beside x.mp3 — the recording names its timed transcript. */
  const paired: { media: string; vtt: string; title: string }[] = [];
  for (const slot of strict ? [] : fileSlots(copy)) {
    if (slot.sub !== 'file' || !AUDIO_VIDEO.has(ext(slot.path))) continue;
    const record = recordAt(list, slot.at);
    const def = kindOf(slot.kind)?.fields.find((f) => f.key === slot.field);
    if (record === undefined || !(def?.item ?? []).some((s) => s.key === 'vttPackage')) continue;
    if (typeof record.vttPackage === 'string' && record.vttPackage.trim() !== '') continue;
    if (hasMedia(record.vtt)) continue;
    const vtt = paths.find((p) => ext(p) === 'vtt' && stem(p) === stem(slot.path)) ?? paths.find((p) => ext(p) === 'vtt' && baseName(p).replace(/\.vtt$/, '') === baseName(slot.path).replace(/\.[^.]+$/, ''));
    if (vtt === undefined) continue;
    record.vttPackage = vtt;
    paired.push({ media: slot.path, vtt, title: slot.title });
  }

  /* 2. PDFs nobody names: materials of their project, „Oryginał (PDF)". */
  const named = new Set(fileSlots(copy).map((s) => findPath(paths, s.path) ?? s.path));
  const projects = list.map((raw, i) => ({ raw, i })).filter((x): x is { raw: Json; i: number } => isObj(x.raw) && x.raw.kind === 'project');
  const pdfs: { path: string; project: string }[] = [];
  const loosePdfs: string[] = [];
  for (const path of strict ? [] : paths.filter((p) => ext(p) === 'pdf' && !named.has(p))) {
    const folder = cleanPath(path).includes('/') ? slug(cleanPath(path).split('/')[0]!) : '';
    const name = slug(baseName(path).replace(/\.pdf$/, ''));
    const target = projects.find((p) => projectSlug(p.raw).some((s) => s === folder))
      ?? projects.find((p) => projectSlug(p.raw).some((s) => name === s || name.startsWith(`${s}-`)))
      ?? (projects.length === 1 ? projects[0] : undefined);
    if (target === undefined) { loosePdfs.push(path); continue; }
    const data = isObj(target.raw.data) ? target.raw.data : (target.raw.data = {});
    const materials = Array.isArray(data.materials) ? data.materials : (data.materials = []) as unknown[];
    (materials as unknown[]).push({ kind: 'file', label: t('sermonPictures.package.originalLabel'), role: 'original', package: path });
    pdfs.push({ path, project: titleOf(target.raw, data) });
  }

  /* 3. What is stored already (a second import with the files): the stored file stays, nothing is uploaded twice. */
  for (const slot of fileSlots(copy)) {
    if (slot.attached) continue;
    const record = recordAt(list, slot.at);
    if (record === undefined) continue;
    const twin = storedTwin(storedDataOf(list, slot, options.look), slot, record);
    /*
     * Taken over only for the same path: a record that names another file now gets the new one. A twin still without its file
     * gives its id (and order), so the file that comes now lands on that record instead of a new one.
     */
    if (twin === undefined || !samePath(record[slot.pathKey], twin[slot.pathKey])) continue;
    /* The material made from a PDF: the stored one as it is (its label is in the language of the first import). */
    const auto = slot.field === 'materials' && record.role === 'original' && pdfs.some((p) => p.path === slot.path);
    const mediaSubs = (kindOf(slot.kind)?.fields.find((f) => f.key === slot.field)?.item ?? []).filter((s) => s.type === 'media').map((s) => s.key);
    const skip = mediaSubs.filter((s) => typeof record[pathKeyOf(s)] === 'string' && !samePath(record[pathKeyOf(s)], twin[pathKeyOf(s)]));
    setAt(list, slot.at, auto ? { ...twin } : takeOver(record, twin, skip));
  }

  /* 4. The delivery's transcript from the VTT, when it has none (in the document or stored). */
  const transcripts: { vtt: string; title: string }[] = [];
  list.forEach((raw) => {
    if (!isObj(raw) || raw.kind !== 'delivery' || !isObj(raw.data)) return;
    const data = raw.data;
    /* 2026-12-27 — the exact times of the same file (`passages/cues.ts`), where the delivery has none; the transcript stays the text one reads. */
    const stored = storedOf(raw, options.look)?.data ?? {};
    const text0 = (r: Json): string => { const vtt = typeof r.vttPackage === 'string' ? find(r.vttPackage) : undefined; return vtt === undefined ? '' : options.texts?.get(vtt) ?? options.texts?.get(cleanPath(r.vttPackage as string)) ?? ''; };
    if (str(data, 'cues').trim() === '' && str(stored, 'cues').trim() === '') {
      for (const r of Array.isArray(data.recordings) ? data.recordings.filter(isObj) : []) { const cues = cuesField(text0(r)); if (cues !== null && cues !== '') { data.cues = cues; break; } }
    }
    if (str(data, 'transcript').trim() !== '') return;
    if (str(stored, 'transcript').trim() !== '') return;
    const recordings = Array.isArray(data.recordings) ? data.recordings.filter(isObj) : [];
    for (const r of recordings) {
      const vtt = typeof r.vttPackage === 'string' ? find(r.vttPackage) : undefined;
      const text = vtt === undefined ? undefined : options.texts?.get(vtt) ?? options.texts?.get(cleanPath(r.vttPackage as string));
      if (vtt === undefined || text === undefined || text.trim() === '') continue;
      const transcript = transcriptFrom(text);
      if (transcript.trim() === '') continue;
      data.transcript = transcript;
      transcripts.push({ vtt, title: titleOf(raw, data) });
      break;
    }
  });

  /* 5. The report. */
  const slots = fileSlots(copy);
  const upload: FileSlot[] = [];
  const kept: FileSlot[] = [];
  const missing: FileSlot[] = [];
  /* 2026-12-23 — the limit of THIS file (`cogita/media/fileLimit.ts`): recordings in pieces up to 500 MB, the rest 50 MB. */
  const tooBig: (FileSlot & { size: number; address: string; limit: number })[] = [];
  for (const slot of slots) {
    const found = find(slot.path);
    if (found !== undefined) used.add(found);
    if (slot.attached) { kept.push(slot); continue; }
    if (found === undefined) { missing.push(slot); continue; }
    const size = sizeOf.get(found) ?? 0;
    const limit = fileLimit({ name: found, type: mimeOfPath(found) });
    if (size > limit) {
      const address = (options.addresses?.get(found) ?? options.addresses?.get(slot.path) ?? '').trim();
      tooBig.push({ ...slot, size, address, limit });
      if (address !== '') giveAddress(list, slot, address);
      continue;
    }
    upload.push({ ...slot, path: found });
  }
  for (const p of paired) used.add(p.vtt);
  const unused = paths.filter((p) => !used.has(p) && !loosePdfs.includes(p));
  const deliveries = list.flatMap((raw, i): LibEntry[] => (isObj(raw) && raw.kind === 'delivery' && isObj(raw.data) ? [{ id: typeof raw.id === 'string' && raw.id !== '' ? raw.id : `#${i}`, kind: 'delivery', data: raw.data }] : []));
  const fits = unused.filter((p) => AUDIO_VIDEO.has(ext(p))).flatMap((path) => {
    const fit = deliveryFor(path.split('/').pop() ?? path, deliveries);
    const d = fit.delivery === null ? undefined : deliveries.find((x) => x.id === fit.delivery);
    return d === undefined ? [] : [{ path, date: str(d.data, 'date'), title: str(d.data, 'occasion') || str(d.data, 'place') }];
  });
  return {
    doc: copy,
    report: { files: files.filter((f) => cleanPath(f.path).toLowerCase() !== PACKAGE_DOC), slots, upload, kept, missing, tooBig, unused, fits, paired, transcripts, pdfs, loosePdfs }
  };
}

/** A web address in place of a file too large: the delivery's `audio`/`video` for a recording, the material's `url`. */
function giveAddress(list: unknown[], slot: FileSlot, address: string): void {
  const record = recordAt(list, slot.at);
  if (record === undefined) return;
  if (slot.field === 'recordings') {
    const raw = list[slot.entry];
    if (!isObj(raw) || !isObj(raw.data)) return;
    const key = VIDEO.has(ext(slot.path)) ? 'video' : 'audio';
    if (str(raw.data, key).trim() === '') raw.data[key] = address;
    return;
  }
  if ((kindOf(slot.kind)?.fields.find((f) => f.key === slot.field)?.item ?? []).some((s) => s.key === 'url') && str(record, 'url').trim() === '') record.url = address;
}

/** The uploaded files into the prepared document (slot → its stored file). Pure; returns a new document. */
export function attachFiles(doc: unknown, done: ReadonlyMap<FileSlot, MediaRef>, extra?: (slot: FileSlot, record: Json) => void): unknown {
  const copy: unknown = JSON.parse(JSON.stringify(doc ?? null));
  const list = entriesOf(copy);
  for (const [slot, ref] of done) {
    const record = recordAt(list, slot.at);
    if (record === undefined) continue;
    record[slot.sub] = { ...ref };
    extra?.(slot, record);
  }
  return copy;
}

/* -- 2026-12-23: entries first, then file by file ----------------------------------------------------------------------------- */

/**
 * Every entry of the document that has neither an id nor a key gets an id (`idOf`, by its place in the document), so that it
 * can be found again once it is saved and its files can be attached to it one by one. Pure; returns a new document.
 *
 * 2026-12-31 — so does one whose key is not kept as it stands (a kind without keys, such as a delivery; a key with "/"): nothing is
 * found by it afterwards, and the last import, which attaches the files, saved the entry a second time.
 */
const keyStays = (raw: Json, key: string): boolean => isKey(key.replace(/^@/, '')) && kindOf(typeof raw.kind === 'string' ? raw.kind : '')?.keyed !== false;
export function withIds(doc: unknown, idOf: (index: number) => string): unknown {
  const copy: unknown = JSON.parse(JSON.stringify(doc ?? null));
  for (const [i, raw] of entriesOf(copy).entries()) {
    if (!isObj(raw)) continue;
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    const key = typeof raw.key === 'string' ? raw.key.trim() : '';
    if (id === '' && (key === '' || !keyStays(raw, key))) raw.id = idOf(i);
  }
  return copy;
}

/** 128 bits from a text, the same every time (cyrb128 — not a secret, only a name). */
function bits128(text: string): Uint8Array {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4; h2 ^= h1; h3 ^= h1; h4 ^= h1;
  const out = new Uint8Array(16);
  new DataView(out.buffer).setUint32(0, h1 >>> 0);
  new DataView(out.buffer).setUint32(4, h2 >>> 0);
  new DataView(out.buffer).setUint32(8, h3 >>> 0);
  new DataView(out.buffer).setUint32(12, h4 >>> 0);
  return out;
}

/**
 * THE IDS OF ENTRIES WITHOUT ID AND KEY, THE SAME FOR THE SAME PACKAGE: from the library, the place in the document and the entry
 * as the package has it (`source` — the document as read, before `preparePackage`). So a run that broke off after the entries
 * were saved finds them again when the same package is chosen once more — instead of saving them a second time. Shaped as the
 * ids of `core/ids.ts` (lower case, version 7, variant 10).
 */
export function packageIds(libraryId: string, source: unknown): (index: number) => string {
  const list = entriesOf(source);
  return (index) => {
    const b = bits128(`${libraryId}|${index}|${JSON.stringify(list[index] ?? null)}`);
    b[6] = 0x70 | (b[6] & 0x0f);
    b[8] = 0x80 | (b[8] & 0x3f);
    const s = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
  };
}

/**
 * ONE FILE INTO ITS SAVED ENTRY (after the entries of the document were saved without their files): the stored entry and record
 * the slot names — the record by its `id`, else by the same package path — with the file in `slot.sub`. `null`: the entry or
 * the record is not stored (the caller attaches it with a last import instead). Pure on the look.
 */
export function attachStored(
  doc: unknown, slot: FileSlot, ref: MediaRef, look: StoredLook, extra?: (record: Json) => void
): { readonly id: string; readonly kind: string; readonly key?: string; readonly data: EntryData } | null {
  const list = entriesOf(doc);
  const stored = storedEntryOf(list, slot, look);
  const record = recordAt(list, slot.at);
  if (stored === undefined || record === undefined) return null;
  const twin = storedTwin(stored.data, slot, record);
  if (twin === undefined) return null;
  const next: Json = { ...twin, [slot.sub]: { ...ref } };
  extra?.(next);
  const path = holderPath(slot);
  const value = valueAt(stored.data, path);
  const data: EntryData = withValue(stored.data as Json, path, Array.isArray(value) ? value.map((r) => (r === twin ? next : r)) : next);
  const key = (stored as { key?: unknown }).key;
  return { id: stored.id, kind: stored.kind, ...(typeof key === 'string' && key !== '' ? { key } : {}), data };
}

/* -- The lines a check and the panel show -------------------------------------------------------------------------------- */

const where = (s: FileSlot): string => t('sermonPictures.package.where', { title: s.title || '—', field: s.field, path: s.path });

/** Warnings for `check_import` and the panel: missing, unused, too large, PDFs nobody could take. */
export function packageWarnings(report: PackageReport): string[] {
  return [
    ...report.missing.map((s) => t('sermonPictures.package.missing', { where: where(s) })),
    ...report.tooBig.map((s) => t(s.address === '' ? 'sermonPictures.package.tooBig' : 'sermonPictures.package.tooBigAddress', { where: where(s), mb: Math.round(s.size / 1048576), limit: Math.round(s.limit / 1048576), address: s.address })),
    ...report.unused.map((path) => { const fit = report.fits?.find((f) => f.path === path); return fit === undefined ? t('sermonPictures.package.unused', { path }) : t('sermonPictures.package.unusedFits', { path, date: fit.date, title: fit.title || '—' }); }),
    ...report.loosePdfs.map((path) => t('sermonPictures.package.loosePdf', { path }))
  ];
}

/** Change lines: files to store, kept, VTT paired, transcripts read, PDFs as materials. */
export function packageLines(report: PackageReport): string[] {
  const bytes = report.upload.reduce((n, s) => n + (report.files.find((f) => cleanPath(f.path) === s.path)?.size ?? 0), 0);
  return [
    ...(report.upload.length === 0 ? [] : [t('sermonPictures.package.toUpload', { count: report.upload.length, mb: Math.max(1, Math.round(bytes / 1048576)) })]),
    ...(report.kept.length === 0 ? [] : [t('sermonPictures.package.kept', { count: report.kept.length })]),
    ...report.paired.map((p) => t('sermonPictures.package.paired', { vtt: p.vtt, media: p.media })),
    ...report.transcripts.map((x) => t('sermonPictures.package.transcript', { vtt: x.vtt, title: x.title })),
    ...report.pdfs.map((p) => t('sermonPictures.package.pdf', { path: p.path, project: p.project }))
  ];
}

/* -- Reading a package (browser) --------------------------------------------------------------------------------------------- */

/** A package opened: the document, the files (path and size), the VTT texts, and a way to take one file out when it is uploaded. */
export interface OpenPackage {
  readonly name: string;
  readonly doc: unknown;
  readonly files: readonly PackFile[];
  readonly texts: ReadonlyMap<string, string>;
  take(path: string): Promise<File>;
}

export class PackageError extends Error {
  constructor(readonly code: 'noDoc' | 'notJson' | ZipError['code']) { super(`package: ${code}`); }
}

const isZip = async (file: Blob): Promise<boolean> => {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
};

const parse = (text: string): unknown => {
  try { return JSON.parse(text.replace(/^\uFEFF/, '')) as unknown; } catch { throw new PackageError('notJson'); }
};

/**
 * OPEN WHAT THE AUTHOR CHOSE: one ZIP (`scriptorium.json` at the top, else the only JSON at the top), or several files at once
 * (`scriptorium.json` + the files, matched by name), or a bare JSON. A file inside the ZIP is read only when it is uploaded.
 */
export async function openPackage(chosen: readonly File[]): Promise<OpenPackage> {
  const one = chosen.length === 1 ? chosen[0]! : undefined;
  if (one !== undefined && await isZip(one)) {
    let entries: ZipEntry[];
    try { entries = await zipEntries(one); } catch (e) { throw e instanceof ZipError ? new PackageError(e.code) : e; }
    const top = entries.filter((e) => !cleanPath(e.name).includes('/') && ext(e.name) === 'json');
    const docEntry = top.find((e) => cleanPath(e.name).toLowerCase() === PACKAGE_DOC) ?? (top.length === 1 ? top[0] : undefined);
    if (docEntry === undefined) throw new PackageError('noDoc');
    const read = async (e: ZipEntry): Promise<Blob> => {
      try { return await zipData(one, e, mimeOfPath(e.name)); } catch (x) { throw x instanceof ZipError ? new PackageError(x.code) : x; }
    };
    const doc = parse(await (await read(docEntry)).text());
    const rest = entries.filter((e) => e !== docEntry);
    const texts = new Map<string, string>();
    for (const e of rest) if (ext(e.name) === 'vtt' && e.size < 4 * 1024 * 1024) texts.set(cleanPath(e.name), (await (await read(e)).text()).replace(/^\uFEFF/, ''));
    return {
      name: one.name, doc, texts,
      files: rest.map((e) => ({ path: cleanPath(e.name), size: e.size })),
      take: async (path) => {
        const e = rest.find((x) => cleanPath(x.name) === cleanPath(path));
        if (e === undefined) throw new PackageError('broken');
        return new File([await read(e)], cleanPath(e.name).split('/').pop() ?? e.name, { type: mimeOfPath(e.name) });
      }
    };
  }
  const jsons = chosen.filter((f) => ext(f.name) === 'json');
  const docFile = jsons.find((f) => f.name.toLowerCase() === PACKAGE_DOC) ?? (jsons.length === 1 ? jsons[0] : undefined);
  if (docFile === undefined) throw new PackageError('noDoc');
  const rest = chosen.filter((f) => f !== docFile);
  const pathOf = (f: File): string => cleanPath((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
  const texts = new Map<string, string>();
  for (const f of rest) if (ext(f.name) === 'vtt' && f.size < 4 * 1024 * 1024) texts.set(pathOf(f), (await f.text()).replace(/^\uFEFF/, ''));
  return {
    name: docFile.name, doc: parse(await docFile.text()), texts,
    files: rest.map((f) => ({ path: pathOf(f), size: f.size })),
    take: async (path) => {
      const f = rest.find((x) => pathOf(x) === cleanPath(path));
      if (f === undefined) throw new PackageError('broken');
      return f.type === '' ? new File([f], f.name, { type: mimeOfPath(f.name) }) : f;
    }
  };
}

/** What a failure to read a package means — for people. */
export const packageErrorText = (e: unknown): string =>
  e instanceof PackageError ? t(`sermonPictures.package.errors.${e.code}`) : e instanceof Error ? e.message : t('sermonPictures.package.errors.broken');
