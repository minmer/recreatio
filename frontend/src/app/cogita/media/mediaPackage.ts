/**
 * 2026-12-11 — DAS PAKET EINER BAZA MIT MEDIEN (documentation/cogita-layers/DESIGN.md §5, D29/D30).
 *
 * Export: ein ZIP ohne Packen (`phone/zipStore.ts`) mit `course.json` (`recreatio.cogita.course`) und `media/<datei>` — jede
 * Datei geöffnet (die eigene Abschrift des Besitzers, wie der JSON-Export); im JSON nennt ein Medium seine Datei mit `package`
 * statt mit `file` (der Verweis auf die versiegelte Datei gilt nur in dieser Baza).
 *
 * Import: `readPackage` liest ein ZIP (oder ein blosses JSON) — `course.json` und die Dateien; `uploadPackageMedia` versiegelt
 * und lädt jede Datei hoch, die ein Medium mit `package` nennt, und setzt `file`, Dauer, Art und Grösse (gemessen, nie aus dem
 * Paket übernommen). `packageProblems` sagt vorher, was fehlt — der Import wird dann aufgehalten.
 */

import { t } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { readMediaDoc, type MediaDoc } from '../layers/layers';
import type { CogitaLibrary } from '../store';
import { uniqueNames, zipStore } from '../../phone/zipStore';
import { cleanName, mediaBlob, mimeOf, uploadMedia } from './mediaStore';
import { readZip, ZipError } from './zipRead';

/** Der Name des Kurses im Paket. */
export const COURSE_FILE = 'course.json';
/** Der Ordner der Medien im Paket. */
export const MEDIA_FOLDER = 'media/';

type Json = Record<string, unknown>;

const isObject = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Die Medien eines Kurses (die Liste `media`). */
export const courseMedia = (course: unknown): Json[] => (isObject(course) && Array.isArray(course.media) ? course.media.filter(isObject) : []);

const fileIdOf = (item: Json): string | null => (isObject(item.file) && typeof item.file.file === 'string' && item.file.file !== '' ? item.file.file : null);

/**
 * Das Paket: `course.json` + die Dateien der Medien, geöffnet. `course` ist ein Export (`exportCourse`); seine Medien mit `file`
 * bekommen `package` (ein Pfad unter `media/`), `file` fällt fort. `onProgress(Dateien, alle)`.
 */
export async function packCourse(lib: CogitaLibrary, course: unknown, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const docs = new Map<string, MediaDoc>();
  for (const e of lib.docs('media')) {
    const m = readMediaDoc(e.id, e.data);
    if (m.file !== undefined) docs.set(m.file.file, m);
  }
  const items = courseMedia(course);
  const withFile = items.filter((item) => { const id = fileIdOf(item); return id !== null && docs.has(id); });
  const wanted = withFile.map((item) => {
    const m = docs.get(fileIdOf(item)!)!;
    const own = typeof item.package === 'string' && item.package.startsWith(MEDIA_FOLDER) ? item.package.slice(MEDIA_FOLDER.length) : cleanName(m.file?.name ?? m.name);
    return own;
  });
  const names = uniqueNames(wanted).map((n) => `${MEDIA_FOLDER}${n}`);
  const files: { name: string; blob: Blob }[] = [];
  const total = withFile.length;
  const paths = new Map<Json, string>();
  for (const [i, item] of withFile.entries()) {
    files.push({ name: names[i]!, blob: await mediaBlob(lib, docs.get(fileIdOf(item)!)!) });
    paths.set(item, names[i]!);
    onProgress?.(i + 1, total);
  }
  const out = isObject(course) ? { ...course } : {};
  if (Array.isArray(out.media)) {
    out.media = (out.media as unknown[]).map((raw) => {
      if (!isObject(raw)) return raw;
      const path = paths.get(raw);
      if (path === undefined) return raw;
      const { file: _file, ...rest } = raw;
      return { ...rest, package: path };
    });
  }
  const json = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
  return zipStore([{ name: COURSE_FILE, blob: json }, ...files]);
}

/** Ein gewähltes Paket lesen: ZIP (mit `course.json`) oder ein blosses JSON. Wirft `ZipError`/`SyntaxError`. */
export async function readPackage(file: File): Promise<{ course: unknown; files: Map<string, File> }> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const zip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
  if (!zip) return { course: JSON.parse(await file.text()) as unknown, files: new Map() };
  const all = await readZip(file, (name) => (name.toLowerCase().endsWith('.json') ? 'application/json' : mimeOf(name, '')));
  const courseName = all.has(COURSE_FILE) ? COURSE_FILE : [...all.keys()].find((n) => !n.includes('/') && n.toLowerCase().endsWith('.json'));
  if (courseName === undefined) throw new ZipError('broken');
  const course = JSON.parse(await all.get(courseName)!.text()) as unknown;
  all.delete(courseName);
  return { course, files: all };
}

