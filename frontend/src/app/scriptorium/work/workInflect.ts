/* i18n-ignore-file — Sprachregeln (Endungen, Buchstaben), kein Text der Oberfläche. */
/**
 * FORMEN EINES WORTES (2026-12-06) — im Polnischen (und Deutschen) steht ein Begriff fast nie in seiner Grundform:
 * „rytualność" kommt als „rytualności", „rytualnością"; „sakrament" als „sakramentu", „sakramencie"; „Bóg" als „Boga".
 * Ein Gebrauch ohne Link soll trotzdem zählen. Hier entsteht aus den Formen eines Eintrags (Etikett, bevorzugte Form,
 * eigene Formen) ein Muster, das die gebeugten Formen erkennt — eine kleine, vorsichtige Regel je Sprache, kein
 * Wörterbuch:
 *
 *   pl   Endvokale fallen, ein langes Wort verliert auch den letzten Mitlaut (Wechsel t→c, k→c, g→dz, ś/ć …), „ó"
 *        steht auch für „o", „ą" für „ę"; dann bis zu sechs Buchstaben Endung.
 *   de   -e, -en, -er, -es, -n, -s fallen; a, o, u stehen auch für ä, ö, ü; bis zu drei Buchstaben Endung.
 *   en   -s, -es, -ies, -ed, -ing, -'s; y ↔ ies.
 *
 * Kurze Wörter (bis vier Buchstaben) bekommen nur eine kurze Endung, damit „ryt" nicht „rytm" trifft. Eine eigene Form
 * im Eintrag (`forms`) geht immer.
 *
 * 2026-12-06 (Entscheidung des Besitzers): die Regel VERBINDET NICHTS VON SELBST. Sie schlägt vor; der Autor sagt
 * „ja, das ist eine Form" oder „nein, ein anderes Wort" — gespeichert am Werk (`wordForms`). Gezählt werden nur die
 * Formen selbst (`exactPattern`) und bestätigte Wörter.
 */

export type InflectLang = 'pl' | 'de' | 'en' | '';

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const VOWELS_PL = /[aeiouyąęó]+$/u;

/** Der Stamm eines Wortes und wie viele Buchstaben danach noch kommen dürfen. */
export function stemOf(word: string, lang: InflectLang): { stem: string; tail: number } {
  const w = word.toLowerCase();
  if (w.length <= 4) return { stem: w, tail: 2 };
  if (lang === 'en') {
    if (w.endsWith('ies')) return { stem: w.slice(0, -3), tail: 3 };
    if (w.endsWith('y')) return { stem: w.slice(0, -1), tail: 3 };
    return { stem: w.replace(/(es|s)$/u, ''), tail: 4 };
  }
  if (lang === 'de') {
    const stem = w.replace(/(en|er|es|e|n|s)$/u, '');
    return { stem: stem.length >= 4 ? stem : w, tail: 3 };
  }
  /* Polnisch — auch, wenn die Sprache unbekannt ist (dann nur ohne den Wechsel der Mitlaute). */
  let stem = w.replace(VOWELS_PL, '');
  if (stem.endsWith('ć') || stem.endsWith('ź')) stem = stem.slice(0, -1);
  if (lang === 'pl' && stem.length >= 6) stem = stem.slice(0, -1);
  if (stem.length < 4) stem = w.slice(0, 4);
  return { stem, tail: lang === 'pl' ? 6 : 3 };
}

/** Ein Stamm als Muster: Buchstaben, die wechseln dürfen, als Klasse. */
function stemPattern(stem: string, lang: InflectLang): string {
  let out = '';
  for (const ch of stem) {
    if (lang === 'pl' && (ch === 'ó' || ch === 'o')) out += '[oó]';
    else if (lang === 'pl' && (ch === 'ą' || ch === 'ę')) out += '[ąę]';
    else if (lang === 'de' && (ch === 'a' || ch === 'ä')) out += '[aä]';
    else if (lang === 'de' && (ch === 'o' || ch === 'ö')) out += '[oö]';
    else if (lang === 'de' && (ch === 'u' || ch === 'ü')) out += '[uü]';
    else out += escape(ch);
  }
  return out;
}

/** Das Muster für EINE Form (auch aus mehreren Wörtern). */
export function formSource(form: string, lang: InflectLang): string {
  const words = form.trim().split(/\s+/u).filter((x) => x !== '');
  return words.map((word) => {
    const { stem, tail } = stemOf(word, lang);
    return `${stemPattern(stem, lang)}\\p{L}{0,${tail}}`;
  }).join('\\s+');
}

/**
 * DAS MUSTER FÜR ALLE FORMEN eines Eintrags: die eigenen Formen genau (und gebeugt), als ganze Wörter, ohne Rücksicht
 * auf Gross/klein. `null`: keine Form.
 */
export function inflectedPattern(forms: readonly string[], lang: InflectLang, global = false): RegExp | null {
  const clean = [...new Set(forms.map((f) => f.trim()).filter((f) => f.length >= 3))];
  if (clean.length === 0) return null;
  const parts = clean.flatMap((f) => [escape(f.toLowerCase()), formSource(f, lang)]).sort((a, b) => b.length - a.length);
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...new Set(parts)].join('|')})(?![\\p{L}\\p{N}])`, global ? 'giu' : 'iu');
}

/**
 * 2026-12-06 — NUR DIE FORMEN SELBST (ohne Beugung): was ohne Link ZÄHLT. Die Beugung schlägt nur vor („ist
 * „anamnezie" eine Form von „anamneza"?"); verbunden wird erst, wenn der Autor es bestätigt (`wordForms` am Werk).
 */
export function exactPattern(forms: readonly string[]): RegExp | null {
  const clean = [...new Set(forms.map((f) => wordKey(f)).filter((f) => f.length >= 3))].sort((a, b) => b.length - a.length);
  if (clean.length === 0) return null;
  const parts = clean.map((f) => f.split(' ').map(escape).join('\\s+'));
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${parts.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
}

/** Ein gefundenes Wort, wie es verglichen und gespeichert wird: klein, Leerraum einfach. */
export function wordKey(word: string): string {
  return word.trim().toLowerCase().replace(/\s+/gu, ' ');
}
