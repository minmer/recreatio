/** 2026-12-27 — the address of a recording for everybody who may read it (`SongPage.tsx`). In the app on the phone it is the address of the web page. */
import { path } from '../../routes';

export function songLink(library: string, recording: string): string {
  const here = window.location, base = here.protocol.startsWith('http') && !(here.hostname === 'localhost' && here.port === '') ? `${here.origin}${here.pathname}` : 'https://recreatio.pl/';
  return `${base}${path('piesn', library, recording)}`;
}
