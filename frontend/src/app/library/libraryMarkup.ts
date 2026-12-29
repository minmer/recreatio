/**
 * DER ZAPIS EINES TEXTES (0064) — so einfach, dass man ihn tippt, ohne
 * nachzudenken, und so genau, dass jede Quelle ihren Platz findet.
 *
 * <code>
 *   ## Überschrift            (# oder ## — Zwischentitel, ### — kleiner)
 *   Absatz; eine einfache Zeilenwende bleibt eine Zeilenwende (Psalmen, Lieder).
 *   **fett**  *kursiv*  [Link](https://…)
 *   [@ratzinger2007, s. 23]   eine Quelle, mit Stelle — wird zur Fussnote
 *   [@bt, J 6,35; @ratzinger2007]   mehrere in einer Fussnote
 *   [[Kock|map:51.64,22.44]]  2026-12-26: ein Ort, den man antippt — die Karte geht dort auf (auch `map:@eintrag`; `placeLink.ts`)
 *   ^[eine eigene Fussnote]   ohne Quelle
 *   ![@zitat-schlüssel]       ein Zitat aus der Bibliothek als Block, mit Herkunft
 *   > eingerücktes Zitat
 *   - Punkt   ·   1. Punkt
 *   ---                        Trennlinie
 *   $x^2$   $$\int_0^1 f$$     2026-11-01: ein Wzór (LaTeX) im Satz, für sich
 *   | a | b |                  2026-11-16: eine Tabelle (Zeilen mit „|"; eine zweite Zeile „|---|" macht die erste zum Kopf)
 *   ```chart … ```             2026-11-16: eine Grafik (chart, plot, diagram, tree, timeline — `visual.ts`); ein anderer
 *                              Zaun (```python) ist Code
 * </code>
 *
 * Die Verweise sind die von Pandoc (`[@schlüssel, Stelle]`) — wer seinen
 * Text einmal mit anderen Werkzeugen weiterbearbeitet, muss sie nicht
 * umschreiben. Ein `\` vor einem Zeichen nimmt ihm seine Bedeutung.
 *
 * Hier wird nur gelesen; gezeichnet wird in `LibraryText.tsx`, formatiert in
 * `libraryCite.ts`. So lässt sich der Zapis ohne Browser prüfen.
 */

import { texPlain } from '../core/tex';
import {
  citeItems, closing, isTextColor, KEY, parseInline, splitMark, TOKEN_ONLY, walkInline, type Inline
} from './inlineMarkup';

/* What reads the inside of a line lives in its own file; whoever reads blocks finds it here as before. */
export { inlineWords, isTextColor, parseInline, safeHref, TEXT_COLORS, unreadable, walkInline, type CiteItem, type Inline } from './inlineMarkup';
import { visualKindOf, visualPlain } from './visual';
import { readPlaceTarget, splitPlace, type PlaceFault } from './placeLink';

/**
 * 2026-12-23 — ATTRIBUTES IN BRACES (`scriptorium/sermons/strands.ts`): a heading may end with `{strand=slowa-mszy}`, a paragraph
 * may begin with `{point=z3}` (the plan point it belongs to — the Artykuł view). They are never shown as words; the drawing keeps
 * them as `data-*` attributes. Same syntax as `headingAttrs` / `leadingAttrs` there (repeated here: the library cannot import the
 * Scriptorium; `app-sermon-archive-check.mjs` compares both).
 */
export type MarkupAttrs = Readonly<Record<string, string>>;

