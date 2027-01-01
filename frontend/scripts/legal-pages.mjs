/**
 * THE LEGAL PAGES OUT OF ONE SOURCE: `documentation/recreatio/LEGAL-TEXTS.md`, sections C, D and E, become the static pages
 * `public/prywatnosc/`, `public/regulamin/` and `public/ochrona-dzieci/` — without a script, like `public/usun-konto/`, so
 * that a store, a search engine and a person without JavaScript can read them. Polish first, English below.
 *
 *   node scripts/legal-pages.mjs        writes the three pages (`npm run app:legal`)
 *
 * The day they come into force stands in `src/app/agreement/terms.json`, beside the version of the terms the app asks for. The
 * pages lie in git; the build only copies them. `app-legal-check.mjs` fails when a page is not what this script makes.
 *
 * It reads just what the texts use: headings, paragraphs, lists, tables, **bold** and [links](…). Anything else is an error,
 * so that no sign of the markup, no gap that was left open and no foreign mail address ever stands on a page.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = fileURLToPath(new URL('..', import.meta.url));
export const SOURCE = join(HERE, '../documentation/recreatio/LEGAL-TEXTS.md');
export const TERMS = join(HERE, 'src/app/agreement/terms.json');
export const PUBLIC = join(HERE, 'public');

/** The four pages in the order of their links, with their short names. */
export const PAGES = [
  { path: 'prywatnosc', section: 'C', pl: 'Prywatność', en: 'Privacy', description: 'Jakie dane REcreatio przechowuje, co jest zaszyfrowane i jakie masz prawa. Privacy policy in Polish and English.' },
  { path: 'regulamin', section: 'D', pl: 'Regulamin', en: 'Terms', description: 'Zasady korzystania z REcreatio: konto, treści, zgłaszanie i reklamacje. Terms of use in Polish and English.' },
  { path: 'ochrona-dzieci', section: 'E', pl: 'Ochrona dzieci', en: 'Protection of children', description: 'Standardy ochrony dzieci w REcreatio, zgłaszanie i osoba kontaktowa. Child safety standards in Polish and English.' },
  { path: 'usun-konto', section: null, pl: 'Usunięcie konta', en: 'Deleting your account', description: '' }
];

const MONTHS = {
  pl: ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
};
export const dayIn = (iso, lang) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[lang][m - 1]} ${y}`; };

/** The one mail address of the service: another one on these pages is a slip of the pen. */
const MAIL = 'kontakt@recreatio.pl';

/** What the texts must not hold, and what it is. Looked for in the words, not in the address of a link. */
const REFUSED = [
  [/@@/, 'a gap that was left open'],
  [/[{}]/, 'a placeholder nobody has filled'],
  [/</, 'an HTML tag or an address in angle brackets'],
  [/~~/, 'struck text'],
  [/(^|[^\p{L}\d_])_+[^_\s][^_]*_/u, 'text between underscores'],
  [/!\[/, 'a picture'],
  [/\\/, 'a backslash'],
  [/&#?\w+;/, 'an HTML entity']
];

function refuse(raw) {
  const words = raw.replace(/\]\([^)\s]*\)/g, ']');
  for (const [sign, what] of REFUSED) if (sign.test(words)) throw new Error(`legal pages: ${what} in "${raw}"`);
  if (/@@|[{}<]/.test(raw)) throw new Error(`legal pages: an address that is not finished in "${raw}"`);
  for (const [mail] of raw.matchAll(/[^\s()[\]:<>,;"„”“]*@[^\s()[\]?<>,;"„”“]*/g)) {
    if (mail.replace(/[.!:]+$/, '') !== MAIL) throw new Error(`legal pages: "${mail}" is not the mail address of the service (${MAIL})`);
  }
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function link(text, to) {
  /* An address of the app itself stays on this origin: inside the Android app it opens there and not in the browser. `_top`: the app shows these pages in a frame. */
  const own = to.replace(/^https:\/\/recreatio\.pl(?=\/)/, '');
  if (own.startsWith('/#')) return `<a href="${esc(own)}" target="_top">${text}</a>`;
  if (own.startsWith('mailto:') && own.slice(7).split('?')[0] !== MAIL) throw new Error(`legal pages: "${to}" is not the mail address of the service (${MAIL})`);
  if (/^(\/|#|mailto:|tel:)/.test(own)) return `<a href="${esc(own)}">${text}</a>`;
  if (/^https:\/\//.test(own)) return `<a href="${esc(own)}" target="_blank" rel="noopener">${text}</a>`;
  throw new Error(`legal pages: the address "${to}" is not one a page may name`);
}

function inline(raw) {
  refuse(raw);
  const out = esc(raw)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, to) => link(text, to.replace(/&amp;/g, '&')))
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  if (/\*|`|\]\(|\[/.test(out.replace(/<[^>]*>/g, ''))) throw new Error(`legal pages: a sign of the markup is left in "${raw}"`);
  return out;
}

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

