/**
 * FETCHING — A PAGE READ AS A ROW OF EVENTS: an element opens, an element closes, words. A reader of our own, so that nothing of a foreign page is ever
 * handed to the browser: no element is made of it, so nothing in it can run, load, be styled or ask anybody anything. Whatever is no words (scripts,
 * styles, comments, frames, drawings) is stepped over. It goes through the page once, from the beginning to the end, whatever stands in it.
 *
 * Pure. Check: `scripts/app-fetch-check.mjs`.
 */
import { owns } from './clean';

export interface HtmlSink {
  open(tag: string, attr: (name: string) => string | undefined): void;
  close(tag: string): void;
  text(words: string): void;
}

/** What stands between the opening and the closing of these is no text of the page. */
const RAW: ReadonlySet<string> = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript', 'template', 'svg', 'math', 'object', 'audio', 'video', 'canvas']);
/** Elements that have no end. */
export const VOID: ReadonlySet<string> = new Set(['area', 'base', 'basefont', 'bgsound', 'br', 'col', 'embed', 'frame', 'hr', 'img', 'input', 'keygen', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

const NAMED: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', shy: '\u00ad', ensp: '\u2002', emsp: '\u2003', thinsp: '\u2009', zwnj: '\u200c', zwj: '\u200d',
  ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', lsaquo: '‹', rsaquo: '›', ldquo: '“', rdquo: '”', bdquo: '„', lsquo: '‘', rsquo: '’', sbquo: '‚',
  dagger: '†', Dagger: '‡', middot: '·', bull: '•', sect: '§', para: '¶', copy: '©', reg: '®', deg: '°', acute: '´', prime: '′', Prime: '″', times: '×', minus: '−',
  oacute: 'ó', Oacute: 'Ó', aogon: 'ą', Aogon: 'Ą', cacute: 'ć', Cacute: 'Ć', eogon: 'ę', Eogon: 'Ę', lstrok: 'ł', Lstrok: 'Ł', nacute: 'ń', Nacute: 'Ń', sacute: 'ś', Sacute: 'Ś', // i18n-ignore
  zacute: 'ź', Zacute: 'Ź', zdot: 'ż', Zdot: 'Ż', aelig: 'æ', AElig: 'Æ', oelig: 'œ', OElig: 'Œ', aacute: 'á', Aacute: 'Á', eacute: 'é', Eacute: 'É', iacute: 'í', Iacute: 'Í', // i18n-ignore
  uacute: 'ú', Uacute: 'Ú', yacute: 'ý', Yacute: 'Ý', auml: 'ä', Auml: 'Ä', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', euml: 'ë', iuml: 'ï', szlig: 'ß', agrave: 'à', egrave: 'è', // i18n-ignore
  igrave: 'ì', ograve: 'ò', ugrave: 'ù', acirc: 'â', ecirc: 'ê', icirc: 'î', ocirc: 'ô', ucirc: 'û', ccedil: 'ç', Ccedil: 'Ç', ntilde: 'ñ' // i18n-ignore
};
/** The numbers 128 to 159 mean the signs of windows-1252, as every browser reads them. */
const C1 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

export function entities(raw: string): string {
  if (!raw.includes('&')) return raw;
  return raw.replace(/&(?:#(\d{1,8})|#x([\da-f]{1,6})|([a-z][a-z\d]{1,30}));?/gi, (all: string, dec?: string, hex?: string, name?: string) => {
    if (name !== undefined) return all.endsWith(';') ? (owns(NAMED, name) ? NAMED[name]! : all) : all;
    const n = dec !== undefined ? Number(dec) : parseInt(hex!, 16);
    if (n >= 0x80 && n <= 0x9f) return C1[n - 0x80]!;
    return n === 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff) ? '\ufffd' : String.fromCodePoint(n);
  });
}

const isBlank = (c: number): boolean => c === 32 || (c >= 9 && c <= 13);
const isLetter = (c: number): boolean => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
const closers = new Map<string, RegExp>();

export function walkHtml(src: string, sink: HtmlSink): void {
  const n = src.length;
  let at = 0;
  const say = (from: number, to: number): void => { if (to > from) sink.text(entities(src.slice(from, to))); };
  while (at < n) {
    const lt = src.indexOf('<', at);
    if (lt < 0) { say(at, n); return; }
    const c = src.charCodeAt(lt + 1), closing = c === 47;
    if (c === 33 || c === 63) {
      say(at, lt);
      const comment = src.startsWith('<!--', lt), end = comment ? src.indexOf('-->', lt + 2) : src.indexOf('>', lt + 2);
      if (end < 0) return;
      at = end + (comment ? 3 : 1);
      continue;
    }
    if (!isLetter(closing ? src.charCodeAt(lt + 2) : c)) { say(at, lt + 1); at = lt + 1; continue; }
    say(at, lt);
    let i = lt + (closing ? 2 : 1);
    const nameAt = i;
    while (i < n && !isBlank(src.charCodeAt(i)) && src[i] !== '>' && src[i] !== '/') i += 1;
    const tag = src.slice(nameAt, Math.min(i, nameAt + 60)).toLowerCase();
    /* The attributes: only where they stand is noted; one is read when somebody asks for it. */
    const found: [number, number, number, number][] = [];
    for (;;) {
      while (i < n && (isBlank(src.charCodeAt(i)) || src[i] === '/')) i += 1;
      if (i >= n) return;
      if (src[i] === '>') break;
      const a = i;
      i += 1;
      while (i < n && !isBlank(src.charCodeAt(i)) && src[i] !== '=' && src[i] !== '>' && src[i] !== '/') i += 1;
      const b = i;
      while (i < n && isBlank(src.charCodeAt(i))) i += 1;
      if (src[i] !== '=') { if (found.length < 60) found.push([a, b, b, b]); continue; }
      i += 1;
      while (i < n && isBlank(src.charCodeAt(i))) i += 1;
      const quote = src[i];
      if (quote === '"' || quote === "'") {
        const end = src.indexOf(quote, i + 1);
        if (end < 0) return;
        if (found.length < 60) found.push([a, b, i + 1, end]);
        i = end + 1;
      } else {
        const v = i;
        while (i < n && !isBlank(src.charCodeAt(i)) && src[i] !== '>') i += 1;
        if (found.length < 60) found.push([a, b, v, i]);
      }
    }
    at = i + 1;
    if (closing) { sink.close(tag); continue; }
    if (RAW.has(tag)) {
      /* `<svg/>` ends at once; a script does not, whatever stands before its bracket. */
      if ((tag === 'svg' || tag === 'math') && src[i - 1] === '/') continue;
      let end = closers.get(tag);
      if (end === undefined) { end = new RegExp(`</${tag}(?=[\\s/>])`, 'gi'); closers.set(tag, end); }
      end.lastIndex = at;
      if (end.exec(src) === null) return;
      /* the bracket is looked for once: many closings without one must not cost a search each */
      const bracket = src.indexOf('>', end.lastIndex);
      if (bracket < 0) return;
      at = bracket + 1;
      continue;
    }
    sink.open(tag, (name) => {
      const hit = found.find(([a, b]) => b - a === name.length && src.slice(a, b).toLowerCase() === name);
      return hit === undefined ? undefined : entities(src.slice(hit[2], Math.min(hit[3], hit[2] + 4000)));
    });
  }
}