export type Block =
  | { readonly t: 'p'; readonly c: readonly Inline[]; readonly attrs?: MarkupAttrs }
  | { readonly t: 'h'; readonly level: 2 | 3 | 4; readonly c: readonly Inline[]; readonly attrs?: MarkupAttrs }
  | { readonly t: 'quote'; readonly c: readonly Block[] }
  /** `start` (2026-12-06): the written number of the first item of a numbered list when it is not 1 (`<ol start>`). */
  | { readonly t: 'list'; readonly ordered: boolean; readonly items: readonly (readonly Inline[])[]; readonly start?: number }
  | { readonly t: 'embed'; readonly key: string; readonly locator: string }
  | { readonly t: 'hr' }
  /** 2026-11-05 (Prompt 23, D10) — zum Aufklappen (ein langer Beweis): `::: details Beweisidee` … `:::`. */
  | { readonly t: 'details'; readonly summary: readonly Inline[]; readonly c: readonly Block[] }
  /**
   * 2026-12-23 — AN OMITTED PASSAGE: `::: pominięte {źródło="@klucz" powód="prawa autorskie"}` … `:::` (also `omitted` /
   * `ausgelassen`, `source` / `quelle`, `reason` / `grund`). Inside stands what was left out in a few words („Tekst piosenki o
   * ciszy", or only the reference of a Bible text in a copyrighted translation) — never the text itself. `source`: a key or id of
   * the entry it comes from; `sourceText`: a source named in words. Drawn the same everywhere, printed in LaTeX, counted by checks.
   */
  /* 2026-12-25 (Circles) — `miejsce="piosenka"` (also `place` / `ort`): a NAMED open place, unique in its text; a narrower circle
   * fills it (`additions.ts`). Without a name it is an omission as before. */
  | { readonly t: 'omitted'; readonly source: string; readonly sourceText: string; readonly reason: string; readonly place: string; readonly c: readonly Block[] }
  /**
   * 2026-11-16 — ein umzäunter Block: `lang` nach den Backticks, `info` der Rest der Zeile, `body` unverändert. Eine Grafik
   * (`visual.ts`: chart, plot, diagram, tree, timeline, auch ihre polnischen Namen) oder Code.
   */
  | { readonly t: 'fence'; readonly lang: string; readonly info: string; readonly body: string }
  /** 2026-11-16 — eine Tabelle: Kopf (wenn die zweite Zeile „|---|" ist), Zeilen, Ausrichtung je Spalte. */
  | { readonly t: 'table'; readonly head: readonly (readonly Inline[])[] | null; readonly rows: readonly (readonly (readonly Inline[])[])[]; readonly align: readonly ('left' | 'center' | 'right' | null)[] };

const EMBED = new RegExp(`^!\\[@(${KEY})(?:\\s*,\\s*([^\\]]*))?\\]\\s*$`);


/* -- Blöcke ------------------------------------------------------------------------------- */

const LIST_ITEM = /^(\s*)([-*•]|\d+[.)])\s+(.*)$/;
const FENCE = /^(`{3,}|~{3,})\s*([^\s`~]*)\s*(.*)$/;
/** `|---|:-:|--:|` — auch kurz (`:-:`); `| - |` allein ist keine Trennzeile. */
const TABLE_RULE = { test: (line: string): boolean => /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(line) && /--|:-|-:/.test(line) };
/**
 * Die Zellen einer Zeile. Kein Trenner ist ein Strich in `[[Wort|@…]]`, in einem Wzór (`$|x|$`) und nach `\` (`\|`).
 */
function tableCells(line: string): string[] {
  const s = line.trim().replace(/^\|/, '');
  const cells: string[] = [];
  let cell = '';
  let link = 0;
  let math = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (c === '\\' && s[i + 1] === '|') { cell += '|'; i += 1; continue; }
    if (c === '\\' && i + 1 < s.length) { cell += c + s[i + 1]; i += 1; continue; }
    if (c === '[' && s[i + 1] === '[') { link += 1; cell += '[['; i += 1; continue; }
    if (c === ']' && s[i + 1] === ']' && link > 0) { link -= 1; cell += ']]'; i += 1; continue; }
    if (c === '$') math = !math;
    if (c === '|' && link === 0 && !math) { cells.push(cell.trim()); cell = ''; continue; }
    cell += c;
  }
  if (cell.trim() !== '' || cells.length === 0) cells.push(cell.trim());
  return cells;
}

/** 2026-11-16 — Zeilen mit „|" als Tabelle (mindestens zwei; eine zweite Zeile „|---|" macht die erste zum Kopf). */
function tableOf(lines: readonly string[]): Block {
  const ruled = lines.length >= 2 && TABLE_RULE.test(lines[1]);
  const align = ruled
    ? tableCells(lines[1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : null))
    : [];
  const body = (ruled ? lines.slice(2) : lines).filter((l) => !TABLE_RULE.test(l));
  return { t: 'table', head: ruled ? tableCells(lines[0]).map(parseInline) : null, rows: body.map((l) => tableCells(l).map(parseInline)), align };
}

/**
 * 2026-12-06 — FUSSNOTEN WIE IN MARKDOWN: „[^1]" im Text und eine Zeile „[^1]: …" (gewöhnlich am Ende) werden zur Fussnote an der
 * Stelle (wie „^[…]"); die Zeile der Erklärung fällt weg. Über mehrere Texte zugleich (die Absätze eines Feldes „blocks"), damit eine
 * Erklärung in einem späteren Absatz gilt. Ein „[^x]" ohne Erklärung bleibt, wie es steht. Vorher stand beides wörtlich da.
 */
