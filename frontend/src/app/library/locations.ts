/**
 * 2026-10-24 — MIEJSCA W DZIELE: EIN MODELL FÜR ALLE STELLEN.
 *
 * Eine Stelle bleibt, was jemand geschrieben hat (`locator`: „s. 23", „J 21,15",
 * „nr 24", „I-II, q. 90, a. 1, ad 2", „2.0121", „§ 43", „rozdz. 3, s. 45"). Was sie
 * BEDEUTET, liest dieses Modul — für Fussnoten, Zitate, Felder mit Stelle in Nauka,
 * den Zapis des Skryptorium, JSON und die Blöcke eines Quellentexts gleich. Darum hat
 * dieselbe Stelle überall dieselbe Bedeutung, und eine Fussnote findet den Absatz eines
 * Textes, der erst später eingetragen wird.
 *
 * <b>Zwei Arten von Stellen.</b> Die STRUKTUR eines Werks (Vers, Nummer, Proposition,
 * Quaestio, Kapitel) gilt in jeder Ausgabe; die SEITE gilt nur in der einen Ausgabe,
 * deren Werk-Eintrag zitiert wird. Eine Stelle kann beides tragen („rozdz. 3, s. 45").
 *
 * <b>Welche Struktur, sagt das Werk</b> (`scheme`, sonst aus dem Rodzaj: Pismo Święte →
 * `bible`, Dokument → `numbered`, sonst `pages`). Es gibt feste Regeln für:
 * <code>
 *   pages     nur Seiten dieser Ausgabe              s. 23 · s. 23–25 · s. 23, 27 · s. xii · s. 12* · s. (7) · s. A12
 *   bible     Buch, Kapitel, Vers                    J 21,15-17 · Ps 51(50),3 · Łk 1,26–2,5
 *   numbered  nummerierte Absätze (Dokumente, Kodizes) nr 24 · nn. 24–26 · KKK 1234 · kan. 915 § 1
 *   aquinas   Teil, Quaestio, Artikel, Einwand, Antwort  I-II, q. 90, a. 1, ad 2 · I q. 2 a. 3 co.
 *   decimal   Dezimalnummern (Tractatus)              2.0121 · 4.1–4.116 · TLP 6.54
 *   sections  Paragraphen (Untersuchungen)           § 43 · §§ 1–5 · cz. II, xi
 *   outline   Gliederung eines Buches                t. 2, cz. 1, rozdz. 3, § 4, ak. 5
 *   time      Zeit in einem Nagranie (2026-10-26)    1:23 · 1:23–1:45 · 0:45; 2:10–2:30 · 1:02:03
 * </code>
 * 2026-12-31: a play and a poem have places of their own, below the levels of a book ("akt II, sc. 1, w. 12", "ks. I, w. 12", "zwr. 3");
 * they are read by `pages` and `outline`. A percentage and the position of an e-book reader ("45%", "loc. 1234") are no place of a work:
 * they stay in `rest` and are never taken for a page or a paragraph.
 *
 * Die Zeit gehört wie die Seite einer Ausgabe dem einen Nagranie, nicht dem Utwór: eine andere
 * Aufführung desselben Stücks hat andere Zeiten (`isStructural` sagt darum nein).
 * Was keine Regel liest, bleibt als `rest` erhalten — nichts geht verloren, nur
 * verknüpft wird es dann nicht.
 *
 * <b>Seiten in Serien</b> (2026-10-27): wenn ein Buch seine Teile eigens zählt, trägt die Seite die Zeichen
 * ihrer Serie, wie sie gedruckt sind — für jedes Buch und jedes Zeichen, unten bei `readPage`.
 */

import { t } from '../core/i18n';
import { bibleBooks, bookById, formatBible, parseBible, type BibleSpan, type VerseMarks } from './bible';

export type SchemeId = 'pages' | 'bible' | 'numbered' | 'aquinas' | 'decimal' | 'sections' | 'outline' | 'time';

interface SchemeDef {
  readonly id: SchemeId;
  readonly label: string;
  /** Wofür, in einem Satz, mit Beispielen — für die Auswahl und die Beschreibung des JSON. */
  readonly says: string;
  readonly examples: readonly string[];
}

/** 2026-11-09 — Name und Satz einer Regel in der Sprache der App (`librarySource.scheme.<id>`); die Beispiele sind Schreibweise. */
const scheme = (id: SchemeId, examples: readonly string[]): SchemeDef => ({
  id, examples,
  get label() { return t(`librarySource.scheme.${id}.label`); },
  get says() { return t(`librarySource.scheme.${id}.says`); }
});

export const SCHEMES: readonly SchemeDef[] = [
  scheme('pages', ['s. 23', 's. 23–25', 's. 23, 27', 's. xii', 's. 12*', "s. 45'–47'", 's. (7)', 's. A12']), // i18n-ignore — Beispiele: Schreibweise der Stellen
  scheme('bible', ['J 21,15-17', 'Ps 51(50),3', 'Łk 1,26–2,5', 'Mt 5,3-12; 6,1']), // i18n-ignore — Beispiele: Schreibweise der Stellen
  scheme('numbered', ['nr 24', 'nn. 24–26', 'KKK 1234', 'kan. 915 § 1']), // i18n-ignore — Beispiele: Schreibweise der Stellen
  scheme('aquinas', ['I, q. 2, a. 3', 'I-II, q. 90, a. 1, ad 2', 'II-II q. 23 a. 1 arg. 1', 'III q. 75 a. 1 co.']), // i18n-ignore — Beispiele: Schreibweise der Stellen
  scheme('decimal', ['2.0121', '4.1–4.116', 'TLP 6.54']), // i18n-ignore — Beispiele: Schreibweise der Stellen
  scheme('sections', ['§ 43', '§§ 1–5', 'cz. II, xi']), // i18n-ignore — Beispiele: Schreibweise der Stellen
  scheme('outline', ['t. 2, cz. 1, rozdz. 3', 'ks. II, rozdz. 4, § 2', 'rozdz. 3, ak. 5']), // i18n-ignore — Beispiele: Schreibweise der Stellen
  scheme('time', ['1:23', '1:23–1:45', '0:45; 2:10–2:30', '1:02:03']) // i18n-ignore — Beispiele: Schreibweise der Stellen
];

/** 2026-10-26 — die Regeln für Texte (Quellentexte, die Wahl am Werk); `time` gehört den Nagrania. */
export const TEXT_SCHEMES: readonly SchemeDef[] = SCHEMES.filter((s) => s.id !== 'time');

export const schemeOf = (id: string): SchemeDef => SCHEMES.find((s) => s.id === id) ?? SCHEMES[0];

/** Die Regel eines Werks: ausdrücklich gewählt, sonst aus seinem Rodzaj. */
export function workScheme(data: Readonly<Record<string, unknown>>): SchemeId {
  const set = typeof data.scheme === 'string' ? data.scheme : '';
  if (SCHEMES.some((s) => s.id === set)) return set as SchemeId;
  return data.workType === 'bible' ? 'bible' : data.workType === 'document' ? 'numbered' : data.workType === 'recording' ? 'time' : 'pages';
}

/* -- Das Modell ----------------------------------------------------------------------------- */

/**
 * Eine Position in der Struktur, von oben nach unten. `null` heisst: diese Ebene nennt die
 * Stelle nicht (nur bei `outline` mitten im Pfad — sonst ist der Pfad einfach kürzer).
 */
export type Path = readonly (number | null)[];

/** Ein Stück der Struktur, beide Enden eingeschlossen; ein kürzerer Pfad meint die ganze Einheit. */
export interface Span {
  readonly from: Path;
  readonly to: Path;
  /** 2026-12-31 — Scripture: what was typed beyond whole verses ("2a", "51(50)"). For writing only; comparing never looks at it. */
  readonly marks?: VerseMarks;
}

/** Seiten dieser Ausgabe; römische (Vorspann) liegen vor 1. */
interface PageSpan {
  readonly from: number;
  readonly to: number;
}

export interface Place {
  readonly scheme: SchemeId;
  readonly spans: readonly Span[];
  readonly pages: readonly PageSpan[];
  /** Was keine Regel las — bleibt, wird nur nicht verknüpft. */
  readonly rest: string;
}

const ROMAN: Readonly<Record<string, number>> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };

/** „xii" → 12; keine römische Zahl → 0. */
export function roman(text: string): number {
  const s = text.toLowerCase();
  if (!/^[ivxlcdm]+$/.test(s)) return 0;
  let total = 0;
  for (let i = 0; i < s.length; i += 1) {
    const v = ROMAN[s[i]!]!;
    const next = ROMAN[s[i + 1] ?? ''] ?? 0;
    total += v < next ? -v : v;
  }
  return total;
}

