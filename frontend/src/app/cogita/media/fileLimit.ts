/**
 * 2026-12-23 — WIE GROSS EINE DATEI DER BIBLIOTHEK SEIN DARF, an EINER Stelle (vorher dreimal 50 MB: `sermons/package.ts`,
 * `CaptureMode.tsx`, `home/FolderUpload.tsx`).
 *
 * - Ton und Film gehen in Stücken hinauf (`mediaStore.ts` `uploadPieces`, bis 500 MB, `Library.Media.cs`). Since 2026-12-25 every
 *   recording, also a short one, so it plays after its first piece (`mediaSeal.ts` `pieceFor`).
 * - Alles andere — Bilder, PDF, VTT, Dokumente — bleibt EINE Hülle bis 50 MB (`cogita/files.ts` `uploadFile`, `Library.Cogita.cs`).
 *
 * Was eine Bibliothek insgesamt hält, sagt der Dienst (`loadFiles` → `quota`, `Library.Quota.cs`).
 */

import { MEDIA_MAX } from './mediaSeal';
import { mimeOf } from './mime';

/** Eine Datei in EINER Hülle (der Dienst nimmt höchstens so viel an; die Hülle braucht ein paar Bytes). */
export const WHOLE_MAX = 50 * 1024 * 1024;

const ENVELOPE = 64;

const MB = 1024 * 1024;

/** Ton oder Film — das darf in Stücken hinauf. */
export const isLongMedia = (mime: string): boolean => mime.startsWith('audio/') || mime.startsWith('video/');

/** Die Grenze für eine Datei in Bytes. */
export function fileLimit(file: { readonly name: string; readonly type: string }): number {
  return isLongMedia(mimeOf(file.name, file.type)) ? MEDIA_MAX : WHOLE_MAX - ENVELOPE;
}

/** Passt die Datei unter ihre Grenze? */
export const fileFits = (file: { readonly name: string; readonly type: string; readonly size: number }): boolean => file.size <= fileLimit(file);

/** Geht sie in Stücken hinauf? Every recording (audio, video) with at least one byte; everything else is one envelope. */
export const goesPieced = (file: { readonly name: string; readonly type: string; readonly size: number }): boolean =>
  isLongMedia(mimeOf(file.name, file.type)) && file.size > 0;

/** Ist dieser Verweis eine Datei in Stücken (`pieced`, `piece`, `pieces`)? */
export const isPiecedRef = <R extends object>(ref: R | null | undefined): ref is R & { readonly pieced: true; readonly piece: number; readonly pieces: number } =>
  ref !== null && ref !== undefined && (ref as { pieced?: unknown }).pieced === true;

/** Beide Grenzen in MB, für Hinweise: Ton und Film (`media`), alles andere (`whole`). */
export const LIMITS_MB: { readonly media: number; readonly whole: number } = { media: Math.round(MEDIA_MAX / MB), whole: Math.round(WHOLE_MAX / MB) };

/** Die Grenze in ganzen MB, für die Meldung. */
export const limitMb = (file: { readonly name: string; readonly type: string }): number => Math.round(fileLimit(file) / MB);