export function markdownNotesAcross(texts: readonly string[]): string[] {
  if (!texts.some((x) => x.includes('[^'))) return [...texts];
  const defs = new Map<string, string>();
  const DEF = /^\s*\[\^([^\]\s]+)\]:\s*(.*)$/;
  const stripped = texts.map((text) => text.replace(/\r\n?/g, '\n').split('\n').filter((line) => {
    const m = DEF.exec(line);
    if (m === null) return true;
    defs.set(m[1], m[2].trim());
    return false;
  }).join('\n'));
  if (defs.size === 0) return [...texts];
  return stripped.map((text) => text.replace(/\[\^([^\]\s]+)\](?!:)/g, (all, id: string) => (defs.has(id) ? `^[${defs.get(id)}]` : all)).replace(/\n+$/, ''));
}

/* -- 2026-12-23: attributes and omitted passages ------------------------------------------------------------------------ */

const ATTR_PAIR = /([\p{L}\w-]+)=(?:"([^"]*)"|([^\s{}"]+))/gu;
/*
  Only the known marks are attributes — `strand` on a heading, `point` (and `strand`) before a paragraph — with clean values (a
  quoted text, or letters, digits, `_` and `-`). Anything else in braces stays words: `{x=1, y=2} jest rozwiązaniem` in a question.
*/
/* '/' for a point inside a building block (z5/t3) */
const MARK_PAIR = '(?:point|strand)=(?:"[^"\\n]*"|[\\p{L}\\p{N}_/-]+)';
const MARK_LIST = `${MARK_PAIR}(?:\\s+${MARK_PAIR})*`;
const ATTRS_AT_END = new RegExp(`\\s*\\{\\s*(${MARK_LIST})\\s*\\}\\s*$`, 'u');
const ATTRS_AT_START = new RegExp(`^\\{\\s*(${MARK_LIST})\\s*\\}\\s*`, 'u');

/** `strand=slowa-mszy point="z3"` → { strand: 'slowa-mszy', point: 'z3' }. */
export function markupAttrs(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of body.matchAll(ATTR_PAIR)) out[m[1]!.toLowerCase()] = m[2] ?? m[3] ?? '';
  return out;
}

/** A heading's words without its trailing `{…}`, and the attributes. */
export function splitHeadingAttrs(line: string): { readonly text: string; readonly attrs: Record<string, string> | null } {
  const m = ATTRS_AT_END.exec(line);
  return m === null ? { text: line, attrs: null } : { text: line.slice(0, m.index).trimEnd(), attrs: markupAttrs(m[1]!) };
}

/** A paragraph's words without its leading `{…}`, and the attributes. */
export function splitLeadingAttrs(paragraph: string): { readonly text: string; readonly attrs: Record<string, string> | null } {
  const m = ATTRS_AT_START.exec(paragraph);
  return m === null ? { text: paragraph, attrs: null } : { text: paragraph.slice(m[0].length), attrs: markupAttrs(m[1]!) };
}

/** The opening line of an omitted passage, in the three languages of the app. */
const OMIT_OPEN = /^:::\s*(?:pominięte|pominiete|omitted|ausgelassen)(?![\p{L}\w])(?:\s*\{([^}]*)\})?\s*$/iu;
/** Any opening line of a block with `:::` (they nest). */
const FOLD_OPEN = /^:::\s*(?:details|pominięte|pominiete|omitted|ausgelassen)(?![\p{L}\w])/iu;
const SOURCE_WORDS: readonly string[] = ['źródło', 'zrodlo', 'source', 'quelle']; // i18n-ignore — markup words in every language
const REASON_WORDS: readonly string[] = ['powód', 'powod', 'reason', 'grund']; // i18n-ignore — markup words in every language
const PLACE_WORDS: readonly string[] = ['miejsce', 'place', 'ort']; // i18n-ignore — markup words in every language
const SOURCE_KEY = new RegExp(`^@(${KEY})$`);
/** The source token in the opening line (`źródło="@klucz"`), for `mapRefTokens`. */
const OMIT_SOURCE = new RegExp(`((?:źródło|zrodlo|source|quelle)=(?:"@|@))(${KEY})`, 'giu'); // i18n-ignore — markup words

