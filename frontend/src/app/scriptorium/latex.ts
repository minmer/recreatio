/**
 * LaTeX — ein Text oder ein ganzes Projekt als `.tex`, so, wie
 * er gedruckt erscheinen soll: Fussnoten mit den Quellen (polnischer Brauch:
 * dz. cyt., Tamże — `libraryCite.ts`), eingebettete Zitate mit Herkunft,
 * Überschriften, Listen, und am Ende „Źródła".
 *
 * <b>Der Normalfall des Schreibens.</b> Was im Editor entsteht, ist der
 * Zapis (`libraryMarkup.ts`); die Seite zeichnet ihn als HTML, der Druck
 * geht über LaTeX. Beide lesen denselben Baum — eine Quelle, zwei Wege.
 *
 * Heraus kommt EIN Dokument, das ohne weitere Dateien mit `pdflatex` (oder
 * `lualatex`) übersetzt wird: UTF-8, Polnisch, keine Bibliografiedatei —
 * die Angaben stehen fertig formatiert darin.
 */

import { appLang, t } from '../core/i18n';
import { blocksKeyOf, blocksOf, type Cell } from '../library/blocks';
import { bibliography, newCiteState, originOf, personShort, refLabel, workBehind, type CiteState, type Seg } from '../library/libraryCite';
import { cite, cited, listed, references, yearLetters } from '../library/cite/cite';
import { howNow, type How } from '../library/cite/how';
import { typeLines } from './textTypes';
import { ids, markupsOf, outline, ownTitle, refTarget, str, textTypeName, type LibEntry, type Lookup } from '../library/libraryKinds';
import { parseInline, parseMarkup, walkBlocks, type Block, type Inline } from '../library/libraryMarkup';
import { type PlanPoint } from './sermon';
import { flatPlan } from './sermons/blocks';
import { pictureOfText, readPicture, type Picture, type PictureAt } from './sermons/picture';
import { placesOf, type SermonLook } from './sermons/sermonModel';