const ROMAN_PAGE = -10000;

/*
 * 2026-10-27 — SEITEN IN SERIEN, für jedes Buch. Eine gedruckte Seite ist eine Zahl — arabisch oder römisch —
 * mit den Zeichen ihrer Serie davor, dahinter oder darum herum, wie sie gedruckt ist: „45", „12*", „3''", „(7)",
 * „[7]", „A12", „†3", „xii", „iv*". Die SERIE ist das Muster dieser Zeichen: „#" steht für eine arabische Zahl,
 * „i" für eine römische („#*", „#''", „(#)", „A#", „†#", „i*"; „#" allein die gewöhnlichen Seiten, „i" allein die
 * römische Titelei). Eine Liste der Serien gibt es nicht — jedes Zeichen geht, ausser Leerraum, Ziffern, Trennern
 * (. , ; : und Striche), Anführungszeichen und Buchstaben HINTER der Zahl („23n" ist „23 i n.", „12a" eine Spalte).
 * Vor der Zahl dürfen Buchstaben stehen („A12"); Klammern zählen nur als Paar: „(7)" ist eine Seite, in „(s. 7)"
 * schliesst die Klammer den Satz.
 *
 * Jede Serie hat ihr eigenes ZAHLENBAND, aus ihrem Muster gerechnet (FNV-1a → 1 … 20 000, mal 100 000;
 * `AiAccess.PageValue` im Dienst rechnet dasselbe): dieselbe Zahl in zwei Serien bleibt zwei Seiten, und die
 * Zahlen bleiben gleich, wo sie gespeichert sind (`ManifestPart.pages`). Zurückgeschrieben wird über die Muster,
 * die schon gelesen wurden (`SEEN`; das Verzeichnis eines Textes nennt seine Serien, `ManifestPart.series`).
 * In welcher Reihenfolge die Serien im Buch stehen, sagt das Werk („Serie stron": je eine Beispielseite in der
 * Reihenfolge des Buches, „xii 12* 1 3'"); ohne Angabe: die römische Titelei, die gewöhnlichen, dann die anderen.
 */
const BAND = 100_000;
const BANDS = 20_000;
/** Was nie Zeichen einer Serie ist. */
const NOT_MARK = String.raw`\s\d.,;:\-–—()\[\]{}„”“«»`;
/** Zeichen vor einer arabischen Zahl (auch Buchstaben: „A12"); hinter ihr und um eine römische ohne Buchstaben. */
const BEFORE = String.raw`[^${NOT_MARK}]`;
const AFTER = String.raw`[^${NOT_MARK}\p{L}]`;
const PAGE_BODY = String.raw`(?:${BEFORE}{0,3}?\d{1,5}${AFTER}{0,3}|${AFTER}{0,3}?[ivxlcdm]+${AFTER}{0,3})`;
const ARABIC_PAGE = new RegExp(String.raw`^(${BEFORE}{0,3}?)(\d{1,5})(${AFTER}{0,3})$`, 'u');
const ROMAN_LABEL = new RegExp(String.raw`^(${AFTER}{0,3}?)([ivxlcdm]+)(${AFTER}{0,3})$`, 'iu');

/**
 * 2026-12-08 — „8”" (das schliessende typographische Anführungszeichen direkt hinter einer Seitenzahl oder einem
 * Zeichen) ist der Doppelstrich, wie „8"" und „8″": sonst las die Stelle „s. 8”" still die gewöhnliche Seite 8, und
 * eine Einlage mit „8”" fiel mit Seite 8 zusammen (Mszał). Steht ein öffnendes „ oder “ im Text, bleibt ” ein
 * Anführungszeichen („s. 12”" in einem Zitat). Der Dienst rechnet dasselbe (`AiAccess.Primes`).
 */