function omittedHead(attrsText: string): { source: string; sourceText: string; reason: string; place: string } {
  const attrs = markupAttrs(attrsText);
  const pick = (words: readonly string[]): string => (words.map((w) => attrs[w]).find((v) => v !== undefined) ?? '').trim();
  const said = pick(SOURCE_WORDS);
  const key = SOURCE_KEY.exec(said);
  return { source: key === null ? '' : key[1]!, sourceText: key === null ? said : '', reason: pick(REASON_WORDS), place: pick(PLACE_WORDS) };
}

/** Every omitted passage of a text (for checks and counts): where from, why, and what it says it leaves out. */
export function omissionsIn(source: string): { readonly source: string; readonly sourceText: string; readonly reason: string; readonly text: string }[] {
  if (!source.includes(':::')) return [];
  const out: { source: string; sourceText: string; reason: string; text: string }[] = [];
  walkBlocks(parseMarkup(source), (b) => { if (b.t === 'omitted') out.push({ source: b.source, sourceText: b.sourceText, reason: b.reason, text: plainOfBlocks(b.c) }); }, () => undefined);
  return out;
}

/** 2026-12-25 (Circles) — the named open places of a text: name and what it says about itself (its description). */
export function markupPlaces(source: string): { readonly name: string; readonly says: string }[] {
  if (!source.includes(':::')) return [];
  const out: { name: string; says: string }[] = [];
  walkBlocks(parseMarkup(source), (b) => { if (b.t === 'omitted' && b.place !== '') out.push({ name: b.place, says: plainOfBlocks(b.c) }); }, () => undefined);
  return out;
}

