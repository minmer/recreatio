/**
 * 0155 — DIE GEÖFFNETEN DATEIEN VERSIEGELTER SEITEN in diesem Tab.
 *
 * Eine versiegelte Datei liegt beim Dienst nur versiegelt (`pageFileSeal.ts`).
 * Wer die Seite öffnet, öffnet auch ihre Dateien; sie liegen dann hier als
 * Adresse im Browser (`blob:`), und `imageUrl` (`slides/slideLook.ts`) zeigt
 * auf sie statt auf den Dienst. Klein gehalten: dieses Stück lädt mit jeder
 * Seite, das Öffnen selbst erst, wenn es eine versiegelte gibt.
 */

import { forgetOnLeaving } from '../core/leaving';

export interface OpenedFile {
  readonly url: string;
  readonly name: string | null;
  readonly type: string;
  readonly size: number;
}

const opened = new Map<string, OpenedFile>();

/** Eine geöffnete Datei — oder `null`: offen beim Dienst, oder (noch) nicht geöffnet. */
export const openedFile = (id: string): OpenedFile | null => opened.get(id.toLowerCase()) ?? null;

/** Der Name einer geöffneten Datei hinter `page-image:<id>` — für den Download, der sonst einen Zufallsnamen trüge. */
export function openedNameOf(url: string): string | null {
  const own = /^page-image:([0-9a-f-]{36})$/i.exec(url.trim());
  return own === null ? null : openedFile(own[1])?.name ?? null;
}

/** Eine geöffnete Datei merken; eine schon gemerkte bleibt (dieselbe Kennung ist dieselbe Datei). */
export function rememberOpened(id: string, bytes: Uint8Array | Blob, name: string | null, type: string): OpenedFile {
  const known = opened.get(id.toLowerCase());
  if (known !== undefined) return known;
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart], { type });
  const file: OpenedFile = { url: URL.createObjectURL(blob.type === type ? blob : new Blob([blob], { type })), name, type, size: blob.size };
  opened.set(id.toLowerCase(), file);
  return file;
}

/** Bei der Abmeldung: nichts davon gehört dem Nächsten. */
export function forgetOpened(): void {
  for (const file of opened.values()) URL.revokeObjectURL(file.url);
  opened.clear();
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  forgetOpened(); /* opened */
});
