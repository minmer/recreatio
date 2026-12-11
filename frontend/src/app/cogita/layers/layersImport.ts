/**
 * 2026-12-11 — DIE SCHICHTEN IM KURS-JSON (`recreatio.cogita.course`, DESIGN.md §6): was `json.ts` beim Export und Import für Medien,
 * Odcinki, Arkusze, Zajęcia und den Besitzer gebundener Fragen braucht. Rein.
 * <code>
 *   Export   die Frage: "owner" als @name des Dokuments; ein Medium: "package" (Pfad im ZIP) statt "file" (die Bytes reisen im Paket)
 *   Import   "owner": @name / bleibender Name / Kennung → die Kennung des Dokuments (ein unbekannter bleibt stehen: layer.boundNoOwner)
 *            ein Medium, das es schon gibt, behält seine Datei und ihre gemessenen Werte (nie aus dem Import, D29/§2.2)
 *            Verweise eines Dokuments der Schichten ins Leere bleiben als "@name" stehen — die Prüfung meldet sie (layer.linkGone)
 * </code>
 */

import { isObject, trimmed as str } from '../../core/jsonKit';
import type { DocKind } from '../kinds';
import type { OwnerKind } from './layers';

/** Die Dokumente der Schichten (ihre Verweise bleiben beim Import stehen, wenn sie nicht aufgehen). */
export const LAYER_DOC_KINDS: readonly DocKind[] = ['media', 'episode', 'worksheet', 'classsession'];
/** Wer gebundene Fragen besitzt — in dieser Reihenfolge sucht der Import einen Besitzer. */
export const OWNER_DOC_KINDS: readonly OwnerKind[] = ['episode', 'worksheet', 'classsession'];

const EXT: Readonly<Record<string, string>> = {
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/opus': 'opus', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
  'audio/webm': 'weba', 'audio/flac': 'flac', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/ogg': 'ogv', 'video/quicktime': 'mov'
};

/**
 * Der Pfad eines Mediums im ZIP-Paket: der gespeicherte ("package" aus einem früheren Import), sonst `media/<bleibender Name>.<endung>`
 * (eindeutig, weil die Namen es sind) — die Endung aus dem Namen der Datei, sonst aus der Art.
 */
export function mediaPackagePath(id: string, data: Readonly<Record<string, unknown>>): string {
  const had = str(data.package);
  if (had !== '') return had;
  const name = str(data._ref) || id;
  const file = isObject(data.file) ? str(data.file.name) : '';
  const fromName = /\.([A-Za-z0-9]{1,5})$/.exec(file)?.[1]?.toLowerCase();
  const ext = fromName ?? EXT[str(data.mime).toLowerCase()] ?? 'bin';
  return `media/${name.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'plik'}.${ext}`;
}

/** Ein Medium hinaus: ohne "file" (die Kennung der Datei gilt nur in dieser Baza), mit "package". `keepFile`: für die Abschrift (MCP). */
export function mediaOut(id: string, data: Readonly<Record<string, unknown>>, keepFile: boolean): Record<string, unknown> {
  const { file, ...rest } = data;
  return { ...rest, ...(keepFile && file !== undefined ? { file } : {}), package: mediaPackagePath(id, data) };
}

/**
 * Ein Medium herein: gibt es es schon mit Datei und bringt der Import keine, bleibt die Datei — mit Dauer, Art und Grösse, wie sie beim
 * Hochladen gemessen wurden (nie aus dem Import). Bringt er eine (nach dem Hochladen aus dem Paket), gilt sie.
 */
export function mediaIn(had: Readonly<Record<string, unknown>> | undefined, data: Record<string, unknown>): Record<string, unknown> {
  if (data.file !== undefined || had === undefined || !isObject(had.file)) return data;
  return {
    ...data, file: had.file,
    ...(had.duration === undefined ? {} : { duration: had.duration }), ...(had.mime === undefined ? {} : { mime: had.mime }), ...(had.size === undefined ? {} : { size: had.size })
  };
}

/* -- Die Dateien zum Import --------------------------------------------------------------------------------------------------------- */

/** Ein Medium des Plans, das noch keine Datei hat: sein Pfad im Paket und die gewählte Datei dazu (fehlt sie: `null`). */
export interface MediaNeed<F> {
  readonly id: string;
  readonly name: string;
  /** "" — das Medium nennt keinen Pfad (es lässt sich nur im Odcinek hochladen). */
  readonly path: string;
  readonly file: F | null;
}

/**
 * Was ein Plan an Dateien braucht: jedes Medium, das er speichert und das danach keine Datei hätte (ein vorhandenes behält seine,
 * `mediaIn`). `find(path)`: die gewählte Datei (`packageFile` aus `mediaPackage.ts` — genau unter dem Pfad oder nach dem Dateinamen).
 */
export function mediaNeeds<F>(docs: readonly { readonly id: string; readonly kind: DocKind; readonly data: Readonly<Record<string, unknown>> }[], find: (path: string) => F | undefined): MediaNeed<F>[] {
  return docs.filter((d) => d.kind === 'media' && !isObject(d.data.file)).map((d) => {
    const path = str(d.data.package);
    return { id: d.id, name: str(d.data.name) || str(d.data._ref) || d.id, path, file: path === '' ? null : find(path) ?? null };
  });
}

/** Die hochgeladenen Dateien in den Plan: das Medium bekommt "file", Art, Grösse und Dauer, wie sie beim Hochladen gemessen wurden. */
export function withUploaded<P extends { readonly docs: readonly { readonly id: string; readonly kind: DocKind; readonly data: Record<string, unknown> }[] }>(
  plan: P, uploaded: ReadonlyMap<string, { readonly file?: unknown; readonly mime: string; readonly size: number | null; readonly duration: number | null }>
): P {
  return {
    ...plan,
    docs: plan.docs.map((d) => {
      const up = d.kind === 'media' ? uploaded.get(d.id) : undefined;
      if (up === undefined || up.file === undefined) return d;
      return { ...d, data: { ...d.data, file: up.file, mime: up.mime, ...(up.size === null ? {} : { size: up.size }), ...(up.duration === null ? {} : { duration: up.duration }) } };
    })
  };
}
