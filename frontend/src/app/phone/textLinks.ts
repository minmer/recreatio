/**
 * 2026-12-04 — WAS IN EINER SMS ANKLICKBAR IST: Verweise, E-Mail-Adressen und Rufnummern.
 *
 * Nur das Finden — ohne React, damit es sich prüfen lässt (`scripts/app-sms-links-check.mjs`).
 * Gezeigt wird es von `Linked` (smsShared.tsx).
 *
 * <pre>
 *   url    https://…, http://…                       wie geschrieben
 *   web    www.allegro.pl, poczta.onet.pl/x          https:// davor
 *   email  jan.kowalski@poczta.pl                    mailto:
 *   phone  +48 600 100 200, 600-100-200, 600100200,  die Ziffern (mit +), so gewählt wie geschrieben
 *          (22) 123 45 67, 0048 22 123 45 67,
 *          48 600 100 200, +49 30 1234567, 0171 1234567
 * </pre>
 *
 * Bei Überschneidungen gewinnt der Reihe nach url → email → web → phone: eine Nummer in einem
 * Verweis bleibt Teil des Verweises, eine Domain hinter @ Teil der Adresse.
 *
 * RUFNUMMERN — was Menschen schreiben, ohne was sonst aus Ziffern besteht:
 * - Gruppen dürfen durch EIN Leerzeichen, einen Bindestrich oder Punkt getrennt sein, die
 *   Vorwahl in Klammern; nie zwei Trenner hintereinander, nie über das Zeilenende.
 * - Eine Nummer beginnt und endet an einer Grenze: kein Buchstabe, keine Ziffer und keine
 *   weitere Zifferngruppe daneben — so wird aus einer Kontonummer (26 Ziffern) nie ein Stück
 *   als „Nummer" herausgeschnitten.
 * - Mit + oder 00: 8 bis 15 Ziffern (E.164). Ohne: genau 9 (polnisch, auch 600100200), 11 mit
 *   48 vorn und Trennern (ohne Trenner ist das eher eine PESEL), oder mit einer 0 vorn und
 *   Trennern 10 bis 12 (eine Inlandsnummer anderswo, „0171 1234567").
 * - Ein Datum (12.10.2025), eine Uhrzeit, ein Betrag mit Komma, ein kurzer Code (8080) sind
 *   damit keine Nummern.
 */

export type LinkKind = 'url' | 'web' | 'email' | 'phone';

export interface FoundLink {
  readonly kind: LinkKind;
  readonly start: number;
  readonly end: number;
  /** Wie es dasteht. */
  readonly text: string;
  /** Wohin es führt: die Adresse, die E-Mail, die Ziffern der Nummer (mit +). */
  readonly target: string;
}

const URL_RE = /\bhttps?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]]/gi;
const WWW_RE = /(?<![\p{L}\p{N}@./-])www\.[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+(?:[/?#][^\s<>"']*[^\s<>"'.,;:!?)\]])?/giu;
/** Eine Domain ohne www — nur mit einer gebräuchlichen Endung, sonst wäre jedes „np.to" ein Verweis. */
const DOMAIN_RE = /(?<![\p{L}\p{N}@./_-])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+(?:pl|com|eu|de|org|net|info|io|app|gov|edu|uk|cz|sk|ua|at|ch|fr|it|es|nl|be)(?:\/[^\s<>"']*[^\s<>"'.,;:!?)\]])?(?![\p{L}\p{N}@_-]|\.[\p{L}\p{N}])/giu;
const EMAIL_RE = /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}(?![\p{L}\p{N}-])/gu;
/**
 * Ein Kandidat: (+ oder 00), Ziffern mit einzelnen Trennern, Klammern um eine Vorwahl.
 * Davor nichts, was dazugehört (auch keine Zifferngruppe), danach ebenso.
 */
const PHONE_RE = /(?<![\p{L}\p{N}+@/#&=_.,-]|\d[ .-])(?:\+|\b00)?\(?\d[\d ().-]{5,22}\d(?![\p{L}\p{N}]|[ .-]\d|,\d)/gu;

function phoneTarget(raw: string): string | null {
  if (/[ .-]{2,}/.test(raw.replace(/[()]/g, ''))) return null;
  if (/\(\)|\)\(|\(.*\(|\).*\)/.test(raw)) return null;
  const open = raw.indexOf('(');
  const close = raw.indexOf(')');
  if ((open < 0) !== (close < 0) || close < open) return null;
  const separated = /[ ().-]/.test(raw.replace(/^\+/, ''));
  /* Punkte nur allein (600.100.200) — gemischt mit anderem sind es eher Datum und Zeit. */
  if (raw.includes('.') && /[ ()-]/.test(raw)) return null;
  const plus = raw.startsWith('+') || raw.startsWith('00');
  const digits = raw.replace(/\D/g, '');
  if (plus) {
    const own = raw.startsWith('00') ? digits.slice(2) : digits;
    if (own.length < 8 || own.length > 15) return null;
    return `+${own}`;
  }
  if (digits.length === 9 && !digits.startsWith('0')) return digits;
  if (digits.length === 11 && digits.startsWith('48') && separated) return `+${digits}`;
  if (digits.startsWith('0') && !digits.startsWith('00') && digits.length >= 10 && digits.length <= 12 && separated) return digits;
  return null;
}

/** Alle anklickbaren Stellen eines Textes, nach ihrem Anfang geordnet, ohne Überschneidung. */
export function findLinks(text: string): FoundLink[] {
  const taken: FoundLink[] = [];
  const free = (start: number, end: number) => taken.every((l) => end <= l.start || start >= l.end);
  const take = (re: RegExp, kind: LinkKind, target: (raw: string) => string | null) => {
    re.lastIndex = 0;
    for (let m = re.exec(text); m !== null; m = re.exec(text)) {
      const start = m.index;
      const raw = m[0];
      const end = start + raw.length;
      const to = free(start, end) ? target(raw) : null;
      if (to !== null) { taken.push({ kind, start, end, text: raw, target: to }); continue; }
      /* Abgelehnt („1. 600 100 200" als Ganzes): weiter suchen ab dem nächsten Zeichen, nicht hinter dem Ganzen. */
      re.lastIndex = start + 1;
    }
  };
  take(URL_RE, 'url', (raw) => raw);
  take(EMAIL_RE, 'email', (raw) => raw);
  take(WWW_RE, 'web', (raw) => `https://${raw}`);
  take(DOMAIN_RE, 'web', (raw) => `https://${raw}`);
  take(PHONE_RE, 'phone', phoneTarget);
  return taken.sort((a, b) => a.start - b.start);
}