/** Was in LaTeX eine Bedeutung hat, entschärft — und die Typografie, die TeX selbst nicht errät. */
export function latexEscape(text: string): string {
  return text
    .replace(/\\/g, '\u0000')
    .replace(/([{}$&#%_])/g, '\\$1')
    .replace(/\^/g, '\\textasciicircum{}')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\u0000/g, '\\textbackslash{}')
    .replace(/…/g, '\\dots{}')
    .replace(/\u00a0/g, '~')
    .replace(/ – /g, ' -- ')
    .replace(/ — /g, ' --- ')
    .replace(/(\d)–(\d)/g, '$1--$2');
}

/** Eine Adresse für `\href` — dort zählen nur `#`, `%`, `\`. */
const hrefEscape = (url: string): string => url.replace(/\\/g, '/').replace(/([#%])/g, '\\$1');

const segsLatex = (segs: readonly Seg[]): string =>
  segs.map((s) => {
    const body = latexEscape(s.text);
    const styled = s.italic === true ? `\\emph{${body}}` : body;
    return s.href !== undefined && /^https?:/i.test(s.href) ? `\\href{${hrefEscape(s.href)}}{${styled}}` : styled;
  }).join('');

/** 2026-11-15 — exportiert für den Druck eines Werks (`work/workLatex.ts`). */
export interface Ctx {
  readonly look: Lookup;
  /** 2026-11-15 — Zitierweise: Fussnoten (Vorgabe) oder „(Autor Jahr, Stelle)" im Satz. */
  readonly style?: 'notes' | 'authorYear';
  /** 2026-12-31 — the new way of citing, while it is being tried (`library/cite/how.ts`). */
  readonly how?: How;
  readonly state: CiteState;
  readonly works: LibEntry[];
  /** 2026-10-22 — die Komentarze, in denen wir gerade stehen (gegen Kreise). */
  readonly path?: ReadonlySet<string>;
}

function inlines(list: readonly Inline[], ctx: Ctx, inNote = false): string {
  return list.map((one) => {
    switch (one.t) {
      case 'text': return latexEscape(one.v);
      case 'br': return inNote ? ' ' : '\\\\\n';
      /* 2026-11-01 — ein Wzór geht, wie er ist (amsmath/amssymb in der Präambel). */
      case 'math': return one.display && !inNote ? `\\[${one.tex}\\]` : `$${one.tex}$`;
      case 'b': return `\\textbf{${inlines(one.c, ctx, inNote)}}`;
      case 'i': return `\\emph{${inlines(one.c, ctx, inNote)}}`;
      /* 2026-11-21 — eine Farbe: gedruckt ohne Farbe (der Wortlaut bleibt). */
      case 'color': return inlines(one.c, ctx, inNote);
      case 'link': return `\\href{${hrefEscape(one.href)}}{${inlines(one.c, ctx, inNote)}}`;
      case 'cite': {
        /* 2026-10-22 — Quellen werden Fussnoten; ein eigener Eintrag steht mit seinem Namen im Text (gedruckt gibt es keinen Link). */
        const own = one.items.filter((item) => !cited(refTarget(ctx.look, item.key), ctx.look, ctx.how))
          .map((item) => { const e = refTarget(ctx.look, item.key)!; return `\\emph{${latexEscape(ownTitle(e, ctx.look))}}${item.locator === '' ? '' : `, ${latexEscape(item.locator)}`}`; });
        const parts = one.items.filter((item) => cited(refTarget(ctx.look, item.key), ctx.look, ctx.how)).map((item) => {
          const target = refTarget(ctx.look, item.key);
          const work = listed(target, ctx.look, ctx.how);
          if (work !== undefined) ctx.works.push(work);
          return ctx.style === 'authorYear' && ctx.how === undefined ? latexEscape(authorYear(target, work, item.locator, ctx.look)) : segsLatex(cite(ctx.style ?? 'notes', target, item.locator, ctx.look, ctx.state, ctx.how));
        });
        if (ctx.style === 'authorYear') return `${own.length === 0 ? '' : t('scriptorium.sermon.seeAlso', { list: own.join('; ') })}${parts.length === 0 ? '' : ` (${parts.join('; ')})`}`;
        return `${own.length === 0 ? '' : t('scriptorium.sermon.seeAlso', { list: own.join('; ') })}${parts.length === 0 ? '' : `\\footnote{${parts.join('; ')}.}`}`;
      }
      /* 2026-12-26 — a place name is printed as its words (paper has no map to open). */
      case 'ref': case 'place': return inlines(one.c, ctx, inNote);
      case 'note': {
        ctx.state.last = null;
        return `\\footnote{${inlines(one.c, ctx, true)}}`;
      }
      default: return '';
    }
  }).join('');
}

/**
 * 2026-11-15 — „Ratzinger 2007, s. 23": der Nachname des ersten Autors (oder der Titel), das Jahr, die Stelle — für
 * die Zitierweise „Autor und Jahr" eines Werks. Ein Zitat nennt seine eigene Stelle, wenn der Verweis keine sagt.
 */
function authorYear(target: LibEntry | undefined, work: LibEntry | undefined, locator: string, look: Lookup): string {
  const on = work ?? target;
  if (on === undefined) return locator;
  const author = look.get(ids(on.data, 'authors')[0] ?? '');
  const name = author === undefined ? (str(on.data, 'title').trim() || ownTitle(on, look)) : (str(author.data, 'surname').trim() || str(author.data, 'name').trim() || personShort(author));
  const where = locator !== '' ? locator : target !== undefined && target.kind === 'quote' ? str(target.data, 'locator') : '';
  return [[name, str(on.data, 'year').trim()].filter((x) => x !== '').join(' '), where].filter((x) => x !== '').join(', ');
}

/** Die Ebenen des Zapis (## / ###) — unter einem Kapitel eine Stufe tiefer. */
const SECTION = ['\\section*', '\\subsection*', '\\subsubsection*'] as const;

export function blocks(list: readonly Block[], ctx: Ctx, depth: 0 | 1): string {
  const out: string[] = [];
  for (const b of list) {
    switch (b.t) {
      /* 2026-12-23 — a paragraph that is only a point marker (`{point=z3}`) prints nothing. */
      case 'p': if (b.c.length > 0) out.push(inlines(b.c, ctx)); break;
      /* 2026-12-23 — an omitted passage: a small framed note with what is left out, why, and where it comes from. */
      case 'omitted': out.push(omittedLatex(b, ctx, depth)); break;
      case 'h': {
        const level = Math.min(2, (b.level === 2 ? 0 : 1) + depth);
        out.push(`${SECTION[level]}{${inlines(b.c, ctx, true)}}`);
        break;
      }
      case 'quote': out.push(`\\begin{quotation}\n${blocks(b.c, ctx, depth)}\n\\end{quotation}`); break;
      /* 2026-11-05 (Prompt 23, D10) — gedruckt steht ein aufklappbarer Block offen, mit seiner Überschrift. */
      case 'details': out.push(`\\paragraph{${inlines(b.summary, ctx, true)}}\n${blocks(b.c, ctx, depth)}`); break;
      case 'list': {
        const env = b.ordered ? 'enumerate' : 'itemize';
        /* 2026-12-06 — a numbered list starts at its written number (`libraryMarkup.ts`). */
        const from = b.ordered && b.start !== undefined ? `\n  \\setcounter{enumi}{${b.start - 1}}` : '';
        out.push(`\\begin{${env}}${from}\n${b.items.map((item) => `  \\item ${inlines(item, ctx)}`).join('\n')}\n\\end{${env}}`);
        break;
      }
      case 'hr': out.push('\\begin{center}*\\quad*\\quad*\\end{center}'); break;
      case 'embed': {
        const quote = refTarget(ctx.look, b.key);
        /* 2026-10-22 — eine Aussage steht mit ihren Bausteinen da; eine, die sich (über andere) selbst einbettet, nur einmal. 2026-10-23: jeder Eintrag mit Feld blocks. */
        const key = quote === undefined ? null : blocksKeyOf(quote, ctx.look);
        if (quote !== undefined && key !== null) {
          if (ctx.path?.has(quote.id) === true) break;
          out.push(statementLatex(quote, key, { ...ctx, path: new Set([...(ctx.path ?? []), quote.id]) }, depth));
          break;
        }
        if (quote === undefined || quote.kind !== 'quote') { out.push(`% ${t('scriptorium.latex.missingRef')}`); break; }
        const work = workBehind(quote, ctx.look);
        if (work !== undefined) ctx.works.push(work);
        const text = str(quote.data, 'text').split(/\n\s*\n/).map((p) => latexEscape(p).replace(/\n/g, '\\\\\n')).join('\n\n');
        const translation = str(quote.data, 'translation');
        const origin = [originOf(quote, ctx.look), b.locator].filter((s) => s.trim() !== '').join(', ');
        out.push([
          '\\begin{quotation}',
          text,
          translation === '' ? '' : `\n\\emph{${latexEscape(translation)}}`,
          `\n\\hfill--- ${latexEscape(origin)}`,
          '\\end{quotation}'
        ].filter((s) => s !== '').join('\n'));
        break;
      }
    }
  }
  return out.join('\n\n');
}

/** 2026-12-23 — `::: pominięte {źródło="@…" powód="…"}` printed: label, reason, the description, the source by its name. */
function omittedLatex(b: Extract<Block, { t: 'omitted' }>, ctx: Ctx, depth: 0 | 1): string {
  const target = b.source === '' ? undefined : refTarget(ctx.look, b.source);
  const work = workBehind(target, ctx.look);
  if (work !== undefined) ctx.works.push(work);
  const source = b.source !== '' ? latexEscape(target === undefined ? b.source : refLabel(target.id, '', ctx.look)) : latexEscape(b.sourceText);
  const head = `\\textsc{${latexEscape(t('sermonArchive.omitted.label'))}}${b.reason === '' ? '' : ` --- ${latexEscape(t('sermonArchive.omitted.reason', { reason: b.reason }))}`}`;
  const inner = blocks(b.c, ctx, depth);
  return [
    '\\begin{quote}\\small',
    `\\noindent ${head}${inner === '' ? '' : `\\par\\noindent ${inner}`}`,
    source === '' ? '' : `\\par\\noindent\\emph{${latexEscape(t('sermonArchive.omitted.source'))}} ${source}`,
    '\\end{quote}'
  ].filter((s) => s !== '').join('\n');
}

/* -- 2026-12-23: the cover with the series picture ------------------------------------------------------------------------ */

/** The file name the cover expects next to the `.tex` (the package path, else the uploaded name), as plain ASCII. */
export function coverFileName(p: Picture): string {
  const raw = p.package !== '' ? (p.package.split('/').pop() ?? '') : p.file?.name ?? '';
  const ext = (/\.(jpe?g|png|pdf)$/i.exec(raw)?.[0] ?? (p.file?.mime === 'image/png' ? '.png' : '.jpg')).toLowerCase();
  const base = raw.replace(/\.[^.]+$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[łŁ]/g, 'l') // i18n-ignore — ASCII file name
    .replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${base || 'okladka'}${ext}`; // i18n-ignore — file name
}

/**
 * A COVER: the picture of the series (when its file lies next to the `.tex` — `\IfFileExists`, so the document still compiles
 * without it), title, subtitle, the structure, author and date; caption and credit small below. `null` picture: `\maketitle`.
 */
export function coverLatex(at: PictureAt | null, title: string, subtitle: string, over: string, author: string, date: string): string {
  if (at === null) return '\\maketitle';
  const p = at.picture;
  const file = coverFileName(p);
  const under = [p.caption, p.credit].filter((s) => s !== '').map(latexEscape).join(' · ');
  return [
    `% ${t('sermonArchive.latex.coverFile', { name: file })}`,
    '\\begin{titlepage}',
    '\\centering',
    `\\IfFileExists{${file}}{\\includegraphics[width=\\textwidth,height=0.55\\textheight,keepaspectratio]{${file}}\\par\\vspace{1.5em}}{}`,
    `{\\Huge\\bfseries ${latexEscape(title)}\\par}`,
    subtitle === '' ? '' : `\\vspace{0.6em}{\\Large ${latexEscape(subtitle)}\\par}`,
    over === '' ? '' : `\\vspace{0.6em}{\\large\\emph{${latexEscape(over)}}\\par}`,
    '\\vfill',
    author === '' ? '' : `{\\large ${latexEscape(author)}\\par}`,
    date === '' ? '' : `{${latexEscape(date)}\\par}`,
    under === '' ? '' : `\\vspace{1em}{\\footnotesize ${under}\\par}`,
    '\\end{titlepage}'
  ].filter((s) => s !== '').join('\n');
}

/** The picture of a structure (project) itself. */
function projectPicture(project: LibEntry): PictureAt | null {
  const picture = readPicture(project.data);
  return picture === null ? null : { picture, owner: project.id, level: 'project' };
}

/** The picture a text shows (own, its day, its structure) — the places come from the store when it lists its entries. */
function pictureFor(entry: LibEntry, look: Lookup): PictureAt | null {
  const places = typeof (look as Partial<SermonLook>).all === 'function' ? placesOf(entry.id, look as SermonLook) : [];
  return pictureOfText(entry, places, look);
}

/** Eine Zelle einer Aussage: Text im Zapis, Verweise als ihr Name mit Stelle. */
function cellLatex(cell: Cell, ctx: Ctx): string {
  return cell.map((run) => ('ref' in run ? latexEscape(refLabel(run.ref, run.locator ?? '', ctx.look)) : inlines(parseInline(run.text), ctx))).join('');
}

/** Eine Aussage: Absätze, Listen, eine Tabelle (tabular, jede Spalte gleich breit). */
function statementLatex(entry: LibEntry, key: string, ctx: Ctx, depth: 0 | 1): string {
  const out: string[] = [];
  for (const block of blocksOf(entry.data, key)) {
    if (block.type === 'paragraph') { out.push(blocks(parseMarkup(block.text), ctx, depth)); continue; }
    if (block.type === 'table') {
      const width = Math.max(1, block.columns.length, ...block.rows.map((r) => r.length));
      const col = `p{${(0.9 / width).toFixed(3)}\\linewidth}`;
      const head = block.columns.some((c) => c !== '') ? [`${block.columns.map((c) => `\\textbf{${latexEscape(c)}}`).join(' & ')} \\\\`, '\\hline'] : [];
      out.push([
        `\\begin{tabular}{|${Array.from({ length: width }, () => col).join('|')}|}`, '\\hline', ...head,
        ...block.rows.map((row) => `${Array.from({ length: width }, (_, k) => cellLatex(row[k] ?? [], ctx)).join(' & ')} \\\\ \\hline`),
        '\\end{tabular}'
      ].join('\n'));
      continue;
    }
    const env = block.type === 'ordered' ? 'enumerate' : 'itemize';
    out.push(`\\begin{${env}}\n${block.items.map((cell) => `  \\item ${cellLatex(cell, ctx)}`).join('\n')}\n\\end{${env}}`);
  }
  return `\\begin{quote}\n${out.join('\n\n')}\n\\end{quote}`;
}

/** Die Sprache des Satzes — die der Anwendung (Silbentrennung, „Spis treści“). */
const BABEL = { en: 'english', de: 'ngerman', pl: 'polish' } as const;

export const PREAMBLE = (kind: 'article' | 'book') => [
  `\\documentclass[11pt,a4paper${kind === 'book' ? ',openany' : ''}]{${kind}}`,
  /* 2026-11-15 — pdflatex: T1 und Latin Modern; lualatex: fontspec (sonst fehlen ą, ę, ł … in den Type-1-Schriften). */
  '\\usepackage{iftex}',
  '\\ifPDFTeX',
  '  \\usepackage[utf8]{inputenc}',
  '  \\usepackage[T1]{fontenc}',
  '  \\usepackage{lmodern}',
  '\\else',
  '  \\usepackage{fontspec}',
  '\\fi',
  `\\usepackage[${BABEL[appLang()]}]{babel}`,
  '\\usepackage{amsmath,amssymb}',
  '\\usepackage{microtype}',
  /* 2026-12-23 — the cover picture (`coverLatex`). */
  '\\usepackage{graphicx}',
  '\\usepackage[hidelinks]{hyperref}',
  '\\usepackage{enumitem}',
  '\\setlist{itemsep=0.2em}',
  '\\frenchspacing'
].join('\n');


/** Was über einem Text steht: Art, Datum, Anlass, Ort, Lesungen. */
function metaLine(d: LibEntry['data'], look: Lookup): string {
  const meta = [textTypeName(d, look), str(d, 'date'), str(d, 'occasion'), str(d, 'place')].filter((s) => s.trim() !== '');
  const readings = str(d, 'readings');
  /* 2026-10-23 — die eigenen Felder seines Rodzaj tekstu. */
  const fields = typeLines(d, look).map((one) => `\\par\\noindent ${latexEscape(one.label)}: ${latexEscape(one.value)}`);
  return [
    meta.length > 0 ? `\\noindent\\textsc{${latexEscape(meta.join(' · '))}}` : '',
    readings !== '' ? `\\par\\noindent ${latexEscape(t('scriptorium.article.readings'))} ${latexEscape(readings)}` : '',
    ...fields
  ].filter(Boolean).join('\n');
}

/**
 * 2026-10-21 — DER PLAN als verschachtelte Aufzählung: Hauptgedanken
 * nummeriert, darunter, was zu ihnen gehört; Quellen als Fussnoten, ein
 * eingebettetes Zitat als `quotation` im Punkt.
 */
export function planLatex(points: readonly PlanPoint[], ctx: Ctx): string {
  const out: string[] = [];
  let open = -1;
  const indent = (level: number) => '  '.repeat(level + 1);
  for (const point of points) {
    while (open < point.depth) { open += 1; out.push(`${indent(open - 1)}\\begin{enumerate}${open === 0 ? '' : '[label*=.\\arabic*]'}`); }
    while (open > point.depth) { out.push(`${indent(open - 1)}\\end{enumerate}`); open -= 1; }
    const parsed = parseMarkup(point.text);
    const single = parsed.length === 1 && parsed[0].t === 'p' ? inlines(parsed[0].c, ctx) : blocks(parsed, ctx, 1);
    out.push(`${indent(open)}\\item ${single}`);
  }
  while (open >= 0) { out.push(`${indent(open - 1)}\\end{enumerate}`); open -= 1; }
  return out.join('\n');
}

/** 2026-12-23 — the plan with its building blocks opened (`flatPlan`), as plan points for `planLatex`. */
export function inlinedPlan(entry: LibEntry, look: Lookup): PlanPoint[] {
  return flatPlan(entry, look).map((p) => ({ id: p.id, text: p.text, depth: p.depth, kind: p.kind === 'block' ? 'thought' : p.kind, note: '' }));
}

/** Ein Text im Körper — für einen eigenen Artikel oder als Kapitel eines Buches. */
function textBody(entry: LibEntry, ctx: Ctx, depth: 0 | 1): string {
  const d = entry.data;
  /* 2026-12-23 — building blocks inlined: the block's points stand under the point that takes it, its skip and order kept. */
  const points = inlinedPlan(entry, ctx.look);
  const plan = points.length === 0 ? '' : `${depth === 0 ? '\\section*' : '\\subsection*'}{${latexEscape(t('scriptorium.sermon.plan'))}}\n${planLatex(points, ctx)}\n\n`;
  const body = plan + blocks(parseMarkup(str(d, 'body')), ctx, depth);
  const further = str(d, 'further').trim() === '' ? ''
    : `\n\n${depth === 0 ? '\\section*' : '\\subsection*'}{${latexEscape(t('scriptorium.article.further'))}}\n${blocks(parseMarkup(str(d, 'further')), ctx, depth)}`;
  return `${body}${further}`;
}

export function sources(ctx: Ctx, heading: string): string {
  const list = ctx.how === undefined ? bibliography(ctx.works, ctx.look) : references(ctx.style ?? 'notes', ctx.works, ctx.look, ctx.how);
  if (list.length === 0) return '';
  return [
    heading,
    '\\begin{itemize}[label={},leftmargin=1.5em,itemindent=-1.5em]',
    ...list.map(({ segs }) => `  \\item ${segsLatex(segs)}.`),
    '\\end{itemize}'
  ].join('\n');
}

/** EIN TEXT als vollständiges Dokument. */
export function textToLatex(entry: LibEntry, look: Lookup, options: { author?: string } = {}): string {
  const d = entry.data;
  const how = howNow(entry, look), ctx = newLatexCtx(look, how?.style ?? 'notes', how, (first) => { textBody(entry, first, 0); });
  const project = look.get(ids(d, 'project')[0] ?? '');
  const body = textBody(entry, ctx, 0);
  /* 2026-12-23 — with a picture of its own or of its series: a cover with it (`coverLatex`). */
  const picture = pictureFor(entry, look);
  const over = project !== undefined ? str(project.data, 'title') : picture?.level === 'project' ? str(look.get(picture.owner)?.data ?? {}, 'title') : '';

  return [
    PREAMBLE('article'),
    '',
    `\\title{${latexEscape(str(d, 'title') || t('common.untitled'))}${str(d, 'subtitle') === '' ? '' : `\\\\\\large ${latexEscape(str(d, 'subtitle'))}`}}`,
    `\\author{${latexEscape(options.author ?? '')}}`,
    `\\date{${latexEscape(str(d, 'date'))}}`,
    '',
    '\\begin{document}',
    coverLatex(picture, str(d, 'title') || t('common.untitled'), str(d, 'subtitle'), over, options.author ?? '', str(d, 'date')),
    picture === null && project !== undefined ? `\\begin{center}\\emph{${latexEscape(str(project.data, 'title'))}}\\end{center}` : '',
    metaLine(d, look),
    '',
    body,
    '',
    sources(ctx, `\\section*{${latexEscape(t('scriptorium.article.sources'))}}`),
    '\\end{document}',
    ''
  ].filter((line, i, all) => !(line === '' && all[i - 1] === '')).join('\n');
}

/**
 * EIN PROJEKT als Buch: Teile aus den Überschriften des Plans, Kapitel aus
 * den Texten in seiner Reihenfolge. Die Fussnoten zählen über das ganze Buch
 * („dz. cyt." gilt ab der ersten vollen Angabe im Buch), die Quellen stehen
 * einmal am Ende. `only`: nur diese Texte (etwa die veröffentlichten).
 */
export function projectToLatex(project: LibEntry, look: Lookup, options: { author?: string; only?: (text: LibEntry) => boolean } = {}): string {
  const d = project.data;
  const ctx: Ctx = { look, state: newCiteState(), works: [] };
  const parts: string[] = [];

  for (const item of outline(d)) {
    if ('heading' in item) {
      parts.push(`\\part*{${latexEscape(item.heading)}}\n\\addcontentsline{toc}{part}{${latexEscape(item.heading)}}`);
      continue;
    }
    const text = look.get(item.text) ?? look.byKey(item.text.replace(/^@/, ''));
    if (text === undefined || text.kind !== 'text' || (options.only !== undefined && !options.only(text))) continue;
    const title = str(text.data, 'title') || t('common.untitled');
    parts.push([
      `\\chapter*{${latexEscape(title)}}`,
      `\\addcontentsline{toc}{chapter}{${latexEscape(title)}}`,
      str(text.data, 'subtitle') === '' ? '' : `\\noindent\\emph{${latexEscape(str(text.data, 'subtitle'))}}\\par\\medskip`,
      metaLine(text.data, look),
      '',
      textBody(text, ctx, 0)
    ].filter((s) => s !== '').join('\n'));
  }

  return [
    PREAMBLE('book'),
    '',
    `\\title{${latexEscape(str(d, 'title') || t('scriptorium.archive.project'))}${str(d, 'subtitle') === '' ? '' : `\\\\\\large ${latexEscape(str(d, 'subtitle'))}`}}`,
    `\\author{${latexEscape(options.author ?? '')}}`,
    '\\date{}',
    '',
    '\\begin{document}',
    /* 2026-12-23 — the structure's picture as the cover of the book. */
    coverLatex(projectPicture(project), str(d, 'title') || t('scriptorium.archive.project'), str(d, 'subtitle'), '', options.author ?? '', ''),
    str(d, 'description') === '' ? '' : `\\begin{abstract}\n${latexEscape(str(d, 'description'))}\n\\end{abstract}`,
    '\\tableofcontents',
    '',
    parts.join('\n\n'),
    '',
    sources(ctx, `\\chapter*{${latexEscape(t('scriptorium.article.sources'))}}\n\\addcontentsline{toc}{chapter}{${latexEscape(t('scriptorium.article.sources'))}}`),
    '\\end{document}',
    ''
  ].filter((line, i, all) => !(line === '' && all[i - 1] === '')).join('\n');
}

/**
 * 2026-10-21 — NUR DER PLAN, für die Kanzel: eine Seite in grösserer Schrift,
 * ohne Titelseite — Titel, Tag und Lesungen oben, die Punkte, die Zitate in
 * vollem Wortlaut, die Quellen klein am Ende. (2026-10-23: die Komentarze an
 * den Punkten sind fort — Komentarze sind Einträge in Nauka.)
 */
export function planToLatex(entry: LibEntry, look: Lookup): string {
  const d = entry.data;
  const ctx: Ctx = { look, state: newCiteState(), works: [] };
  const points = inlinedPlan(entry, look);
  return [
    PREAMBLE('article').replace('[11pt,a4paper', '[14pt,a4paper').replace('{article}', '{extarticle}'),
    '\\usepackage[margin=2cm]{geometry}',
    '\\pagestyle{empty}',
    '',
    '\\begin{document}',
    `\\noindent{\\LARGE\\bfseries ${latexEscape(str(d, 'title') || t('common.untitled'))}}\\par\\medskip`,
    metaLine(d, look),
    '',
    planLatex(points, ctx),
    '',
    sources(ctx, `\\vfill\\small\\section*{${latexEscape(t('scriptorium.article.sources'))}}`),
    '\\end{document}',
    ''
  ].filter((line, i, all) => !(line === '' && all[i - 1] === '')).join('\n');
}

/** Der Dateiname: der Titel als ASCII (`suffix`: „-plan"). */
export function latexFileName(entry: LibEntry, suffix = ''): string {
  const base = (str(entry.data, 'title') || entry.kind).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${base || 'tekst'}${suffix}.tex`; // i18n-ignore — Dateiname
}

/** Die Schlüssel, die ein Text nennt, aber die Bibliothek nicht hat — vor dem Export zu sagen. */
export function missingKeys(entry: LibEntry, look: Lookup): string[] {
  const missing = new Set<string>();
  /* 2026-10-21 — alles im Zapis: auch die Punkte des Plans. */
  for (const source of markupsOf(entry)) {
    walkBlocks(parseMarkup(source),
      (b) => { if (b.t === 'embed' && refTarget(look, b.key) === undefined) missing.add(b.key); },
      (i) => { if (i.t === 'cite') for (const item of i.items) if (refTarget(look, item.key) === undefined) missing.add(item.key); });
  }
  return [...missing];
}

/** 2026-11-15 — ein neuer Zustand für einen Druck (Fussnoten zählen über das ganze Dokument). */
export function newLatexCtx(look: Lookup, style: 'notes' | 'authorYear' = 'notes', how?: How, body?: (ctx: Ctx) => void): Ctx {
  const fresh = (now?: How): Ctx => ({ look, state: newCiteState(), works: [], style, ...(now === undefined ? {} : { how: now }) });
  if (how === undefined || style !== 'authorYear' || body === undefined) return fresh(how);
  /* 2026-12-31 — "2007a" is known only when every work is: the text is read once before */
  const first = fresh(how);
  body(first);
  return fresh({ ...how, letters: yearLetters(first.works, look) });
}

