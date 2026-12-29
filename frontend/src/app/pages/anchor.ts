/** 2026-12-29 — the anchor of a heading ("#zapisy") and the one in the address. Out of `slides/slides.ts`: a page without slides loads none of them. */

/**
 * Wie ein Slajd als Adresse heisst — aus seinem Namen, Buchstabe für Buchstabe
 * wie im Altbestand (`partAnchor`), damit ein Verweis `#zapisy` im Text auf
 * den Slajd „Zapisy" führt.
 */
export const anchorOf = (label: string): string =>
  label.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l')  // i18n-ignore
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * 0086 — DER ANKER IN DER ADRESSE: `#/<seite>#zapisy` (oder `…?s=2#zapisy`) —
 * der Teil hinter der zweiten Raute, kleingeschrieben; leer, wenn keiner da ist.
 * So führt ein Link (etwa der nach dem Absenden) auf einen Slajd nach seinem Namen.
 */
export function anchorInAddress(hash: string): string {
  const first = hash.indexOf('#');
  const second = first < 0 ? -1 : hash.indexOf('#', first + 1);
  if (second < 0) return '';
  try { return decodeURIComponent(hash.slice(second + 1)).trim().toLowerCase(); } catch { return hash.slice(second + 1).trim().toLowerCase(); }
}