/** The words of parsed blocks (for `omissionsIn`). */
function plainOfBlocks(list: readonly Block[]): string {
  const parts: string[] = [];
  walkBlocks(list, (b) => { if (b.t === 'p' || b.t === 'h') parts.push(b.c.map((x) => (x.t === 'text' ? x.v : x.t === 'br' ? ' ' : '')).join('')); }, () => undefined);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function parseMarkup(source0: string): Block[] {
  const source = source0.includes('[^') ? markdownNotesAcross([source0])[0] : source0;
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  /*
    2026-12-06 — a numbered list keeps its WRITTEN numbers: it starts at the number of its first item (`start`), and items
    written one per paragraph ("1. …", blank line, "2. …") stay ONE list while each number follows the one before (`gap`:
    a blank line inside a numbered list ends it only when something else comes next). Before, every paragraph started
    again at 1 ("1. 1. 1.").
  */
  let list: { ordered: boolean; items: string[]; start: number; last: number } | null = null;
  let gap = false;
  let quote: string[] | null = null;
  /* 2026-11-05 (Prompt 23, D10) — ein Block zum Aufklappen, bis zu seinem `:::` (auch ineinander). */
  /* 2026-12-23 — or an omitted passage (`::: pominięte {…}`). */
  let fold: { kind: 'details' | 'omitted'; summary: string; attrs: string; lines: string[]; depth: number } | null = null;
  /* 2026-11-16 — ein Zaun (Grafik oder Code) bis zu seinem schliessenden Zaun; dazwischen wird nichts gelesen. */
  let fence: { mark: string; lang: string; info: string; lines: string[] } | null = null;
  /* 2026-11-16 — die Zeilen einer Tabelle. */
  let table: string[] | null = null;

  const endParagraph = () => {
    if (paragraph.length > 0) {
      /* 2026-12-23 — `{point=z3}` at the start: the plan point of the paragraph, not words. */
      const { text, attrs } = splitLeadingAttrs(paragraph.join('\n').trim());
      blocks.push({ t: 'p', c: parseInline(text.trim()), ...(attrs === null ? {} : { attrs }) });
    }
    paragraph = [];
  };
  const foldBlock = (f: { kind: 'details' | 'omitted'; summary: string; attrs: string; lines: string[] }): Block => (f.kind === 'details'
    ? { t: 'details', summary: parseInline(f.summary), c: parseMarkup(f.lines.join('\n')) }
    : { t: 'omitted', ...omittedHead(f.attrs), c: parseMarkup(f.lines.join('\n')) });
  const endList = () => {
    if (list !== null) blocks.push({ t: 'list', ordered: list.ordered, items: list.items.map((one) => parseInline(one.trim())), ...(list.ordered && list.start !== 1 ? { start: list.start } : {}) });
    list = null;
    gap = false;
  };
  const endQuote = () => {
    if (quote !== null) blocks.push({ t: 'quote', c: parseMarkup(quote.join('\n')) });
    quote = null;
  };
  const endTable = () => {
    if (table !== null) { if (table.length >= 2) blocks.push(tableOf(table)); else paragraph.push(...table); }
    table = null;
  };
  const endAll = () => { endTable(); endParagraph(); endList(); endQuote(); };

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '');

    /* After a blank line inside a numbered list: the next number continues it, anything else ends it. */
    if (gap && line.trim() !== '' && fence === null && fold === null && quote === null) {
      const next = LIST_ITEM.exec(line);
      if (list === null || next === null || next[1].length > 0 || !/\d/.test(next[2]) || parseInt(next[2], 10) !== (list as { last: number }).last + 1) endList();
      gap = false;
    }

    if (fence !== null) {
      const close = line.trim();
      if (close.length >= fence.mark.length && close[0] === fence.mark[0] && close === close[0].repeat(close.length)) {
        blocks.push({ t: 'fence', lang: fence.lang, info: fence.info, body: fence.lines.join('\n') });
        fence = null;
      } else fence.lines.push(line);
      continue;
    }
    if (fold === null && quote === null) {
      const opens = FENCE.exec(line);
      if (opens !== null) {
        endAll();
        fence = { mark: opens[1], lang: opens[2].toLowerCase(), info: opens[3].trim(), lines: [] };
        continue;
      }
      if (line.trimStart().startsWith('|') && (table !== null || paragraph.length === 0)) {
        if (table === null) { endList(); table = []; }
        table.push(line.trim());
        continue;
      }
      if (table !== null) endTable();
    }

    if (fold !== null) {
      if (FOLD_OPEN.test(line.trim())) fold.depth += 1;
      else if (line.trim() === ':::') {
        if (fold.depth === 0) { blocks.push(foldBlock(fold)); fold = null; continue; }
        fold.depth -= 1;
      }
      fold.lines.push(raw);
      continue;
    }
    const opens = /^:::\s*details(?:\s+(.*))?$/.exec(line.trim());
    if (opens !== null) { endAll(); fold = { kind: 'details', summary: (opens[1] ?? '').trim(), attrs: '', lines: [], depth: 0 }; continue; }
    const omits = OMIT_OPEN.exec(line.trim());
    if (omits !== null) { endAll(); fold = { kind: 'omitted', summary: '', attrs: omits[1] ?? '', lines: [], depth: 0 }; continue; }

    if (quote !== null) {
      if (line.startsWith('>')) { quote.push(line.replace(/^>\s?/, '')); continue; }
      endQuote();
    }

    if (line.trim() === '') {
      endParagraph();
      if (list !== null && (list as { ordered: boolean }).ordered) gap = true; else endList();
      continue;
    }

    if (line.startsWith('>')) { endParagraph(); endList(); quote = [line.replace(/^>\s?/, '')]; continue; }

    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line) && paragraph.length === 0) { endAll(); blocks.push({ t: 'hr' }); continue; }

    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading !== null) {
      endAll();
      /* 2026-12-23 — `## Słowa Mszy Świętej {strand=slowa-mszy}`: the strand is not part of the heading's words. */
      const { text, attrs } = splitHeadingAttrs(heading[2].trim());
      blocks.push({ t: 'h', level: heading[1].length >= 3 ? 3 : 2, c: parseInline(text), ...(attrs === null ? {} : { attrs }) });
      continue;
    }

    const embed = EMBED.exec(line.trim());
    if (embed !== null) {
      endAll();
      blocks.push({ t: 'embed', key: embed[1], locator: (embed[2] ?? '').trim() });
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item !== null && paragraph.length === 0) {
      const ordered = /\d/.test(item[2]);
      const n = ordered ? parseInt(item[2], 10) : 0;
      if (list !== null && list.ordered !== ordered) endList();
      if (list === null) list = { ordered, items: [], start: ordered ? n : 1, last: 0 };
      list.items.push(item[3]);
      /* The number the reader sees on this item (an `<ol>` counts on from its start, whatever was written). */
      list.last = list.start + list.items.length - 1;
      continue;
    }

    /* Eine eingerückte Zeile unter einem Punkt gehört zu ihm. */
    if (list !== null && /^\s{2,}\S/.test(raw)) {
      list.items[list.items.length - 1] += `\n${line.trim()}`;
      continue;
    }

    endList();
    paragraph.push(line);
  }

  endAll();
  /* Ein Zaun ohne Ende reicht bis zum Schluss des Textes (so sieht es aus, während man tippt). */
  if (fence !== null) { const f: { lang: string; info: string; lines: string[] } = fence; blocks.push({ t: 'fence', lang: f.lang, info: f.info, body: f.lines.join('\n') }); }
  if (fold !== null) blocks.push(foldBlock(fold));
  return blocks;
}

