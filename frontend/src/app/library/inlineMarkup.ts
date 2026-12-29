/**
 * 2026-12-29 — THE INSIDE OF A LINE, read on its own: what an ordinary text of a page needs (`ui/richText.tsx`). The blocks
 * (lists, tables, graphics) stay in `libraryMarkup.ts`, which hands on everything named here — this file only keeps the
 * charts, diagrams and boards away from a page that has a plain text.
 */

import { mathAt } from '../core/tex';
import { readPlaceTarget, splitPlace, type PlaceTarget } from './placeLink';
import { t } from '../core/i18n';

export interface CiteItem {
  readonly key: string;
  readonly locator: string;
}

export type Inline =
  | { readonly t: 'text'; readonly v: string }
  | { readonly t: 'b' | 'i'; readonly c: readonly Inline[] }
  | { readonly t: 'cite'; readonly items: readonly CiteItem[] }
  | { readonly t: 'note'; readonly c: readonly Inline[] }
  | { readonly t: 'link'; readonly href: string; readonly c: readonly Inline[] }
  /** 2026-10-22 — `[[Wort|@token]]`: ein Verweis mit eigenem Wortlaut (aus den Bazy wiedzy) — ein Link, nie eine Fussnote. */
  /** 2026-11-15 — `[[Wort|@token|intro]]`: dazu WIE es hier vorkommt (das Werk, `scriptorium/work/workMarks.ts`): intro, def, ex, use, recall. */
  | { readonly t: 'ref'; readonly key: string; readonly c: readonly Inline[]; readonly mark?: string }
  /** 2026-12-26 — `[[Kock|map:51.6417,22.4417]]`, `[[Kock|map:@entry]]`: a place; a tap opens the map there (`placeLink.ts`, `ui/geo/PlaceLink.tsx`). */
  | { readonly t: 'place'; readonly to: PlaceTarget; readonly c: readonly Inline[] }
  /** 2026-11-01 — ein Wzór: `$x^2$` im Satz, `$$…$$` für sich (LaTeX, Pandocs Regel — `core/tex.ts`). */
  | { readonly t: 'math'; readonly tex: string; readonly display: boolean }
  /** 2026-11-21 — `[Wort]{.red}`: ein farbiger Text aus der festen Palette (`TEXT_COLORS`; eine unbekannte Farbe zeigt den Text ohne Farbe). */
  | { readonly t: 'color'; readonly color: string; readonly c: readonly Inline[] }
  | { readonly t: 'br' };

/**
 * 2026-11-21 — DIE FARBEN EINES TEXTES (`[Wort]{.red}`, wie Pandocs „bracketed span"): eine feste Palette, kein Hex-Wert — jede Farbe hat
 * einen Ton für hell und für dunkel, der auf der Fläche lesbar bleibt (`.lib-c-*` in `library.css`). `mark` ist ein Leuchtstift (gelber
 * Hintergrund). Mehrere Klassen: die erste bekannte zählt. Eine unbekannte: der Text ohne Farbe (der Import warnt, `colorWarnings`).
 */
export const TEXT_COLORS = ['red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink', 'gray', 'mark'] as const;
type TextColor = (typeof TEXT_COLORS)[number];
export const isTextColor = (c: string): c is TextColor => (TEXT_COLORS as readonly string[]).includes(c);
const SPAN_ATTR = /^\{((?:\s*\.[A-Za-z][A-Za-z0-9_-]*)+)\s*\}/;

export const KEY = '[A-Za-z0-9][A-Za-z0-9_.:-]*';
const CITE_ITEM = new RegExp(`^@(${KEY})(?:\\s*,\\s*(.*))?$`, 's');
export const TOKEN_ONLY = new RegExp(`^${KEY}$`);
/** 2026-11-15 — die Rollen eines Vorkommens im Werk, als Anhang an einen Link: `[[Anna|@anna|intro]]`. */
const MARK_WORDS: readonly string[] = ['intro', 'def', 'ex', 'use', 'recall'];
/** Ein Ziel mit oder ohne Rolle: "anna" → { token }, "anna|intro" → { token, mark }; sonst `null`. */
export function splitMark(raw: string): { token: string; mark?: string } | null {
  const bar = raw.indexOf('|');
  const token = bar < 0 ? raw : raw.slice(0, bar);
  const mark = bar < 0 ? undefined : raw.slice(bar + 1);
  if (!TOKEN_ONLY.test(token)) return null;
  if (mark !== undefined && !MARK_WORDS.includes(mark)) return null;
  return mark === undefined ? { token } : { token, mark };
}
/** 2026-11-05 (Prompt 24) — ein Verweis in eine andere Baza: "@@name:@bleibender/name" oder "@@name:kennung" (der Schlüssel des `ref` beginnt mit "@@"). */
const CROSS_ONLY = /^@@[a-z0-9][a-z0-9_-]{0,39}:@?[A-Za-z0-9][A-Za-z0-9_.:/-]*$/i;