export const closingQuoteAsPrime = (text: string): string =>
  /[„“]/.test(text) ? text : text.replace(/(?<=[0-9ivxlcdmIVXLCDM*'’′])”/g, "''");

/** Die Zeichen, die Setzer für Strich und Doppelstrich nehmen: ’ ′ ` ´ → ', ″ " ” → ''. */
const primes = (text: string): string => closingQuoteAsPrime(text).replace(/[’′`´]/g, "'").replace(/[″"]/g, "''");
const upperAscii = (text: string): string => text.replace(/[a-z]/g, (c) => c.toUpperCase());

/** Eine gedruckte Seite: ihre Serie (das Muster ihrer Zeichen) und ihre Zahl darin. */
interface PageLabel {
  readonly key: string;
  readonly k: number;
}

/** Die Nummer des Bandes einer Serie: die gewöhnlichen 0, die römische Titelei −1, jede andere aus ihrem Muster (FNV-1a). */
export function seriesIndex(key: string): number {
  if (key === '#') return 0;
  if (key === 'i') return -1;
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return 1 + (h % BANDS);
}

/** Die Muster, die schon gelesen wurden — damit eine Zahl wieder so geschrieben wird, wie sie gedruckt war. */
const SEEN = new Map<number, string>();
function remember(page: PageLabel): PageLabel {
  const index = seriesIndex(page.key);
  if (index > 0 && !SEEN.has(index)) SEEN.set(index, page.key);
  return page;
}

/** Die Serien eines Verzeichnisses (oder eines Werks) bekanntmachen. */
export function rememberSeries(keys: Iterable<string>): void {
  for (const key of keys) if (typeof key === 'string' && key.length <= 24 && /[#i]/.test(key)) remember({ key, k: 0 });
}

/** „12*" → {„#*", 12}, „(7)" → {„(#)", 7}, „A12" → {„A#", 12}, „xii" → {„i", 12}, „iv*" → {„i*", 4}; keine Seite → null. */
export function readPage(text: string): PageLabel | null {
  let t = primes(text.trim());
  let open = '';
  let close = '';
  const wrap = /^([([])\s*(.*?)\s*([)\]])$/.exec(t);
  if (wrap !== null) {
    if ((wrap[1] === '(') !== (wrap[3] === ')')) return null;
    open = wrap[1]!;
    close = wrap[3]!;
    t = wrap[2]!;
  }
  const arabic = ARABIC_PAGE.exec(t);
  if (arabic !== null) return remember({ key: `${open}${upperAscii(arabic[1]!)}#${arabic[3]!}${close}`, k: Number(arabic[2]) });
  const r = ROMAN_LABEL.exec(t);
  if (r === null) return null;
  const k = roman(r[2]!);
  if (k <= 0) return null;
  return remember({ key: `${open}${r[1]!}i${r[3]!}${close}`, k });
}

/** Die Serie einer gedruckten Seite — `null`: keine Seite. */
export const seriesKeyOf = (label: string): string | null => readPage(label)?.key ?? null;

/** Eine Seitenzahl: arabisch, römisch (Titelei, vor 1) — mit den Zeichen ihrer Serie in deren Band. */
function pageNumber(text: string): number | null {
  const page = readPage(text);
  if (page === null) return null;
  if (page.key === 'i') return page.k <= 9_999 ? ROMAN_PAGE + page.k : null;
  return page.k < BAND ? seriesIndex(page.key) * BAND + page.k : null;
}

/** 2026-12-08 — eine gedruckte Seite (genau ein Label, nichts daneben) als Zahl; `null`: keine Seite. */
export const pageValueOf = (label: string): number | null => pageNumber(label);

/** 2026-12-08 — das Band (die Serie) einer gespeicherten Seitenzahl: −1 römische Titelei, 0 gewöhnliche, sonst der Index. */
export const pageBand = (n: number): number => (n < 0 ? -1 : Math.floor(n / BAND));

/** 2026-12-08 — die kleinste und größte Zahl eines Bandes (für alte Bereiche über mehrere Serien). */
export const bandBounds = (band: number): readonly [number, number] => (band < 0 ? [ROMAN_PAGE + 1, -1] : [band * BAND, band * BAND + BAND - 1]);

/** Zu welcher Serie eine Seite gehört (`null`: ein Muster, das hier noch niemand gelesen hat), und ihre Zahl darin. */
function pageSeriesOf(n: number): { readonly series: string | null; readonly k: number } {
  if (n < 0) return { series: 'i', k: n - ROMAN_PAGE };
  const index = Math.floor(n / BAND);
  return { series: index === 0 ? '#' : SEEN.get(index) ?? null, k: n - index * BAND };
}

const pageWord = (n: number): string => {
  const { series, k } = pageSeriesOf(n);
  if (series === null) return `${k}?`;
  return series.includes('#') ? series.replace('#', String(k)) : series.replace('i', romanOf(k));
};

/**
 * 2026-10-27 — WO EINE SEITE IM BUCH STEHT: ihre Serie in der Reihenfolge des Werks (`options.series`), sonst
 * die römische Titelei, die gewöhnlichen Seiten, dann die anderen; darin ihre Zahl. Nur zum Ordnen — gespeichert
 * wird das Band.
 */
export function pageOrdinal(n: number, options: PlaceOptions = {}): number {
  const index = n < 0 ? -1 : Math.floor(n / BAND);
  const k = n < 0 ? n - ROMAN_PAGE : n - index * BAND;
  const declared = (options.series ?? []).map(seriesIndex);
  const at = declared.indexOf(index);
  const rank = at >= 0 ? at : declared.length + (index === -1 ? 0 : index === 0 ? 1 : 1 + index);
  return rank * BAND + k;
}

/**
 * 2026-10-27 — DIE SERIEN EINES WERKS in der Reihenfolge des Buches, aus dem Feld „Serie stron": je eine
 * Beispielseite („xii 12* 1 3' (1) A1") — oder nur die Zeichen („* 1 ' ''": ein Zeichen allein steht hinter der
 * Zahl, Buchstaben davor, „()" und „[]" darum herum).
 */
export function readSeries(text: unknown): string[] {
  if (typeof text !== 'string') return [];
  const out: string[] = [];
  for (const raw of primes(text).split(/[\s,;]+/)) {
    const token = raw.trim();
    if (token === '') continue;
    const read = readPage(token);
    const key = read !== null ? read.key
      : /^[()]+$/.test(token) ? '(#)'
      : /^[[\]]+$/.test(token) ? '[#]'
      : /^\p{L}{1,3}$/u.test(token) ? `${upperAscii(token)}#`
      : readPage(`1${token}`)?.key ?? null;
    if (key !== null && !out.includes(key)) out.push(key);
  }
  rememberSeries(out);
  return out;
}

function romanOf(n: number): string {
  const table: readonly [number, string][] = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let out = '';
  for (const [v, s] of table) while (n >= v) { out += s; n -= v; }
  return out;
}

const DASH = /[–—−]/g;
const ws = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Zahlen und Bereiche: „23", „23-25", „23, 27", „23n", „23nn" (bis 999). */
function ranges(text: string, read: (t: string) => number | null): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (const raw of text.replace(DASH, '-').split(/[,;]|\s+i\s+|\s+and\s+|\s+et\s+/)) {
    const item = raw.trim().replace(/\.$/, '');
    if (item === '') continue;
    const following = /^(.+?)\s*(nn|ff|n|f)\.?$/i.exec(item);
    if (following !== null && !following[1]!.includes('-')) {
      const a = read(following[1]!);
      if (a !== null) out.push({ from: a, to: /^(nn|ff)$/i.test(following[2]!) ? a + 999 : a + 1 });
      continue;
    }
    /* „23-25n" — ein Bereich mit „n" dahinter: der Bereich gilt. */
    const [x, y] = item.replace(/(\d)\s*(?:nn|ff|n|f)\.?$/i, '$1').split('-');
    const a = read(x ?? '');
    const b = y === undefined ? a : read(y);
    if (a === null || b === null) continue;
    out.push(a <= b ? { from: a, to: b } : { from: a, to: a });
  }
  return out;
}

/* Seiten: „s. 23", „ss. 23–25", „str. 23", „p. 23", „pp. 23-25", „S. 23", „s. xii" — 2026-10-27 auch in Serien: „s. 12*", „s. 45'–47'", „s. (7)", „s. A12". */
const PAGE_TOKEN = String.raw`(?:\(\s*${PAGE_BODY}\s*\)|\[\s*${PAGE_BODY}\s*\]|${PAGE_BODY})`;
const PAGES = new RegExp(String.raw`(?:^|[\s,;(])(?:ss?|str|pp?|S)\.\s*((?:${PAGE_TOKEN}\s*(?:[-–—]\s*${PAGE_TOKEN})?\s*(?:nn?|ff?)?\.?\s*(?:,\s*|\s+i\s+)?)+)`, 'giu');

/** Ist der ganze Text eine Liste von Seiten („12*, 15*–17*")? Dann gilt er bei `pages` auch ohne „s.". */
function allPages(text: string): PageSpan[] {
  const items = text.replace(DASH, '-').split(/[,;]|\s+i\s+/).map((x) => x.trim()).filter((x) => x !== '');
  const read = ranges(text, pageNumber);
  return items.length > 0 && read.length === items.length ? read : [];
}

function takePages(text: string): { pages: PageSpan[]; rest: string } {
  const pages: PageSpan[] = [];
  const rest = text.replace(PAGES, (whole, list: string) => {
    pages.push(...ranges(list, pageNumber));
    return whole.startsWith(',') || whole.startsWith(';') ? ',' : ' ';
  });
  return { pages, rest: ws(rest).replace(/^[,;]\s*|\s*[,;]$/g, '') };
}

/* -- Die Regeln ------------------------------------------------------------------------------ */

function bibleSpans(text: string, options: PlaceOptions = {}): { spans: Span[]; rest: string } {
  const parsed = parseBible(text, options.inText === true ? { inText: true } : {});
  if (parsed.length === 0) return { spans: [], rest: text };
  return { spans: parsed.map((s) => ({ ...bibleToSpan(s), ...(s.marks === undefined ? {} : { marks: s.marks }) })), rest: '' };
}

/** Ein Stück der Schrift im Modell: [Buch (Ordnung des Kanons), Kapitel, Vers]. */
function bibleToSpan(span: BibleSpan): Span {
  const order = bookById(span.book)?.order ?? 0;
  const from = span.from.v === null ? [order, span.from.c] : [order, span.from.c, span.from.v];
  /* Ein ganzes Buch („Rdz") steht als Kapitel 1–150. */
  if (span.from.c === 1 && span.to.c >= 150 && span.from.v === null) return { from: [order], to: [order] };
  const to = span.to.v === null ? [order, span.to.c] : [order, span.to.c, span.to.v];
  return { from, to };
}

/** „nr 24", „nn. 24–26", „KKK 1234", „kan. 915 § 1", „24, 26", „pkt 3". */
function numberedSpans(text: string): { spans: Span[]; rest: string } {
  if (OF_A_PLAY.test(text)) return { spans: [], rest: text };
  const t = text.replace(DASH, '-');
  const spans: Span[] = [];
  const sub = /§\s*(\d+)(?:\s*-\s*(\d+))?/.exec(t);
  const main = t.replace(/§\s*\d+(?:\s*-\s*\d+)?/, '').replace(/^[^\d]*/, '');
  if (main.trim() === '' && sub === null) return { spans: [], rest: text };
  const list = ranges(main, (x) => (/^\d{1,6}$/.test(x.trim()) ? Number(x.trim()) : null));
  if (list.length === 0) return { spans: [], rest: text };
  if (sub !== null && list.length === 1 && list[0]!.from === list[0]!.to) {
    const n = list[0]!.from;
    spans.push({ from: [n, Number(sub[1])], to: [n, Number(sub[2] ?? sub[1])] });
  } else {
    for (const r of list) spans.push({ from: [r.from], to: [r.to] });
  }
  return { spans, rest: '' };
}

const AQ_PARTS: readonly [RegExp, number][] = [[/^(?:i-ii|ia-iiae|1-2|prima secundae)$/i, 2], [/^(?:ii-ii|iia-iiae|2-2|secunda secundae)$/i, 3], [/^(?:iii|iiia|3|tertia)$/i, 4], [/^(?:suppl\.?|supplementum)$/i, 5], [/^(?:i|ia|1|prima)$/i, 1]];

/**
 * Tomasz: [Teil, Quaestio, Artikel, Stück, Nummer]. Teil: I = 1, I-II = 2, II-II = 3,
 * III = 4, Suppl. = 5, ohne Teil 0 (Quaestiones disputatae). Stück: Einwand (arg., obj.) 1,
 * sed contra 2, Antwort (co., resp., corpus) 3, Antwort auf den Einwand (ad) 4.
 */
function aquinasSpans(text: string): { spans: Span[]; rest: string } {
  const t = ' ' + text.replace(DASH, '-').replace(/^\s*(?:STh|S\.\s*Th\.|ST|Summa(?:\s+Theologiae)?)\b\.?\s*,?/i, ' ') + ' ';
  const partMatch = /^\s*([IV]+(?:a)?(?:-[IV]+(?:ae)?)?|Suppl\.?|[123](?:-[12])?)\s*[,.]?\s/i.exec(t);
  let part = 0;
  if (partMatch !== null) part = AQ_PARTS.find(([re]) => re.test(partMatch[1]!.replace(/\.$/, '')))?.[1] ?? 0;
  const q = /\bq(?:uaestio)?\.?\s*(\d+)(?:\s*-\s*(\d+))?/i.exec(t);
  if (q === null) return { spans: [], rest: text };
  const a = /\ba(?:rt(?:iculus)?)?\.?\s*(\d+)(?:\s*-\s*(\d+))?/i.exec(t.slice(q.index + q[0].length));
  const qFrom = Number(q[1]);
  const qTo = Number(q[2] ?? q[1]);
  if (a === null) return { spans: [{ from: [part, qFrom], to: [part, qTo] }], rest: '' };
  const aFrom = Number(a[1]);
  const aTo = Number(a[2] ?? a[1]);
  const tail = t.slice(q.index + q[0].length + a.index + a[0].length);
  const ad = /\bad\s*(\d+)(?:\s*-\s*(\d+))?/i.exec(tail);
  const arg = /\b(?:arg|obj|ob)\.?\s*(\d+)(?:\s*-\s*(\d+))?/i.exec(tail);
  if (ad !== null) return { spans: [{ from: [part, qFrom, aFrom, 4, Number(ad[1])], to: [part, qFrom, aFrom, 4, Number(ad[2] ?? ad[1])] }], rest: '' };
  if (arg !== null) return { spans: [{ from: [part, qFrom, aFrom, 1, Number(arg[1])], to: [part, qFrom, aFrom, 1, Number(arg[2] ?? arg[1])] }], rest: '' };
  if (/\bsed\s+contra\b|\bs\.\s*c\./i.test(tail)) return { spans: [{ from: [part, qFrom, aFrom, 2], to: [part, qFrom, aFrom, 2] }], rest: '' };
  if (/\b(?:co|c|resp|respondeo|corpus)\b\.?/i.test(tail)) return { spans: [{ from: [part, qFrom, aFrom, 3], to: [part, qFrom, aFrom, 3] }], rest: '' };
  return { spans: [{ from: [part, qFrom, aFrom], to: [part, qTo === qFrom ? qFrom : qTo, aTo] }], rest: '' };
}

/** „2.0121" → [2, 0, 1, 2, 1]: die Zahl vor dem Punkt, dann jede Ziffer eine Ebene tiefer. */
function decimalPath(text: string): number[] | null {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(text.trim());
  if (m === null) return null;
  return [Number(m[1]), ...(m[2] ?? '').split('').map(Number)];
}

function decimalSpans(text: string): { spans: Span[]; rest: string } {
  const t = text.replace(DASH, '-').replace(/^\s*(?:TLP|Tractatus|Traktat)\b\.?\s*/i, '');
  const spans: Span[] = [];
  for (const item of t.split(/[,;]/)) {
    const [x, y] = item.split('-').map((s) => s.trim());
    const a = decimalPath(x ?? '');
    const b = y === undefined ? a : decimalPath(y);
    if (a === null || b === null) continue;
    spans.push({ from: a, to: b });
  }
  return spans.length === 0 ? { spans: [], rest: text } : { spans, rest: '' };
}

/** Untersuchungen: Teil I (die §§) = 1, Teil II (römische Abschnitte) = 2 — [Teil, Nummer]. */
function sectionsSpans(text: string): { spans: Span[]; rest: string } {
  if (OF_A_PLAY.test(text)) return { spans: [], rest: text };
  const t = text.replace(DASH, '-').replace(/^\s*(?:PU|PI|PB|Dociekania(?:\s+filozoficzne)?|Philosophische Untersuchungen)\b\.?\s*,?/i, '');
  const second = /(?:cz\.|część|Teil|part|pt\.)\s*(?:II|2)\s*,?\s*([ivxlc]+|\d+)(?:\s*-\s*([ivxlc]+|\d+))?|(?:PPF|PPI)\s*([ivxlc]+|\d+)/i.exec(t);
  if (second !== null) {
    const read = (s: string | undefined) => (s === undefined ? null : /^\d+$/.test(s) ? Number(s) : roman(s));
    const a = read(second[1] ?? second[3]);
    const b = read(second[2]) ?? a;
    if (a !== null && a > 0 && b !== null) return { spans: [{ from: [2, a], to: [2, b] }], rest: '' };
  }
  const list = ranges(t.replace(/§§?/g, '').replace(/^[^\d]*/, ''), (x) => (/^\d{1,5}$/.test(x.trim()) ? Number(x.trim()) : null));
  return list.length === 0 ? { spans: [], rest: text } : { spans: list.map((r) => ({ from: [1, r.from], to: [1, r.to] })), rest: '' };
}

/** Die Ebenen eines Buches, von oben: Tom, Część, Księga, Rozdział, Paragraf, Akapit. */
const OUTLINE_LEVELS: readonly { readonly key: string; readonly label: string; readonly words: RegExp }[] = [
  { key: 'volume', label: 't.', words: /^(?:t|tom|vol|volumen|bd|band)\.?$/i },
  { key: 'part', label: 'cz.', words: /^(?:cz|część|czesc|part|pars|teil|pt)\.?$/i },
  { key: 'book', label: 'ks.', words: /^(?:ks|księga|ksiega|lib|liber|book|buch)\.?$/i },
  { key: 'chapter', label: 'rozdz.', words: /^(?:rozdz|rozdział|rozdzial|r|cap|c|caput|ch|chap|chapter|kap|kapitel)\.?$/i },
  { key: 'section', label: '§', words: /^(?:§|sekcja|sect|sectio|section|art|artykuł|artykul)\.?$/i },
  { key: 'paragraph', label: 'ak.', words: /^(?:ak|akapit|par|para|¶|abs)\.?$/i },
  /* 2026-12-31 — plays and poems. They stand last, so that every path without them is what it was. */
  { key: 'act', label: 'akt', words: /^(?:akt|akty|act|acts|aufzug|actus)\.?$/i },
  { key: 'scene', label: 'sc.', words: /^(?:sc|scena|sceny|scene|scenes|szene|auftritt)\.?$/i },
  { key: 'stanza', label: 'zwr.', words: /^(?:zwr|zwrotka|zwrotki|strofa|strofy|stanza|strophe)\.?$/i },
  { key: 'line', label: 'w.', words: /^(?:wers|wersy|wiersz|wiersze|line|lines|zeile|zeilen)\.?$/i }
];
/** The levels of a book as they were before plays and poems: a path is at least so long. */
const BOOK_LEVELS = 6;
const LINE = OUTLINE_LEVELS.length - 1;
/** "w. 12", "ww. 12–20": a line only with its full stop ("w XIX wieku" is none). */
const lineWords = (text: string): string => text.replace(/(^|[\s,;(])ww?\.\s*(?=\d)/giu, '$1wers ');
/** Something only a play or a poem has. A document or a book in paragraphs does not read it, instead of taking the number for its own. */
const OF_A_PLAY = /(?:^|[\s,;(])(?:(?:akt|act|aufzug|sc|scena|scene|szene|zwr|zwrotka|strofa|stanza|strophe|wers|wersy|line|lines)\.?\s+(?:\d|[ivxlc]+(?![\p{L}]))|ww?\.\s*\d)/iu;
/** Percent, and the position in an e-book reader: they depend on the device and belong to no edition. */
const OF_A_DEVICE = /(?:^|[\s,;(])((?:(?:ok|ca|około|circa)\.?\s*|~\s*)?\d{1,3}(?:[.,]\d+)?\s*%|(?:kindle\s+)?(?:locs?|lok|location|lokalizacja|kindle)\.?\s*\d+(?:\s*[-–—]\s*\d+)?)/giu;
const trimLevels = (path: (number | null)[]): (number | null)[] => {
  let n = path.length;
  while (n > BOOK_LEVELS && path[n - 1] === null) n -= 1;
  return path.slice(0, n);
};

/**
 * „t. 2, cz. 1, rozdz. 3" → [2, 1, null, 3, null, null]; Ebenen ohne Angabe sind `null`, auch als Bereich am Ende.
 * 2026-10-25: Was dabei nicht gelesen wird („cz. II, xi" → „xi"), bleibt als `rest` — es fiel sonst still
 * weg, und die Stelle galt als ganz gelesen (die Erkennung des Układ zählt nur, was ganz gelesen ist).
 */
function outlineSpans(text: string): { spans: Span[]; rest: string } {
  const from: (number | null)[] = OUTLINE_LEVELS.map(() => null);
  const to: (number | null)[] = OUTLINE_LEVELS.map(() => null);
  const unread: string[] = [];
  let found = false;
  const t = lineWords(text.replace(DASH, '-').replace(/§\s*/g, '§ '));
  const tokens = t.split(/[,;]\s*|\s+(?=(?:t|tom|vol|cz|część|ks|księga|lib|rozdz|rozdział|r|cap|c|ch|chap|§|art|ak|akapit|par|¶|akt|act|aufzug|sc|scena|scene|szene|zwr|zwrotka|strofa|stanza|wers|wersy|line|lines)\.?\s)/i);
  for (const token of tokens) {
    const m = /^\s*(\S+?)\.?\s*([0-9ivxlcdm]+)(?:\s*-\s*([0-9ivxlcdm]+))?\s*$/i.exec(token);
    const level = m === null ? -1 : OUTLINE_LEVELS.findIndex((l) => l.words.test(m[1]!) || l.words.test(`${m[1]}.`));
    const read = (s: string | undefined) => (s === undefined ? null : /^\d+$/.test(s) ? Number(s) : roman(s) || null);
    const a = m === null || level < 0 ? null : read(m[2]);
    if (m === null || a === null) {
      if (token.trim() !== '') unread.push(token.trim());
      continue;
    }
    from[level] = a;
    to[level] = read(m[3]) ?? a;
    found = true;
  }
  /* „I.2.3" — eine gepunktete Gliederung ohne Wörter: Ebenen von oben, ab dem Kapitel. */
  if (!found) {
    const dotted = /^\s*([0-9ivxlcdm]+(?:\.[0-9]+){1,4})\s*$/i.exec(text);
    if (dotted !== null) {
      const bits = dotted[1]!.split('.');
      bits.forEach((b, i) => { const n = /^\d+$/.test(b) ? Number(b) : roman(b); from[3 + i] = n; to[3 + i] = n; });
      if (from.some((x) => x !== null)) return { spans: [{ from: trimLevels(from), to: trimLevels(to) }], rest: '' };
    }
  }
  if (!found) return { spans: [], rest: text };
  /* "ks. I, w. 12–20" ends in the same book: a level named once holds for both ends */
  return { spans: [{ from: trimLevels(from), to: trimLevels(to) }], rest: unread.join(', ') };
}

/* -- Zeit in einem Nagranie (2026-10-26) ------------------------------------------------------- */

/** „1:23" → 83, „1:02:03" → 3723, „83" → 83, „1:23.5" → 83.5 — Sekunden; sonst `null`. */
function secondsOfTime(text: string): number | null {
  const t = text.trim().replace(/\s*(?:s|sek)\.?$/i, '');
  const hms = /^(\d+):(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(t);
  if (hms !== null) return Number(hms[2]) < 60 && Number(hms[3]) < 60 ? Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]) : null;
  const ms = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(t);
  if (ms !== null) return Number(ms[2]) < 60 ? Number(ms[1]) * 60 + Number(ms[2]) : null;
  return /^\d+(?:\.\d+)?$/.test(t) ? Number(t) : null;
}

/** 83 → „1:23", 3723 → „1:02:03", 83.5 → „1:23.5". */
function timeWord(seconds: number): string {
  const all = Math.round(Math.max(0, seconds) * 10);
  const whole = Math.floor(all / 10);
  const tenths = all % 10;
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const sec = `${String(whole % 60).padStart(2, '0')}${tenths > 0 ? `.${tenths}` : ''}`;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** „1:23", „1:23–1:45", „0:45; 2:10–2:30" (auch mit Komma) — jedes Stück ein Bereich in Sekunden. */
function timeSpans(text: string): { spans: Span[]; rest: string } {
  const spans: Span[] = [];
  const unread: string[] = [];
  for (const piece of text.replace(DASH, '-').split(/[;,]/).map((x) => x.trim()).filter((x) => x !== '')) {
    const [a, b, more] = piece.split(/\s*-\s*/);
    const from = secondsOfTime(a ?? '');
    const to = b === undefined ? from : secondsOfTime(b);
    if (from === null || to === null || more !== undefined || to < from) { unread.push(piece); continue; }
    spans.push({ from: [from], to: [to] });
  }
  return { spans, rest: unread.join(', ') };
}

const READERS: Readonly<Record<SchemeId, ((text: string, options?: PlaceOptions) => { spans: Span[]; rest: string }) | null>> = {
  pages: null,
  bible: bibleSpans,
  numbered: numberedSpans,
  aquinas: aquinasSpans,
  decimal: decimalSpans,
  sections: sectionsSpans,
  outline: outlineSpans,
  time: timeSpans
};

/**
 * EINE STELLE LESEN — Seiten werden überall erkannt („s.", „pp."), die Struktur nach der
 * Regel des Werks. Bei `pages` ist eine nackte Zahl eine Seite („23" = „s. 23").
 */
export function parsePlace(text: string, scheme: SchemeId, options: PlaceOptions = {}): Place {
  const whole = closingQuoteAsPrime(ws(text ?? ''));
  /* 2026-12-31 — "45%" and "loc. 1234" come out first: no rule may take them for a page or a paragraph. */
  const device: string[] = [];
  const source = scheme === 'time' ? whole
    : ws(whole.replace(OF_A_DEVICE, (_all, said: string) => { device.push(said.trim()); return ' '; })).replace(/^[,;]\s*|\s*[,;]$/g, '');
  if (device.length > 0) {
    const place = source === '' ? { scheme, spans: [], pages: [], rest: '' } : parsePlace(source, scheme, options);
    return { ...place, rest: [place.rest, ...device].filter((x) => x !== '').join(', ') };
  }
  if (source === '') return { scheme, spans: [], pages: [], rest: '' };
  /*
    2026-10-25 — MEHRERE STÜCKE, durch „;" getrennt (Anfang, Mitte, Ende): „s. 45–47; 52; 58–60",
    „rozdz. 1; rozdz. 9", „I q. 2 a. 3; I q. 3 a. 1" — jedes für sich gelesen. Ein Stück, das tiefer
    beginnt als das davor, gehört in dessen Rahmen: „I q. 2 a. 3; a. 4" ist Artikel 4 derselben
    Quaestio, „I q. 2 a. 3 arg. 1; ad 1" die Antwort im selben Artikel, „t. 2, rozdz. 1; rozdz. 9"
    Kapitel 9 desselben Bandes. Die Schrift, Nummern, Paragraphen und Dezimalzahlen lesen „;" schon selbst.
    2026-10-25, nach der Prüfung: Ein Stück, das NUR tiefer geht, als das davor aufhörte, ist dieselbe
    Stelle, genauer — so standen in alten Daten Ebenen einer Stelle („cz. 1; rozdz. 2" = Teil 1, Kapitel 2;
    „I q. 2 a. 3; ad 1" = nur ad 1). Es ersetzt das Stück davor, statt als zweites daneben zu stehen (sonst
    meinte die Stelle den ganzen Teil, den ganzen Artikel). Eine nackte Zahl („rozdz. 3; 5", „I q. 2 a. 3; 4")
    steht auf der tiefsten Ebene, die das Stück davor nannte — Seiten, wenn es Seiten nannte.
  */
  if ((scheme === 'pages' || scheme === 'outline' || scheme === 'aquinas') && source.includes(';')) {
    const parts = source.split(';').map((s) => s.trim()).filter((s) => s !== '');
    if (parts.length > 1) return scheme === 'aquinas' ? aquinasPieces(parts) : outlinePieces(parts, scheme, options);
  }
  return parseOne(source, scheme, options);
}

/** Eine nackte Zahl oder ein Bereich, ohne Wort einer Ebene („5", „5–7", „IV"). */
const BARE = /^[0-9ivxlcdm]+(?:\s*[-–—]\s*[0-9ivxlcdm]+)?$/i;

/** Die tiefste Ebene, die ein Pfad nennt (-1: keine). */
function deepestOf(path: Path): number {
  for (let i = path.length - 1; i >= 0; i -= 1) if (path[i] !== null && path[i] !== undefined) return i;
  return -1;
}

/**
 * Ein Buch, Stück für Stück. Beginnt ein Stück tiefer, als das davor aufhörte („cz. 1; rozdz. 2"), ist es
 * dieselbe Stelle, genauer: es ersetzt das Stück davor. Daneben oder höher („rozdz. 1; rozdz. 9",
 * „rozdz. 3, § 2; § 4") steht es daneben und behält die Ebenen darüber vom Stück davor.
 */
function outlinePieces(parts: readonly string[], scheme: SchemeId, options: PlaceOptions): Place {
  const spans: Span[] = [];
  const pages: PageSpan[] = [];
  const rest: string[] = [];
  let pagesBefore = false;
  for (const raw of parts) {
    const last = spans[spans.length - 1];
    const level = last === undefined ? -1 : deepestOf(last.from);
    /* Eine nackte Zahl (bei `pages` ist sie ohnehin eine Seite): auf der tiefsten Ebene des Stücks davor. */
    const text = scheme !== 'outline' || !BARE.test(raw) ? raw
      : pagesBefore ? `s. ${raw}` : level >= 0 ? `${OUTLINE_LEVELS[level]!.label} ${raw}` : raw;
    const place = parseOne(text, scheme, options);
    pagesBefore = place.pages.length > 0;
    pages.push(...place.pages);
    if (place.rest !== '') rest.push(place.rest);
    const span = place.spans.length === 1 ? place.spans[0]! : undefined;
    if (span === undefined || last === undefined) {
      spans.push(...place.spans);
      continue;
    }
    const top = span.from.findIndex((x) => x !== null);
    if (top > level) {
      spans[spans.length - 1] = { from: last.from.map((x, i) => span.from[i] ?? x), to: last.to.map((x, i) => span.to[i] ?? x) };
    } else {
      const fill = (path: Path): Path => path.map((x, i) => (i < top && x === null ? last.to[i] ?? null : x));
      spans.push({ from: fill(span.from), to: fill(span.to) });
    }
  }
  return { scheme, spans, pages, rest: rest.join('; ') };
}

/* Tomasz: woran ein Stück seine Ebene zeigt — Quaestio, Artikel, ein Stück des Artikels (wie `aquinasSpans` sie liest). */
const AQ_Q = /\bq(?:uaestio)?\.?\s*\d+(?:\s*-\s*\d+)?/i;
const AQ_A = /\ba(?:rt(?:iculus)?)?\.?\s*\d+(?:\s*-\s*\d+)?/i;
const AQ_PIECE = /\bad\s*\d|\b(?:arg|obj|ob)\.?\s*\d|\bsed\s+contra\b|\b(?:co|c|resp|respondeo|corpus)\b/i;

/**
 * 2026-10-25: „s. c." am Ende einer Stelle Tomasz' (oder vor einem Trenner) heisst sed contra, nicht die
 * römische Seite c — die Seiten nahmen es bisher weg, bevor `aquinasSpans` es lesen konnte.
 */
const sedContra = (text: string): string => text.replace(/(^|[\s,;(])s\.\s*c\.?(?=\s*(?:[,;)]|$))/gi, '$1sed contra');

/** Womit eine nackte Zahl nach diesem Pfad weiterzählt: q., a., arg., ad — nach co. und sed contra nichts. */
function aquinasWord(path: Path): string {
  if (path.length === 2) return 'q.';
  if (path.length === 3) return 'a.';
  return path.length === 5 ? (path[3] === 1 ? 'arg.' : path[3] === 4 ? 'ad' : '') : '';
}

/**
 * Tomasz, Stück für Stück. Die Seiten kommen zuerst heraus: sie sind kein Rahmen und wandern in kein
 * anderes Stück. Was bleibt, steht im Rahmen des Stücks davor (Teil, Quaestio, Artikel), soweit es ihn
 * nicht selbst nennt — aber nur, wenn es eine Ebene Tomasz' nennt; sonst bliebe allein der Rahmen,
 * also der ganze Artikel („…arg. 1; s. 45"). Geht es nur tiefer, als das Stück davor aufhörte
 * („I q. 2; a. 3", „I q. 2 a. 3; ad 1"), ersetzt es dieses; daneben („a. 3; a. 4", „arg. 1; ad 1") bleiben beide.
 */
function aquinasPieces(parts: readonly string[]): Place {
  const spans: Span[] = [];
  const pages: PageSpan[] = [];
  const rest: string[] = [];
  let head = '';
  let upToQ = '';
  let upToA = '';
  let pagesBefore = false;
  for (const raw of parts) {
    const last = spans[spans.length - 1];
    let text = raw.replace(DASH, '-');
    if (/^\d+(?:\s*-\s*\d+)?$/.test(text)) {
      const word = pagesBefore ? 's.' : last === undefined ? '' : aquinasWord(last.from);
      if (word !== '') text = `${word} ${text}`;
    }
    const taken = takePages(AQ_Q.test(text) || upToQ !== '' ? sedContra(text) : text);
    pages.push(...taken.pages);
    pagesBefore = taken.pages.length > 0;
    const piece = taken.rest;
    if (piece === '') continue;
    const own = AQ_Q.exec(piece);
    const article = AQ_A.test(piece);
    if (own === null && !article && !AQ_PIECE.test(piece)) {
      rest.push(piece);
      continue;
    }
    /* Die Ebene, auf der das Stück beginnt: 0 Teil (oder etwas vor der Quaestio), 1 Quaestio, 2 Artikel, 3 Stück des Artikels. */
    const top = own !== null ? (piece.slice(0, own.index).trim() === '' ? 1 : 0) : article ? 2 : 3;
    const frame = top === 1 ? head : top === 2 ? upToQ : top === 3 ? upToA || upToQ : '';
    const full = frame === '' ? piece : `${frame} ${piece}`;
    const read = aquinasSpans(full);
    const q = AQ_Q.exec(full);
    if (read.spans.length === 0 || q === null) {
      rest.push(piece);
      continue;
    }
    head = full.slice(0, q.index).trim();
    upToQ = full.slice(0, q.index + q[0].length);
    const a = AQ_A.exec(full.slice(upToQ.length));
    upToA = a === null ? '' : full.slice(0, upToQ.length + a.index + a[0].length);
    /* Die tiefste Ebene des Stücks davor: [Teil, Quaestio] 1, [… Artikel] 2, [… Stück (, Nummer)] 3. */
    if (last !== undefined && top > Math.min(last.from.length, 4) - 1) spans.splice(spans.length - 1, 1, ...read.spans);
    else spans.push(...read.spans);
  }
  return { scheme: 'aquinas', spans, pages, rest: rest.join('; ') };
}

function parseOne(source: string, scheme: SchemeId, options: PlaceOptions): Place {
  const { pages, rest } = takePages(scheme === 'aquinas' && AQ_Q.test(source) ? sedContra(source) : source);
  if (scheme === 'pages') {
    if (pages.length === 0) {
      const bare = allPages(rest);
      if (bare.length > 0) return { scheme, spans: [], pages: bare, rest: '' };
    }
    /* Auch ein Buch mit Seiten hat oft Kapitel: „rozdz. 3, s. 45" bleibt lesbar. */
    const outline = rest === '' ? { spans: [], rest: '' } : outlineSpans(rest);
    /* "s. 45, w. 12": the twelfth line of that page, not of the work — it stays beside the page and is not compared. */
    if (pages.length > 0 && outline.spans.length === 1 && deepestOf(outline.spans[0]!.from) === LINE && outline.spans[0]!.from.every((x, i) => x === null || i === LINE))
      return { scheme, spans: [], pages, rest };
    return { scheme, spans: outline.spans, pages, rest: outline.rest };
  }
  const read = READERS[scheme]!;
  const structural = rest === '' ? { spans: [], rest: '' } : read(rest, options);
  const spans = scheme === 'bible' && options.psalms === 'greek' ? structural.spans.map(hebrewPsalms) : structural.spans;
  return { scheme, spans, pages, rest: structural.rest };
}

export interface PlaceOptions {
  /**
   * Die Zählung der Psalmen eines Werks: `hebrew` (Biblia Tysiąclecia und die meisten
   * heutigen Übersetzungen — die Vorgabe) oder `greek` (Septuaginta, Vulgata, Nova Vulgata).
   * Gespeichert und verglichen wird immer hebräisch; so liegen Ausgaben nebeneinander.
   */
  readonly psalms?: 'hebrew' | 'greek';
  /** 2026-10-27 — die Serien der Seiten in der Reihenfolge des Buches (`readSeries`: Muster wie „#*", „i", „A#"): nur zum Ordnen. */
  readonly series?: readonly string[];
  /** 2026-12-31 — the place stands at a block of a text (nobody asked for it): "Jud 1" can be the heading of the only chapter. */
  readonly inText?: boolean;
}

const PSALMS_ORDER = 23;

/**
 * Griechische (Vulgata-)Zählung der Psalmen → hebräische: Ps 9 = Ps 9–10, Ps 10–112 = Ps 11–113,
 * Ps 113 = Ps 114–115, Ps 114–115 = Ps 116, Ps 116–145 = Ps 117–146, Ps 146–147 = Ps 147.
 * Die Verse der geteilten Psalmen nach den üblichen Grenzen (9,22 → 10,1; 113,9 → 115,1;
 * 115,1 → 116,10; 147,1 → 147,12).
 */
function greekToHebrewPsalm(c: number, v: number | null): { c: number; v: number | null } {
  if (c <= 8 || c >= 148) return { c, v };
  if (c === 9) return v !== null && v >= 22 ? { c: 10, v: v - 21 } : { c: 9, v };
  if (c <= 112) return { c: c + 1, v };
  if (c === 113) return v !== null && v >= 9 ? { c: 115, v: v - 8 } : { c: 114, v };
  if (c === 114) return { c: 116, v };
  if (c === 115) return { c: 116, v: v === null ? null : v + 9 };
  if (c <= 145) return { c: c + 1, v };
  if (c === 146) return { c: 147, v };
  return { c: 147, v: v === null ? null : v + 11 };
}

/** The way back, for one verse. `null`: a whole psalm that is divided or joined there, so no single number says exactly the same. */
export function hebrewToGreekPsalm(c: number, v: number | null): { c: number; v: number | null } | null {
  if (c <= 8 || c >= 148) return { c, v };
  if (![9, 10, 114, 115, 116, 147].includes(c)) return { c: c - 1, v };
  if (v === null) return null;
  if (c === 9) return v <= 21 ? { c: 9, v } : null;
  if (c === 10) return { c: 9, v: v + 21 };
  if (c === 114) return v <= 8 ? { c: 113, v } : null;
  if (c === 115) return { c: 113, v: v + 8 };
  if (c === 116) return v <= 9 ? { c: 114, v } : { c: 115, v: v - 9 };
  return v <= 11 ? { c: 146, v } : { c: 147, v: v - 11 };
}

/** The same place as a Bible with the Greek counting prints it (the reading is always Hebrew). `null`: no single number there says exactly the same. */
export function greekPlace(place: Place): Place | null {
  const spans = place.spans.map((s): Span | null => {
    if (s.from[0] !== PSALMS_ORDER || typeof s.from[1] !== 'number' || typeof s.to[1] !== 'number') return s;
    const from = hebrewToGreekPsalm(s.from[1], s.from[2] ?? null), to = hebrewToGreekPsalm(s.to[1], s.to[2] ?? null);
    if (from === null || to === null) return null;
    const { other: _, otherTo: __, ...marks } = s.marks ?? {}, path = (p: Path, at: { c: number; v: number | null }): Path => (p.length > 2 ? [p[0]!, at.c, at.v] : [p[0]!, at.c]);
    return { from: path(s.from, from), to: path(s.to, to), ...(Object.keys(marks).length === 0 ? {} : { marks }) };
  });
  return spans.includes(null) ? null : { ...place, spans: spans as Span[] };
}

function hebrewPsalms(span: Span): Span {
  if (span.from[0] !== PSALMS_ORDER) return span;
  const map = (p: Path): Path => {
    if (p.length < 2 || p[1] === null) return p;
    const { c, v } = greekToHebrewPsalm(p[1]!, p.length > 2 ? p[2] ?? null : null);
    return p.length > 2 ? [p[0]!, c, v] : [p[0]!, c];
  };
  const from = map(span.from), to = map(span.to);
  /* "Ps 50(51),3" of a Greek numbering: the two numbers change places with the reading */
  const { other, otherTo, ...marks } = span.marks ?? {};
  const said = { ...marks, ...(other !== undefined && other === String(from[1]) ? { other: String(span.from[1]) } : {}), ...(otherTo !== undefined && otherTo === String(to[1]) ? { otherTo: String(span.to[1]) } : {}) };
  return { from, to, ...(Object.keys(said).length === 0 ? {} : { marks: said }) };
}

/* -- Vergleichen ----------------------------------------------------------------------------- */

const LOW = -Infinity;
const HIGH = Infinity;

function compare(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

const DEPTH = 10;
const lowOf = (p: Path): number[] => Array.from({ length: Math.max(DEPTH, p.length) }, (_, i) => p[i] ?? LOW);
const highOf = (p: Path): number[] => Array.from({ length: Math.max(DEPTH, p.length) }, (_, i) => p[i] ?? HIGH);

/** Hat eines der vier Enden eine Lücke (eine Ebene ohne Angabe mitten im Pfad)? Dann wird Ebene für Ebene verglichen. */
const hasGaps = (a: Span, b: Span): boolean =>
  [a.from, a.to, b.from, b.to].some((p) => p.slice(0, -1).includes(null) || (p.includes(null) && p.some((x) => x !== null)));

/** Die Ebenen, die ein Stück nennt (Anfang oder Ende). */
const shapeOf = (s: Span): number[] => {
  const out: number[] = [];
  for (let i = 0; i < Math.max(s.from.length, s.to.length); i += 1) if ((s.from[i] ?? null) !== null || (s.to[i] ?? null) !== null) out.push(i);
  return out;
};

/**
 * 2026-12-08 — ZWEI ZWEIGE DER GLIEDERUNG? Bei `outline` zählt die Art der Ebene, nicht nur die Zahl:
 * „ks. 1, § 1, ak. 1–2" und „cz. 1, rozdz. 1, ak. 1–8" sind verschiedene Stellen, obwohl „ak. 1" in beiden steht.
 * Fehlen darf eine Ebene oben (der Band nicht genannt) oder unten (feiner); fehlt einem Stück eine Ebene
 * MITTEN zwischen seinen eigenen Ebenen, die das andere nennt, ist es ein anderer Zweig. Teilen zwei Stücke
 * keine einzige Ebene („cz. 1" und „ks. 1"), lässt sich nichts gleichsetzen — auch dann getrennt.
 * Nennt das eine Stück nur Ebenen des anderen, bleibt es beim Vergleich Ebene für Ebene.
 */
function otherBranch(a: Span, b: Span): boolean {
  const sa = shapeOf(a), sb = shapeOf(b);
  if (sa.length === 0 || sb.length === 0) return false;
  if (sa.every((i) => sb.includes(i)) || sb.every((i) => sa.includes(i))) return false;
  if (!sa.some((i) => sb.includes(i))) return true;
  const skips = (own: number[], other: number[]) => other.some((i) => !own.includes(i) && i > own[0]! && i < own[own.length - 1]!);
  return skips(sa, sb) || skips(sb, sa);
}

/**
 * 2026-12-08 — Nennen alle vier Enden dieselben Ebenen („ks. 1, § 1, ak. 3" bis „ks. 1, § 3, ak. 4"), ist ein Stück ein
 * Bereich in der Ordnung des Werks: von § 1 ak. 3 bis § 3 ak. 4 — nicht „§ 1–3 und zugleich ak. 3–4". Dann die genannten
 * Zahlen der Reihe nach verglichen ([a.from, a.to, b.from, b.to]); sonst `null`.
 */
function sameShape(a: Span, b: Span): number[][] | null {
  const ends = [a.from, a.to, b.from, b.to];
  const len = Math.max(...ends.map((p) => p.length));
  const pattern = (p: Path) => Array.from({ length: len }, (_, i) => ((p[i] ?? null) === null ? '0' : '1')).join('');
  const first = pattern(ends[0]!);
  if (!first.includes('1') || ends.some((p) => pattern(p) !== first)) return null;
  return ends.map((p) => p.filter((x): x is number => x !== null));
}

/**
 * BERÜHREN SICH ZWEI STÜCKE? Bei Pfaden ohne Lücke: als Bereiche in der Ordnung des Werks
 * (ein kürzerer Pfad umfasst alles darunter). Bei `outline` (Ebenen dürfen fehlen): Ebene
 * für Ebene, wo beide eine Angabe haben.
 */
export function overlap(a: Span, b: Span): boolean {
  if (hasGaps(a, b)) {
    if (otherBranch(a, b)) return false;
    const c = sameShape(a, b);
    if (c !== null) return compare(c[0], c[3]) <= 0 && compare(c[2], c[1]) <= 0;
    for (let i = 0; i < Math.max(a.from.length, b.from.length); i += 1) {
      const af = a.from[i] ?? null, at = a.to[i] ?? af, bf = b.from[i] ?? null, bt = b.to[i] ?? bf;
      if (af === null || bf === null || at === null || bt === null) continue;
      if (af > bt || bf > at) return false;
    }
    return true;
  }
  return compare(lowOf(a.from), highOf(b.to)) <= 0 && compare(lowOf(b.from), highOf(a.to)) <= 0;
}

/** Umfasst `a` ganz `b`? (Das Kapitel umfasst den Vers, der Vers nicht das Kapitel.) */
export function contains(a: Span, b: Span): boolean {
  if (hasGaps(a, b)) {
    if (otherBranch(a, b)) return false;
    const c = sameShape(a, b);
    if (c !== null) return compare(c[0], c[2]) <= 0 && compare(c[3], c[1]) <= 0;
    for (let i = 0; i < Math.max(a.from.length, b.from.length); i += 1) {
      const af = a.from[i] ?? null, at = a.to[i] ?? af, bf = b.from[i] ?? null, bt = b.to[i] ?? bf;
      if (af === null || at === null) continue;
      if (bf === null || bt === null || bf < af || bt > at) return false;
    }
    return true;
  }
  return compare(lowOf(a.from), lowOf(b.from)) <= 0 && compare(highOf(b.to), highOf(a.to)) <= 0;
}

export const pagesOverlap = (a: PageSpan, b: PageSpan): boolean => a.from <= b.to && b.from <= a.to;

/** Ein Schlüssel zum Ordnen nach der Struktur, dann nach Seiten (2026-10-27: in der Reihenfolge der Serien); Unlesbares ans Ende. */
export function placeSortKey(place: Place, options: PlaceOptions = {}): string {
  const pad = (n: number | null) => (n === null ? '000000' : String(Math.max(0, n + 20000)).padStart(6, '0'));
  if (place.spans.length > 0) return place.spans[0]!.from.map(pad).join('.');
  if (place.pages.length > 0) return `p.${String(pageOrdinal(place.pages[0]!.from, options) + 20000).padStart(12, '0')}`;
  return `~${place.rest.toLowerCase()}`;
}

/** Die Zählung, in der die Stellen eines Werks geschrieben sind (Pismo Święte: `psalms`; 2026-10-27: die Serien der Seiten). */
export const workOptions = (work: Readonly<Record<string, unknown>> | undefined): PlaceOptions => {
  const series = readSeries(work?.pageSeries);
  return { ...(work?.psalms === 'greek' ? { psalms: 'greek' as const } : {}), ...(series.length > 0 ? { series } : {}) };
};

/** Eine Stelle, gelesen nach der Regel ihres Werks (ohne Werk: Seiten). */
const workPlace = (locator: string, work: Readonly<Record<string, unknown>> | undefined): Place =>
  parsePlace(locator, work === undefined ? 'pages' : workScheme(work), workOptions(work));

/** Eine Stelle zum Ordnen nach der Regel ihres Werks — Seiten als Zahlen, die Schrift nach dem Kanon, Quaestionen nach Teil und Artikel. */
export const workLocatorKey = (locator: string, work: Readonly<Record<string, unknown>> | undefined): string =>
  locator.trim() === '' ? '' : placeSortKey(workPlace(locator, work), workOptions(work));

/* -- Schreiben ------------------------------------------------------------------------------- */

const AQ_PART_WORD = ['', 'I', 'I-II', 'II-II', 'III', 'Suppl.'];
const AQ_SUB = ['', 'arg.', 'sed contra', 'co.', 'ad'];

function writeSpan(span: Span, scheme: SchemeId): string {
  const f = span.from;
  const t = span.to;
  const same = f.length === t.length && f.every((x, i) => x === t[i]);
  switch (scheme) {
    case 'numbered': {
      const main = f[0] === t[0] ? `nr ${f[0]}` : `nn. ${f[0]}–${t[0]}`;
      return f.length > 1 ? `${main} § ${f[1]}${t[1] !== f[1] ? `–${t[1]}` : ''}` : main;
    }
    case 'aquinas': {
      const bits = [AQ_PART_WORD[f[0] ?? 0] ?? '', `q. ${f[1]}${!same && t.length === 2 && t[1] !== f[1] ? `–${t[1]}` : ''}`];
      if (f.length > 2) bits.push(`a. ${f[2]}${!same && f.length === 3 && t[2] !== f[2] ? `–${t[2]}` : ''}`);
      if (f.length > 3) bits.push(f[3] === 1 || f[3] === 4 ? `${AQ_SUB[f[3]!]} ${f[4]}${t[4] !== f[4] ? `–${t[4]}` : ''}` : AQ_SUB[f[3]!] ?? '');
      return bits.filter((b) => b !== '').join(', ');
    }
    case 'decimal': {
      const word = (p: Path) => `${p[0]}${p.length > 1 ? `.${p.slice(1).join('')}` : ''}`;
      return same ? word(f) : `${word(f)}–${word(t)}`;
    }
    case 'time':
      return same || f[0] === t[0] ? timeWord(f[0] ?? 0) : `${timeWord(f[0] ?? 0)}–${timeWord(t[0] ?? 0)}`;
    case 'sections':
      if (f[0] === 2) return `cz. II, ${romanOf(f[1] ?? 0)}${t[1] !== f[1] ? `–${romanOf(t[1] ?? 0)}` : ''}`;
      return f[1] === t[1] ? `§ ${f[1]}` : `§§ ${f[1]}–${t[1]}`;
    case 'outline':
    case 'pages':
      /* Bei `pages` die Kapitel eines Buches mit Seiten („rozdz. 3, s. 45") — wie in der Gliederung. */
      return OUTLINE_LEVELS.map((l, i) => (f[i] === null || f[i] === undefined ? '' : `${l.label} ${f[i]}${t[i] !== f[i] && t[i] !== null ? `–${t[i]}` : ''}`)).filter((x) => x !== '').join(', ');
    default:
      return '';
  }
}

/**
 * Eine Stelle, einheitlich geschrieben: „J 21,15-17", „nr 24–26", „I-II, q. 90, a. 1, ad 2", „rozdz. 3, s. 45".
 * 2026-12-31 — `plain`: Scripture in whole verses, without the letters and second numbers somebody typed — for whatever compares written places.
 */
export function formatPlace(place: Place, original = '', plain = false): string {
  if (place.spans.length === 0 && place.pages.length === 0) return original || place.rest;
  const parts: string[] = [];
  if (place.spans.length > 0) {
    if (place.scheme === 'bible') parts.push(formatBible(place.spans.map((s) => spanToBible(s, plain)).filter((s): s is BibleSpan => s !== null)));
    else parts.push(place.spans.map((s) => writeSpan(s, place.scheme)).join('; '));
  }
  /* 2026-10-25 — was keine Regel las, vor den Seiten (hinter „s. 45" läse man ein „xi" wieder als Seite); übrige Satzzeichen („)") nicht. */
  const rest = /[\p{L}\p{N}]/u.test(place.rest) ? place.rest : '';
  /* a line of the page, a percentage: they follow the page they belong to and read like none */
  const after = place.pages.length > 0 && (/^(?:wers|ww?\.)\s*\d/iu.test(rest) || new RegExp(`^(?:${OF_A_DEVICE.source})$`, 'iu').test(rest));
  if (rest !== '' && !after) parts.push(rest);
  if (place.pages.length > 0) parts.push(`s. ${place.pages.map((p) => (p.from === p.to ? pageWord(p.from) : `${pageWord(p.from)}–${pageWord(p.to)}`)).join(', ')}`);
  if (after) parts.push(rest);
  return parts.join(', ');
}

/** Zurück in die Schreibweise der Schrift (für `formatBible`). */
function spanToBible(span: Span, plain: boolean): BibleSpan | null {
  const book = bibleBooks().find((b) => b.order === span.from[0]);
  if (book === undefined) return null;
  if (span.from.length === 1) return { book: book.id, from: { c: 1, v: null }, to: { c: 150, v: null } };
  return {
    book: book.id,
    from: { c: span.from[1] ?? 1, v: span.from[2] ?? null },
    to: { c: span.to[1] ?? span.from[1] ?? 1, v: span.to.length > 2 ? span.to[2] ?? null : null },
    /* how a book with one chapter was written stays also in the plain form: written places are compared as they stand */
    ...(span.marks === undefined ? {} : plain ? (span.marks.short === true ? { marks: { short: true as const } } : {}) : { marks: span.marks })
  };
}

/** Did somebody ask for a part of a verse? A text is divided into whole verses, so whole verses are shown, and it is said. */
export const partOfVerse = (place: Place): boolean => place.spans.some((s) => s.marks?.a !== undefined || s.marks?.b !== undefined);

/** Gilt die Stelle in jeder Ausgabe (Struktur) oder nur in dieser (Seiten; 2026-10-26: die Zeit eines Nagrania)? */
export const isStructural = (place: Place): boolean => place.spans.length > 0 && place.scheme !== 'time';
