/** PASSAGES — the full address of a passage, for copying and for a code. In the app on the phone it is the address of the web page (like `voices/link.ts`). */
import { passagePath, type PassageAddress } from './address';

export function passageLink(a: PassageAddress): string {
  const here = window.location, base = here.protocol.startsWith('http') && !(here.hostname === 'localhost' && here.port === '') ? `${here.origin}${here.pathname}` : 'https://recreatio.pl/';
  return `${base}${passagePath(a)}`;
}