/**
 * Eine Adresse, die ein Link sein darf — keine `javascript:`, keine Daten.
 * 2026-10-22: dieselbe Regel für alle Texte (Bibliothek, Bazy wiedzy, die
 * Bausteine einer Seite): ins Netz (`www.` wird `https://`), eine Seite hier
 * (`#/…`, auch `/#/…`), ein Pfad, eine E-Mail, ein Telefon.
 */
export function safeHref(href: string): string | null {
  const h = href.trim();
  if (/^www\.[^\s<>"]+$/i.test(h)) return `https://${h}`;
  if (/^tel:\+?[0-9 ()-]{3,}$/i.test(h)) return h.replace(/\s+/g, '');
  if (/^\/#/.test(h) && !/[\s<>"]/.test(h)) return h.slice(1);
  if (/^(https?:\/\/|mailto:|#|\/(?!\/))/i.test(h) && !/[\s<>"]/.test(h)) return h;
  return null;
}

/**
 * Was an Stelle eines Verweises steht, den dieser Leser nicht öffnen kann —
 * nie etwas über das Ziel (2026-10-22 aus `comment.ts` hierher: jeder Text,
 * der Verweise zeigt, sagt dasselbe). 2026-11-09 — in der Sprache der App.
 */
export const unreadable = (): string => t('library.markup.unreadable');

/* -- Inline ------------------------------------------------------------------------------- */

/** Wo die schliessende Klammer zu einer öffnenden steht — oder -1. Escapes zählen nicht. */
export function closing(text: string, from: number, open: string, close: string): number {
  let depth = 0;
  for (let i = from; i < text.length; i += 1) {
    const c = text[i];
    if (c === '\\') { i += 1; continue; }
    if (c === open) depth += 1;
    else if (c === close) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function citeItems(inside: string): CiteItem[] | null {
  const parts = inside.split(';').map((p) => p.trim()).filter((p) => p !== '');
  if (parts.length === 0) return null;
  const items: CiteItem[] = [];
  for (const part of parts) {
    const m = CITE_ITEM.exec(part);
    if (m === null) return null;
    items.push({ key: m[1], locator: (m[2] ?? '').trim() });
  }
  return items;
}

const wordChar = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let buffer = '';
  const flush = () => { if (buffer !== '') { out.push({ t: 'text', v: buffer }); buffer = ''; } };
  /* Die Fussnotenziffer steht am Wort, nicht nach einem Leerzeichen: „życia”¹, nicht „życia” ¹. */
  const attach = () => { buffer = buffer.replace(/[ \t]+$/, ''); flush(); };

  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];

    if (c === '\\' && i + 1 < text.length) { buffer += text[i + 1]; i += 1; continue; }
    /* 2026-11-01 — ein Wzór: was zwischen den Dollarzeichen steht, ist LaTeX, kein Zapis (auch über Zeilen, `$$…$$`). */
    if (c === '$') {
      const m = mathAt(text, i);
      if (m !== null) { flush(); out.push({ t: 'math', tex: m.tex, display: m.display }); i = m.end - 1; continue; }
    }
    if (c === '\n') { flush(); out.push({ t: 'br' }); continue; }

    /* Ein Verweis mit eigenem Wortlaut: [[Wort|@token]] */
    if (c === '[' && text[i + 1] === '[') {
      const end = text.indexOf(']]', i + 2);
      const inside = end > i + 2 ? text.slice(i + 2, end) : '';
      /* 2026-12-26 — a place that can be tapped: [[Kock|map:51.6417,22.4417]] or [[Kock|map:@entry]] (`placeLink.ts`); an unreadable target leaves the words. */
      const place = splitPlace(inside);
      if (place !== null) {
        flush();
        const to = readPlaceTarget(place.raw);
        const words = parseInline(place.words);
        if (typeof to === 'string') out.push(...words); else out.push({ t: 'place', to, c: words });
        i = end + 1;
        continue;
      }
      /* 2026-11-05 (Prompt 24) — in eine andere Baza: [[Wort|@@historia:@historia/rewolucja]] (`cogita/worlds.ts`); das Ziel als ganzes Zeichen. */
      const cross = inside.indexOf('|@@');
      if (cross > 0 && CROSS_ONLY.test(inside.slice(cross + 1))) {
        flush();
        out.push({ t: 'ref', key: inside.slice(cross + 1), c: parseInline(inside.slice(0, cross)) });
        i = end + 1;
        continue;
      }
      /* 2026-11-14 — `[[słowo]]` ohne Ziel ist eine markierte Lücke (Karten „Luki w tekście“): beim Lesen nur das Wort. */
      if (inside !== '' && !inside.includes('|') && !inside.includes('[')) {
        flush();
        out.push(...parseInline(inside));
        i = end + 1;
        continue;
      }
      const bar = inside.lastIndexOf('|@');
      const marked = bar > 0 ? splitMark(inside.slice(bar + 2)) : null;
      if (bar > 0 && marked !== null) {
        flush();
        out.push({ t: 'ref', key: marked.token, c: parseInline(inside.slice(0, bar)), ...(marked.mark === undefined ? {} : { mark: marked.mark }) });
        i = end + 1;
        continue;
      }
    }

    /* Fussnote ohne Quelle: ^[…] */
    if (c === '^' && text[i + 1] === '[') {
      const end = closing(text, i + 1, '[', ']');
      if (end > i + 1) {
        attach();
        out.push({ t: 'note', c: parseInline(text.slice(i + 2, end)) });
        i = end;
        continue;
      }
    }

    if (c === '[') {
      const end = closing(text, i, '[', ']');
      if (end > i) {
        const inside = text.slice(i + 1, end);
        /* Quelle(n): [@schlüssel, Stelle; @andere] */
        if (inside.startsWith('@')) {
          const items = citeItems(inside);
          if (items !== null) { attach(); out.push({ t: 'cite', items }); i = end; continue; }
        }
        /* 2026-11-21 — eine Farbe: [Text]{.red} (auch mehrere Klassen: die erste bekannte zählt). */
        if (text[end + 1] === '{') {
          const m = SPAN_ATTR.exec(text.slice(end + 1));
          if (m !== null) {
            const names = m[1].split('.').map((x) => x.trim().toLowerCase()).filter((x) => x !== '');
            flush();
            out.push({ t: 'color', color: names.find(isTextColor) ?? names[0], c: parseInline(inside) });
            i = end + m[0].length;
            continue;
          }
        }
        /* Link: [Text](adresse) */
        if (text[end + 1] === '(') {
          const close = closing(text, end + 1, '(', ')');
          const href = close > end ? safeHref(text.slice(end + 2, close)) : null;
          if (href !== null) { flush(); out.push({ t: 'link', href, c: parseInline(inside) }); i = close; continue; }
        }
      }
    }

    /* **fett** */
    if (c === '*' && text[i + 1] === '*') {
      const end = text.indexOf('**', i + 2);
      if (end > i + 2) { flush(); out.push({ t: 'b', c: parseInline(text.slice(i + 2, end)) }); i = end + 1; continue; }
    }

    /* *kursiv* — und _kursiv_, aber nicht mitten im Wort (schlüssel_name bleibt, was es ist). */
    if ((c === '*' || (c === '_' && !wordChar(text[i - 1]))) && text[i + 1] !== undefined && text[i + 1] !== ' ') {
      let end = i + 1;
      while ((end = text.indexOf(c, end)) !== -1 && (text[end - 1] === ' ' || (c === '_' && wordChar(text[end + 1])))) end += 1;
      if (end > i + 1) { flush(); out.push({ t: 'i', c: parseInline(text.slice(i + 1, end)) }); i = end; continue; }
    }

    buffer += c;
  }

  flush();
  return out;
}

export function walkInline(inlines: readonly Inline[], visit: (one: Inline) => void): void {
  for (const one of inlines) {
    visit(one);
    if (one.t === 'b' || one.t === 'i' || one.t === 'note' || one.t === 'link' || one.t === 'ref' || one.t === 'color' || one.t === 'place') walkInline(one.c, visit);
  }
}

/** 2026-12-26 — the words of a stretch of text, without its signs (the name of a place on the map). */
export function inlineWords(list: readonly Inline[]): string {
  let out = '';
  walkInline(list, (i) => { if (i.t === 'text') out += i.v; else if (i.t === 'br') out += ' '; });
  return out.trim();
}