/** One language half: its title, the line under it, and the rest as HTML. `level`: the heading of the title (its sections stand one below). */
export function half(markdown, level) {
  const lines = markdown.replace(/\r/g, '').split('\n');
  const out = [];
  let title = null, meta = null;
  for (let i = 0; i < lines.length;) {
    const line = lines[i].trimEnd();
    if (line === '') { i += 1; continue; }
    if (/^\s/.test(line)) throw new Error(`legal pages: an indented line "${line}"`);
    const head = /^(#{1,3}) (.+)$/.exec(line);
    if (head !== null) {
      const depth = head[1].length;
      if ((title === null) !== (depth === 1)) throw new Error(`legal pages: the heading "${line}" stands in the wrong place`);
      if (depth === 1) title = inline(head[2]); else out.push(`<h${level + depth - 1}>${inline(head[2])}</h${level + depth - 1}>`);
      i += 1; continue;
    }
    if (title === null) throw new Error(`legal pages: "${line}" stands before the title`);
    if (meta === null && /^\*[^*].*\*$/.test(line)) { meta = inline(line.slice(1, -1)); i += 1; continue; }
    if (line.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) { rows.push(cells(lines[i])); i += 1; }
      const [names, rule, ...body] = rows;
      if (rule === undefined || !rule.every((c) => /^:?-+:?$/.test(c)) || body.some((r) => r.length !== names.length)) throw new Error(`legal pages: a table that is not whole ("${names.join(' | ')}")`);
      out.push(`<div class="scroll" tabindex="0" role="region" aria-label="${esc(names.join(', '))}">\n<table>\n<thead><tr>${names.map((c) => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead>\n<tbody>\n${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('\n')}\n</tbody>\n</table>\n</div>`);
      continue;
    }
    const kind = /^- /.test(line) ? 'ul' : /^\d+\. /.test(line) ? 'ol' : null;
    if (kind !== null) {
      const mark = kind === 'ul' ? /^- / : /^\d+\. /;
      const items = [];
      while (i < lines.length && mark.test(lines[i])) { items.push(lines[i].replace(mark, '')); i += 1; }
      if (i < lines.length && lines[i].trim() !== '') throw new Error(`legal pages: the line "${lines[i]}" goes on after a list; one point is one line, and an empty line ends the list`);
      out.push(`<${kind}>\n${items.map((t) => `<li>${inline(t)}</li>`).join('\n')}\n</${kind}>`);
      continue;
    }
    if (/^([#*+>]|---|===|```|\d+\))\s?/.test(line) && !line.startsWith('**')) throw new Error(`legal pages: this markup is not known here: "${line}"`);
    const text = [];
    while (i < lines.length && lines[i].trim() !== '' && !/^(#|\||- |\d+\. )/.test(lines[i])) {
      if (/^([*+] |>|---|===|```|\d+\))/.test(lines[i])) throw new Error(`legal pages: this markup is not known here: "${lines[i]}"`);
      text.push(lines[i].trim()); i += 1;
    }
    out.push(`<p>${inline(text.join(' '))}</p>`);
  }
  if (title === null || meta === null || out.length === 0) throw new Error('legal pages: a half without its title, its line of the day or its text');
  return { title, meta, html: out.join('\n') };
}

/** The text below `### C.1 …` up to the next heading of the file itself (or the line between two sections). */
export function sectionOf(source, name) {
  const at = source.replace(/\r/g, '');
  const start = new RegExp(`^### ${name.replace('.', '\\.')} .*$`, 'm').exec(at);
  if (start === null) throw new Error(`legal pages: section ${name} is missing`);
  const rest = at.slice(start.index + start[0].length);
  const end = /^(### [A-Z]\.\d|## [A-Z]\. |---$)/m.exec(rest);
  return end === null ? rest : rest.slice(0, end.index);
}

const plain = (html) => html.replace(/<[^>]*>/g, '');
const links = (here, lang) => PAGES.filter((p) => p.path !== here).map((p) => `<a href="/${p.path}/${lang === 'en' && p.section !== null ? '#english' : ''}">${p[lang]}</a>`).join('\n      ');

/** `path → HTML` of the three pages. */
export function legalPages(source = readFileSync(SOURCE, 'utf8'), terms = JSON.parse(readFileSync(TERMS, 'utf8'))) {
  const from = terms.versions[terms.versions.length - 1].from;
  const pages = new Map();
  for (const page of PAGES) {
    if (page.section === null) continue;
    const pl = half(sectionOf(source, `${page.section}.1`).replaceAll('{DATA}', dayIn(from, 'pl')), 1);
    const en = half(sectionOf(source, `${page.section}.2`).replaceAll('{DATE}', dayIn(from, 'en')), 2);
    /* A part in German, where there is one (C.3). */
    const de = source.replace(/\r/g, '').includes(`\n### ${page.section}.3 `) ? half(sectionOf(source, `${page.section}.3`), 2) : null;
    pages.set(page.path, `<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${plain(pl.title)} — REcreatio</title>
  <meta name="description" content="${esc(page.description)}" />
  <link rel="icon" href="/logo/favicon.ico" />
  <link rel="stylesheet" href="/legal.css" />
</head>
<!-- Made by scripts/legal-pages.mjs from documentation/recreatio/LEGAL-TEXTS.md: change the text there. -->
<body>
<main>
  <div class="top">
    <a class="brand" href="/#/" target="_top">REcreatio</a>
    <a href="#english" lang="en" hreflang="en">English</a>
  </div>
  <nav class="pages" aria-label="Zasady i prywatność">
      ${links(page.path, 'pl')}
  </nav>

<h1>${pl.title}</h1>
<p class="meta">${pl.meta}</p>
${pl.html}

<hr />

<section id="english" lang="en" aria-labelledby="english-title">
<h2 class="title" id="english-title">${en.title}</h2>
<p class="meta">${en.meta}</p>
${en.html}
  <nav class="pages" aria-label="Terms and privacy">
      ${links(page.path, 'en')}
  </nav>
</section>${de === null ? '' : `
<section id="deutsch" lang="de" aria-labelledby="deutsch-title">
<h2 id="deutsch-title">${de.title}</h2>
<p class="meta">${de.meta}</p>
${de.html}
</section>`}
</main>
</body>
</html>
`);
  }
  return pages;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const [path, html] of legalPages()) {
    const file = join(PUBLIC, path, 'index.html');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
    console.log(`${path}/index.html`);
  }
}