/* -- Was ein Text nennt ---------------------------------------------------------------- */

/**
 * 2026-12-06 — WHERE A NUMBERED LIST STARTS AGAIN (for the import warning): a numbered list right after another one (only
 * blank lines between) whose first number is not larger than the last number shown before — e.g. "1. a" and "1. b" in two
 * paragraphs reads "1. a / 1. b". Items numbered on ("1.", blank line, "2.") are one list and never counted here.
 */
export function listRestarts(source: string): { readonly last: number; readonly n: number }[] {
  if (!/(^|\n)\s*\d+[.)]\s/.test(source)) return [];
  const out: { last: number; n: number }[] = [];
  const walk = (blocks: readonly Block[]) => {
    let prev: { readonly start: number; readonly count: number } | null = null;
    for (const b of blocks) {
      if (b.t === 'list' && b.ordered) {
        const start = b.start ?? 1;
        if (prev !== null && start <= prev.start + prev.count - 1) out.push({ last: prev.start + prev.count - 1, n: start });
        prev = { start, count: b.items.length };
        continue;
      }
      prev = null;
      if (b.t === 'quote' || b.t === 'details' || b.t === 'omitted') walk(b.c);
    }
  };
  walk(parseMarkup(source));
  return out;
}

/** 2026-12-26 — THE PLACE LINKS OF A TEXT whose target cannot be read, or that have no words to tap (for the import warning); code and escapes do not count. */
export function placeFaults(source: string): { readonly raw: string; readonly fault: PlaceFault }[] {
  const out: { raw: string; fault: PlaceFault }[] = [];
  eachPlace(source, (p) => {
    const to = readPlaceTarget(p.raw);
    if (typeof to === 'string') out.push({ raw: p.raw.trim(), fault: to });
    else if (p.words.trim() === '') out.push({ raw: p.raw.trim(), fault: 'words' });
  });
  return out;
}

/** The entries the place links of a text point to (`map:@entry`), each once. */
export function placeKeys(source: string): string[] {
  const out = new Set<string>();
  eachPlace(source, (p) => { const to = readPlaceTarget(p.raw); if (typeof to !== 'string' && 'key' in to) out.add(to.key); });
  return [...out];
}

function eachPlace(source: string, visit: (p: { readonly words: string; readonly raw: string }) => void): void {
  if (!source.includes('|map:')) return;
  const plain = source.replace(/(^|\n)[ \t]*```[\s\S]*?(\n[ \t]*```|$)/g, '\n');
  for (let i = 0; i < plain.length; i += 1) {
    if (plain[i] === '\\') { i += 1; continue; }
    if (plain[i] !== '[' || plain[i + 1] !== '[') continue;
    const end = plain.indexOf(']]', i + 2);
    if (end < 0) return;
    const p = splitPlace(plain.slice(i + 2, end));
    if (p !== null) visit(p);
    i = end + 1;
  }
}

/** 2026-11-21 — die Farben eines Textes (`[Wort]{.x}`), die es nicht gibt (für die Warnung im Import). */
export function unknownColors(source: string): string[] {
  if (!source.includes(']{.')) return [];
  const out = new Set<string>();
  walkBlocks(parseMarkup(source), () => undefined, (i) => { if (i.t === 'color' && !isTextColor(i.color)) out.add(i.color); });
  return [...out];
}

export function walkBlocks(blocks: readonly Block[], onBlock: (b: Block) => void, onInline: (i: Inline) => void): void {
  for (const block of blocks) {
    onBlock(block);
    if (block.t === 'p' || block.t === 'h') walkInline(block.c, onInline);
    else if (block.t === 'list') block.items.forEach((item) => walkInline(item, onInline));
    else if (block.t === 'quote') walkBlocks(block.c, onBlock, onInline);
    else if (block.t === 'details') { walkInline(block.summary, onInline); walkBlocks(block.c, onBlock, onInline); }
    else if (block.t === 'omitted') walkBlocks(block.c, onBlock, onInline);
    else if (block.t === 'table') for (const row of [...(block.head === null ? [] : [block.head]), ...block.rows]) for (const cell of row) walkInline(cell, onInline);
  }
}

