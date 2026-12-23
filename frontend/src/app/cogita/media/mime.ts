/**
 * 2026-12-23 — DIE ART EINER DATEI, ohne den Rest des Medienspeichers (`fileLimit.ts`, `mediaStore.ts` und wer nur die Art braucht).
 */

import type { MediaType } from '../schema';

/**
 * Die Art nach der Endung. 2026-12-13 (Geschichten, P1): auch Bilder (png, jpeg, webp, svg — `story/storyCore.ts` `IMAGE_MIMES`;
 * gif/avif werden genannt, aber von den Prüfungen nicht als Bild einer Folie gezählt) und WebVTT (Text zum Ton, im Paket).
 */
export const MEDIA_EXTENSIONS: Readonly<Record<string, string>> = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac',
  weba: 'audio/webm', mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', mov: 'video/quicktime',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jpe: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml',
  gif: 'image/gif', avif: 'image/avif', vtt: 'text/vtt'
};

/* Was Browser und Werkzeuge manchmal anders schreiben. */
const MIME_ALIASES: Readonly<Record<string, string>> = { 'image/jpg': 'image/jpeg', 'image/pjpeg': 'image/jpeg', 'image/svg': 'image/svg+xml', 'image/x-png': 'image/png' };

/** Die Art einer Datei — wie sie der Browser sagt (nicht das nichtssagende octet-stream), sonst nach der Endung. */
export function mimeOf(name: string, type: string): string {
  const said = type.trim().toLowerCase();
  if (said !== '' && said !== 'application/octet-stream') return MIME_ALIASES[said] ?? type;
  const ext = name.toLowerCase().split('.').pop() ?? '';
  return MEDIA_EXTENSIONS[ext] ?? 'application/octet-stream';
}

export const mediaTypeOf = (mime: string): MediaType =>
  mime.startsWith('audio/') ? 'audio' : mime.startsWith('video/') ? 'video' : mime.startsWith('image/') ? 'image' : 'document';