/** Die Datei eines Mediums im Paket — genau unter `package`, sonst nach dem Dateinamen (eine Auswahl mehrerer Dateien). */
export function packageFile(files: ReadonlyMap<string, File>, path: string): File | undefined {
  const exact = files.get(path);
  if (exact !== undefined) return exact;
  const base = path.split('/').pop()?.toLowerCase() ?? '';
  for (const [name, f] of files) if ((name.split('/').pop() ?? '').toLowerCase() === base) return f;
  return undefined;
}

/**
 * 2026-12-13 (Geschichten) — der Text einer Datei im Paket (eine WebVTT-Datei, `syncFile`), wie `packageFile` sie findet;
 * `undefined`: nicht da. Ein BOM am Anfang fällt fort.
 */
export async function packageText(files: ReadonlyMap<string, File>, path: string): Promise<string | undefined> {
  const f = packageFile(files, path);
  return f === undefined ? undefined : (await f.text()).replace(/^\uFEFF/, '');
}

/** Ein Problem eines Pakets: ein Medium nennt eine Datei, die fehlt — oder gar keine. */
export interface PackageProblem {
  readonly ref: string;
  readonly package?: string;
  readonly reason: 'missing' | 'noFile';
}

/**
 * Was ein Import an Medien braucht und nicht hat: ein Medium ohne `file` (nicht schon in der Baza) muss seine Datei im Paket
 * haben (`package`). `existing`: die Kennungen versiegelter Dateien, die die Baza schon hat (ein Medium mit `file` darauf ist da).
 */
export function packageProblems(course: unknown, files: ReadonlyMap<string, File>, existing?: ReadonlySet<string>): PackageProblem[] {
  const out: PackageProblem[] = [];
  for (const item of courseMedia(course)) {
    const ref = typeof item.ref === 'string' ? item.ref : '';
    const fileId = fileIdOf(item);
    if (fileId !== null && (existing === undefined || existing.has(fileId))) continue;
    const path = typeof item.package === 'string' ? item.package : '';
    if (path === '') out.push({ ref, reason: 'noFile' });
    else if (packageFile(files, path) === undefined) out.push({ ref, package: path, reason: 'missing' });
  }
  return out;
}

/**
 * Die Dateien eines Pakets hochladen (versiegelt) und in den Kurs schreiben: jedes Medium mit `package`, dessen Datei da ist,
 * bekommt `file`, `duration`, `mime`, `size` aus dem Hochladen. Gibt den neuen Kurs zurück (das Original bleibt).
 * `onProgress(Bytes, alle)` über alle Dateien.
 */
export async function uploadPackageMedia(
  lib: CogitaLibrary, course: unknown, files: ReadonlyMap<string, File>,
  onProgress?: (done: number, total: number) => void, signal?: AbortSignal
): Promise<unknown> {
  if (!isObject(course) || !Array.isArray(course.media)) return course;
  const todo = courseMedia(course)
    .filter((item) => fileIdOf(item) === null && typeof item.package === 'string')
    .map((item) => ({ item, file: packageFile(files, item.package as string) }))
    .filter((x): x is { item: Json; file: File } => x.file !== undefined);
  const total = todo.reduce((n, x) => n + x.file.size, 0);
  let before = 0;
  const done = new Map<Json, MediaDoc>();
  for (const { item, file } of todo) {
    const m = await uploadMedia(lib, file, (d) => onProgress?.(before + d, total), signal);
    before += file.size;
    done.set(item, m);
  }
  return {
    ...course,
    media: (course.media as unknown[]).map((raw) => {
      if (!isObject(raw)) return raw;
      const m = done.get(raw);
      if (m === undefined) return raw;
      return {
        ...raw, file: { ...m.file }, mime: m.mime, size: m.size,
        ...(m.duration === null ? {} : { duration: m.duration }),
        ...(typeof raw.name === 'string' && raw.name !== '' ? {} : { name: m.name })
      };
    })
  };
}

/** Was ein Fehler beim Lesen eines Pakets heisst — für Menschen. */
export function packageErrorText(error: unknown): string {
  if (error instanceof ZipError) return t(`cogitaMedia.errors.zip.${error.code}`);
  if (error instanceof SyntaxError) return t('cogitaMedia.errors.zip.broken');
  if (error instanceof WorkspaceError) return error.message;
  return t('cogitaMedia.errors.unreadable');
}