/** Alle Verweise eines Textes (Kennungen oder Schlüssel) — Quellen, eingebettete Blöcke, Links `[[…|@…]]` — in der Reihenfolge. */
export function citedKeys(...sources: readonly string[]): string[] {
  const keys: string[] = [];
  for (const source of sources) {
    walkBlocks(parseMarkup(source),
      (b) => { if (b.t === 'embed') keys.push(b.key); else if (b.t === 'omitted' && b.source !== '') keys.push(b.source); },
      (i) => { if (i.t === 'cite') keys.push(...i.items.map((one) => one.key)); else if (i.t === 'ref') keys.push(i.key); else if (i.t === 'place' && 'key' in i.to) keys.push(i.to.key); });
  }
  return [...new Set(keys)];
}

/**
 * 2026-10-22 — DIE VERWEISE EINES TEXTES MIT IHREN STELLEN (`[@bt, Dz 1,14]`,
 * `![@q, s. 3]`, `[[Wort|@x]]` ohne Stelle), in der Reihenfolge, jeder
 * einmal — für das Verzeichnis der Verweise und die Suche nach einer Stelle.
 */
export function markupRefs(source: string): { readonly key: string; readonly locator: string }[] {
  const out = new Map<string, { key: string; locator: string }>();
  const add = (key: string, locator: string) => { const id = `${key}\u0000${locator}`; if (!out.has(id)) out.set(id, { key, locator }); };
  walkBlocks(parseMarkup(source),
    (b) => { if (b.t === 'embed') add(b.key, b.locator); else if (b.t === 'omitted' && b.source !== '') add(b.source, ''); },
    (i) => { if (i.t === 'cite') for (const one of i.items) add(one.key, one.locator); else if (i.t === 'ref') add(i.key, ''); else if (i.t === 'place' && 'key' in i.to) add(i.to.key, ''); });
  return [...out.values()];
}

/* -- 2026-10-22: Verweise umschreiben ------------------------------------------------------- */

const ITEM_TOKEN = new RegExp(`(^|;)(\\s*)@(${KEY})`, 'g');

/**
 * DIE VERWEISE EINES ZAPIS UMSCHREIBEN — und sonst nichts. In Quellen
 * `[@a, s. 3; @b]`, eingebetteten Blöcken `![@a]` und Links der Bazy wiedzy
 * `[[Wort|@a]]` wird jedes `@token` durch `map(token)` ersetzt; jedes andere
 * Zeichen bleibt, wie es war (auch Escapes, Zeilenwenden, Leerzeichen).
 *
 * Damit wechselt der gespeicherte Text zwischen seinen zwei Formen: im
 * Speicher stehen Kennungen (ein Schlüssel kann sich ändern, eine Kennung
 * nicht), im Editor und im JSON die Schlüssel (`storedMarkup` / `shownMarkup`
 * in `libraryKinds.ts`).
 */
export function mapRefTokens(source: string, map: (token: string) => string): string {
  const edits: { at: number; length: number; to: string }[] = [];
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (c === '\\') { i += 1; continue; }
    if (c !== '[') continue;

    /* Ein Link der Bazy wiedzy: [[Wort|@token]] */
    if (source[i + 1] === '[') {
      const end = source.indexOf(']]', i + 2);
      if (end > i + 2) {
        const inside = source.slice(i + 2, end);
        /* 2026-12-26 — a place that is an entry: [[Kock|map:@token]]. */
        const place = splitPlace(inside);
        const spot = place === null ? null : readPlaceTarget(place.raw);
        if (place !== null) {
          if (spot !== null && typeof spot !== 'string' && 'key' in spot) {
            const to = map(spot.key);
            if (to !== spot.key) edits.push({ at: i + 2 + place.at + place.raw.indexOf('@') + 1, length: spot.key.length, to });
          }
          i = end + 1;
          continue;
        }
        const bar = inside.lastIndexOf('|@');
        const token = bar < 0 ? '' : splitMark(inside.slice(bar + 2))?.token ?? '';
        if (bar >= 0 && TOKEN_ONLY.test(token)) {
          const to = map(token);
          if (to !== token) edits.push({ at: i + 2 + bar + 2, length: token.length, to });
        }
        i = end + 1;
        continue;
      }
    }

    /* Eine Quelle oder ein Block: [@a, Stelle; @b] — und ![@a] (das `!` steht davor). */
    const end = closing(source, i, '[', ']');
    if (end < 0) continue;
    const inside = source.slice(i + 1, end);
    if (!inside.startsWith('@') || citeItems(inside) === null) continue;
    ITEM_TOKEN.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = ITEM_TOKEN.exec(inside)) !== null) {
      const token = m[3];
      const to = map(token);
      if (to !== token) edits.push({ at: i + 1 + m.index + m[1].length + m[2].length + 1, length: token.length, to });
    }
  }
  /* 2026-12-23 — the source of an omitted passage: `::: pominięte {źródło="@klucz"}`. */
  if (source.includes(':::')) {
    let offset = 0;
    for (const line of source.split('\n')) {
      if (OMIT_OPEN.test(line.trim())) {
        for (const m of line.matchAll(OMIT_SOURCE)) {
          const token = m[2]!;
          const to = map(token);
          if (to !== token) edits.push({ at: offset + m.index! + m[1]!.length, length: token.length, to });
        }
      }
      offset += line.length + 1;
    }
  }
  let out = source;
  for (const e of edits.sort((a, b) => b.at - a.at)) out = out.slice(0, e.at) + e.to + out.slice(e.at + e.length);
  return out;
}

/**
 * 2026-11-01 — WAS AUS EINEM WZÓR IM SCHLICHTEN TEXT WIRD: `plain` eine Zeile ohne LaTeX (Suche, Auszüge, Etiketten
 * ohne KaTeX); `keep` der Wzór, wie er war (`$…$`, `$$…$$`), und ein Dollar im Text als `\$` — so setzt ihn `TexText`
 * später; `inline` dasselbe, aber jeder Wzór im Satz (`$…$`) — für Zeilen in Listen.
 */
export type TexMode = 'plain' | 'keep' | 'inline';

/**
 * Der Text ohne Zeichen — für Auszüge und die Suche. `headings: false` — nur, was man liest (für den Anfang eines Textes).
 * 2026-12-03 — `lines`: die Zeilen bleiben (eine Zeilenwende als „\n", ein neuer Absatz als Leerzeile) — für einen Text, der danach
 * wieder als Zapis gezeichnet wird (die Frage einer Karte, `plainOf(…, lines)`).
 */
export function plainText(source: string, headings = true, tex: TexMode = 'plain', lines = false): string {
  const parts: string[] = [];
  const mathOf = (one: { readonly tex: string; readonly display: boolean }): string =>
    tex === 'plain' ? texPlain(one.tex) : one.display && tex === 'keep' ? `$$${one.tex}$$` : `$${one.tex.replace(/\s+/g, ' ').trim()}$`;
  const textOf = (v: string): string => (tex === 'plain' ? v : v.replace(/\$/g, '\\$'));
  const inline = (list: readonly Inline[]): string => list.map((one) =>
    one.t === 'text' ? textOf(one.v) : one.t === 'br' ? (lines ? '\n' : ' ') : one.t === 'cite' || one.t === 'note' ? '' : one.t === 'math' ? mathOf(one) : inline(one.c)).join('');
  const blocks = (list: readonly Block[]) => {
    for (const b of list) {
      if (b.t === 'p' || (b.t === 'h' && headings)) parts.push(inline(b.c));
      else if (b.t === 'list') parts.push(...b.items.map(inline));
      else if (b.t === 'quote') blocks(b.c);
      else if (b.t === 'details') { parts.push(inline(b.summary)); blocks(b.c); }
      /* 2026-12-23 — an omitted passage: what it says it leaves out. */
      else if (b.t === 'omitted') blocks(b.c);
      /* 2026-11-16 — eine Tabelle Zeile für Zeile; eine Grafik als ihr Inhalt in Worten; Code, wie er ist. */
      else if (b.t === 'table') { for (const row of [...(b.head === null ? [] : [b.head]), ...b.rows]) parts.push(row.map(inline).join(' | ')); }
      else if (b.t === 'fence') parts.push(visualKindOf(b.lang) !== null ? visualPlain(b.lang, b.info, b.body) : b.body);
    }
  };
  blocks(parseMarkup(source));
  return parts.join(lines ? '\n\n' : '\n').replace(/[ \t]+/g, ' ').replace(/ +([.,;:!?])/g, '$1').trim();
}

/** Der Anfang eines Textes, bis zu `length` Zeichen, an einer Wortgrenze. */
export function excerpt(source: string, length = 300): string {
  const plain = plainText(source, false).replace(/\s+/g, ' ');
  if (plain.length <= length) return plain;
  const cut = plain.slice(0, length);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), length - 30)).trimEnd()}…`;
}
