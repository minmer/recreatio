/**
 * FETCHING — THE TEMPLATES: which website has which edition, how its address is made from a place, how the passage is recognised there. They are DATA and
 * come from the service (`Library/FetchSources.cs`, 0172), written only by its operator; nothing about any website stands in the code. The same limits
 * are asked by the service when one is written (`https`, one fixed host, never a host of ours or of an inner network, sizes); here they are asked again,
 * because what arrives is only believed after it was looked at.
 *
 * Pure. Check: `scripts/app-fetch-check.mjs`; the vectors shared with the service: `scripts/fixtures/fetch-sources.json`.
 */
import { owns } from './clean';
import { isObject } from '../../core/jsonKit';

/** One switch for each source: only the link · only the operator · everybody (then it says who allowed it, and when). */
export const USES_OF_SOURCE = ['link', 'me', 'allowed'] as const;
export type SourceUse = (typeof USES_OF_SOURCE)[number];
export const TEMPLATE_KINDS = ['bible', 'work', 'office'] as const;

/** A sign on the page that something is there: an element, and one of its attributes or its words, as they have to be. */
export interface Sign { readonly at: Selector; readonly attr?: string; readonly is: string }
/** One element: its tag, classes, id and attributes. Never what stands around it. */
export interface Selector { readonly tag?: string; readonly tests: readonly { readonly attr: string; readonly how: 'is' | 'word' | 'wordStart' | 'start' | 'has' | 'there'; readonly value: string }[] }

export interface ReadRules {
  readonly url: string;
  /** `browser`: the website lets a browser read it. `app`: only the app on the phone can, by the request of the system. */
  readonly way: 'browser' | 'app';
  readonly as: 'html' | 'json';
  /** Where in the JSON the page stands; and what has to stand elsewhere in it (its title). */
  readonly take: readonly string[];
  readonly titled?: { readonly take: readonly string[]; readonly is: string };
  /** The signs that this is the page that was asked for: all of them. */
  readonly signs: readonly Sign[];
  /** Only words inside one of these count (nothing given: the whole page). */
  readonly inside: readonly string[];
  readonly leave: readonly Selector[];
  /** Where a verse begins: the number is the text of the element, or stands in one of its attributes. */
  readonly mark?: { readonly at: Selector; readonly attr?: string; readonly is: string };
  /** Where the passage is over; when it is given, a page without it is not whole. */
  readonly end?: Selector;
  /** A prayer of the hours: where its parts begin, by the names of the website, and how a psalm is announced. */
  readonly parts?: { readonly at: Selector; readonly attr: string; readonly names: Readonly<Record<string, string>>; readonly psalm: readonly string[] };
  readonly charset?: string;
}
export interface WorkPages { readonly title: string; readonly author: string; readonly home?: string; readonly pages: readonly { readonly place: string; readonly page: string }[] }
/** What the small check found when it was last right: how many verses, how many letters, and a mark of the words. Never the words. */
export interface Expected { readonly place: string; readonly verses: number; readonly letters: number; readonly mark: string }
export interface Template {
  readonly key: string;
  readonly of: (typeof TEMPLATE_KINDS)[number];
  readonly name: string;
  readonly edition: string;
  readonly lang: string;
  readonly site: string;
  readonly use: SourceUse;
  readonly allowed?: { readonly by: string; readonly on: string };
  readonly rights: { readonly state: string; readonly print: boolean; readonly live: boolean; readonly says: string };
  readonly link: string;
  readonly home?: string;
  /** To listen to: a link and never anything else. */
  readonly listen: boolean;
  /** Books by their OSIS name, as the website writes them. */
  readonly books: Readonly<Record<string, string>>;
  /** Books whose spelling nobody has tried on the website yet: until then their link leads to the start of the edition. */
  readonly unsure: readonly string[];
  /** The page of a book with one chapter is named without its number. */
  readonly single: boolean;
  readonly blank: string;
  readonly psalms: 'hebrew' | 'vulgate';
  /** Places this edition counts in another way: only the link. */
  readonly not: readonly string[];
  /** Titles and ISBNs of the same edition in a library: there it is not offered twice. */
  readonly same: readonly string[];
  readonly works: readonly WorkPages[];
  /** The hours by our names, as the website writes them; and until when it is open. */
  readonly hours: Readonly<Record<string, string>>;
  readonly nextFrom: number;
  readonly read?: ReadRules;
  readonly expects: readonly Expected[];
  /** What the last check said; `false`: everybody gets the link. */
  readonly checked?: { readonly ok: boolean; readonly at: string };
}

export const MOST_BYTES = 64 * 1024;
export const MOST_SOURCES = 60;

/* -- Hosts and addresses ---------------------------------------------------------------------------------------------------------------- */

const HOST = /^(?=.{4,100}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
/** Names that lead into a house, never to a website of others; and our own. */
const INNER = /(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|private|arpa|onion|box|(?:nip|sslip|xip)\.io|localtest\.me|lvh\.me|recreatio\.pl)$/;
export const siteOk = (site: string): boolean => HOST.test(site) && !INNER.test(site);

const HOLES = new Set(['book', 'c', 'v', 'verses', 'page', 'title', 'author', 'yy', 'yyyy', 'mm', 'dd', 'roman', 'hour', 'office']);
/** An address of a template: `https`, the one host, holes only behind it. */
export function patternOk(pattern: string, site: string): boolean {
  return pattern.length <= 500 && pattern.startsWith(`https://${site}/`) && !/[\s\\<>"^`|\u0000-\u001f\u007f]/.test(pattern) && !/\/\.\.?(?:\/|$)/.test(pattern)
    && [...pattern.matchAll(/\{([^{}]*)\}/g)].every((m) => HOLES.has(m[1]!)) && !/[{}]/.test(pattern.replace(/\{[a-z]+\}/g, ''));
}
/** The holes filled; what goes in is written so that it stays one piece of the path. `null`: a hole nobody can fill, or an address that leads elsewhere. */
export function fillAddress(pattern: string, values: Readonly<Record<string, string>>, site: string, blank = '_'): string | null {
  let lost = false;
  const url = pattern.replace(/\{([a-z]+)\}/g, (_, name: string) => {
    const v = owns(values, name) ? values[name]! : '';
    if (v === '') { lost = true; return ''; }
    return encodeURIComponent(v.replace(/ /g, blank)).replace(/%2F/g, '/').replace(/%2C/g, ',').replace(/%20/g, '%20');
  });
  if (lost || /\/\.\.?(?:\/|$)/.test(url)) return null;
  return addressOk(url, site) ? url : null;
}
/** Is this really an address of that website, and nothing else? */
export function addressOk(url: string, site: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === site && u.port === '' && u.username === '' && u.password === '' && siteOk(site);
  } catch { return false; }
}

/* -- Elements --------------------------------------------------------------------------------------------------------------------------- */

const PIECE = /^(?:\.([\w-]{1,60})(\*?)|#([\w-]{1,60})|\[([a-z][\w-]{0,40})(?:([\^*]?=)([^\][]{0,200}))?\])/i;
/** `span.num`, `p[data-chapter={c}]`, `.A4srod*`, `a[name]`, `[style*=red]`: one element, no way from one to another. */
export function readSelector(text: string): Selector | null {
  const head = /^(?:\*|[a-z][a-z0-9-]{0,30})?/i.exec(text)![0], tests: Selector['tests'][number][] = [];
  let rest = text.slice(head.length);
  while (rest !== '') {
    const m = PIECE.exec(rest);
    if (m === null || tests.length >= 6) return null;
    if (m[1] !== undefined) tests.push({ attr: 'class', how: m[2] === '*' ? 'wordStart' : 'word', value: m[1] });
    else if (m[3] !== undefined) tests.push({ attr: 'id', how: 'is', value: m[3] });
    else tests.push({ attr: m[4]!.toLowerCase(), how: m[5] === undefined ? 'there' : m[5] === '^=' ? 'start' : m[5] === '*=' ? 'has' : 'is', value: m[6] ?? '' });
    rest = rest.slice(m[0].length);
  }
  if ((head === '' || head === '*') && tests.length === 0) return null;
  return { ...(head === '' || head === '*' ? {} : { tag: head.toLowerCase() }), tests };
}
export function fits(s: Selector, tag: string, attr: (name: string) => string | undefined): boolean {
  return (s.tag === undefined || s.tag === tag) && s.tests.every((x) => {
    const v = attr(x.attr);
    if (v === undefined) return false;
    switch (x.how) {
      case 'there': return true;
      case 'is': return v === x.value;
      case 'start': return x.value !== '' && v.startsWith(x.value);
      case 'has': return x.value !== '' && v.includes(x.value);
      case 'word': return v.split(/\s+/).includes(x.value);
      default: return v.split(/\s+/).some((w) => w.startsWith(x.value));
    }
  });
}

/* -- Reading one ------------------------------------------------------------------------------------------------------------------------ */

export type Fault = { readonly at: string; readonly why: 'missing' | 'form' | 'host' | 'address' | 'size' | 'selector' | 'allowed' };

/** A template as it is written down; what is wrong with it, by the name of the field. */
export function readTemplate(raw: unknown): { readonly template: Template | null; readonly faults: readonly Fault[] } {
  const faults: Fault[] = [], no = (at: string, why: Fault['why']): void => { faults.push({ at, why }); };
  if (!isObject(raw)) return { template: null, faults: [{ at: '', why: 'form' }] };
  try { if (JSON.stringify(raw).length > MOST_BYTES) return { template: null, faults: [{ at: '', why: 'size' }] }; } catch { return { template: null, faults: [{ at: '', why: 'form' }] }; }
  const line = (o: Readonly<Record<string, unknown>>, key: string, at = key, most = 300): string => {
    const v = o[key];
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string') { no(at, 'form'); return ''; }
    if (v.length > most) no(at, 'size');
    return v.trim();
  };
  const lines = (v: unknown, at: string, most = 400): string[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.length > most || v.some((x) => typeof x !== 'string' || x.length > 300)) { no(at, 'form'); return []; }
    return v as string[];
  };
  const table = (v: unknown, at: string): Record<string, string> => {
    if (v === undefined) return {};
    if (!isObject(v) || Object.keys(v).length > 400 || Object.values(v).some((x) => typeof x !== 'string' || x === '' || x.length > 200)) { no(at, 'form'); return {}; }
    return v as Record<string, string>;
  };
  const one = (text: string, at: string): Selector | undefined => { const s = readSelector(text); if (s === null) { no(at, 'selector'); return undefined; } return s; };

  const key = line(raw, 'key'), site = line(raw, 'site').toLowerCase(), of = TEMPLATE_KINDS.find((k) => k === (raw.of ?? 'bible')), use = USES_OF_SOURCE.find((u) => u === raw.use);
  if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(key)) no('key', key === '' ? 'missing' : 'form');
  if (of === undefined) no('of', 'form');
  if (use === undefined) no('use', raw.use === undefined ? 'missing' : 'form');
  if (!siteOk(site)) no('site', site === '' ? 'missing' : 'host');
  const address = (o: Readonly<Record<string, unknown>>, name: string, at = name, needed = false): string => {
    const v = line(o, name, at, 500);
    if (v === '') { if (needed) no(at, 'missing'); return ''; }
    if (!patternOk(v, site)) no(at, 'address');
    return v;
  };
  for (const f of ['name', 'edition']) if (line(raw, f) === '') no(f, 'missing');
  const link = address(raw, 'link', 'link', true), home = address(raw, 'home');
  const allowed = isObject(raw.allowed) ? { by: line(raw.allowed, 'by', 'allowed.by'), on: line(raw.allowed, 'on', 'allowed.on') } : undefined;
  if (use === 'allowed' && (allowed === undefined || allowed.by === '' || !/^\d{4}-\d\d-\d\d$/.test(allowed.on))) no('allowed', 'allowed');
  const listen = raw.listen === true;
  if (listen && use !== 'link') no('use', 'form');
  const psalms = raw.psalms === 'vulgate' ? 'vulgate' as const : 'hebrew' as const;
  if (raw.psalms !== undefined && raw.psalms !== 'vulgate' && raw.psalms !== 'hebrew') no('psalms', 'form');
  const rights = isObject(raw.rights) ? raw.rights : {}, uses = lines(rights.uses, 'rights.uses');

  const works = (Array.isArray(raw.works) ? raw.works : []).slice(0, 400).flatMap((w: unknown, i): WorkPages[] => {
    const at = `works.${i + 1}`;
    if (!isObject(w) || line(w, 'title', `${at}.title`) === '') { no(at, 'form'); return []; }
    const pages = (Array.isArray(w.pages) ? w.pages : []).slice(0, 400).flatMap((p: unknown) => (isObject(p) && typeof p.place === 'string' && typeof p.page === 'string' && p.page !== '' ? [{ place: p.place, page: p.page }] : (no(`${at}.pages`, 'form'), [])));
    const wHome = address(w, 'home', `${at}.home`);
    return [{ title: line(w, 'title'), author: line(w, 'author', `${at}.author`), ...(wHome === '' ? {} : { home: wHome }), pages }];
  });

  let read: ReadRules | undefined;
  if (raw.read !== undefined) {
    const r = raw.read;
    if (!isObject(r)) no('read', 'form'); else {
      const url = address(r, 'url', 'read.url', true), way = r.way === 'browser' || r.way === 'app' ? r.way : undefined, as = r.as === 'json' ? 'json' as const : 'html' as const;
      if (way === undefined) no('read.way', 'form');
      if (r.as !== undefined && r.as !== 'json' && r.as !== 'html') no('read.as', 'form');
      const take = lines(r.take, 'read.take', 8), titled = isObject(r.titled) ? { take: lines(r.titled.take, 'read.titled', 8), is: line(r.titled, 'is', 'read.titled') } : undefined;
      if (as === 'json' && take.length === 0) no('read.take', 'missing');
      const signs = (Array.isArray(r.signs) ? r.signs : []).slice(0, 6).flatMap((s: unknown): Sign[] => {
        const at = isObject(s) ? one(line(s, 'at', 'read.signs'), 'read.signs') : undefined;
        if (!isObject(s) || at === undefined || line(s, 'is', 'read.signs') === '') { no('read.signs', 'form'); return []; }
        const attr = line(s, 'attr', 'read.signs').toLowerCase();
        return [{ at, ...(attr === '' ? {} : { attr }), is: line(s, 'is') }];
      });
      /* a selector may name the chapter, so it is read once the chapter is known; here it only has to be one */
      const inside = lines(r.inside, 'read.inside', 12), leave = lines(r.leave, 'read.leave', 40).flatMap((x) => one(x, 'read.leave') ?? []);
      for (const x of inside) one(x.replace(/\{[a-z]+\}/g, '1'), 'read.inside');
      const m = isObject(r.mark) ? { at: one(line(r.mark, 'at', 'read.mark'), 'read.mark'), attr: line(r.mark, 'attr', 'read.mark').toLowerCase(), is: line(r.mark, 'is', 'read.mark') || '{v}' } : undefined;
      if (m !== undefined && !m.is.includes('{v}')) no('read.mark', 'form');
      if (of === 'bible' && m === undefined) no('read.mark', 'missing');
      const end = r.end === undefined ? undefined : one(line(r, 'end', 'read.end'), 'read.end');
      const p = isObject(r.parts) ? r.parts : undefined, pAt = p === undefined ? undefined : one(line(p, 'at', 'read.parts'), 'read.parts'), charset = line(r, 'charset', 'read.charset').toLowerCase();
      if (of === 'office' && pAt === undefined) no('read.parts', 'missing');
      read = {
        url, way: way ?? 'app', as, take, ...(titled === undefined ? {} : { titled }), signs, inside, leave,
        ...(m?.at === undefined ? {} : { mark: { at: m.at, ...(m.attr === '' ? {} : { attr: m.attr }), is: m.is } }), ...(end === undefined ? {} : { end }),
        ...(p === undefined || pAt === undefined ? {} : { parts: { at: pAt, attr: line(p, 'attr', 'read.parts') || 'name', names: table(p.names, 'read.parts'), psalm: lines(p.psalm, 'read.parts', 6) } }),
        ...(charset === '' ? {} : { charset })
      };
      /* Without a sign that this is the page that was asked for, another page could pass for it. */
      if (signs.length === 0 && titled === undefined && !inside.some((x) => x.includes('{c}'))) no('read.signs', 'missing');
    }
  }
  const expects = (Array.isArray(raw.expects) ? raw.expects : []).slice(0, 40).flatMap((e: unknown): Expected[] =>
    (isObject(e) && typeof e.place === 'string' && typeof e.verses === 'number' && typeof e.letters === 'number' && typeof e.mark === 'string' ? [{ place: e.place, verses: e.verses, letters: e.letters, mark: e.mark }] : []));
  if (faults.length > 0) return { template: null, faults };
  const checked = isObject(raw.checked) && typeof raw.checked.ok === 'boolean' ? { ok: raw.checked.ok, at: typeof raw.checked.at === 'string' ? raw.checked.at : '' } : undefined;
  return {
    faults, template: {
      key, of: of!, name: line(raw, 'name'), edition: line(raw, 'edition'), lang: line(raw, 'lang') || 'pl', site, use: use!, ...(use === 'allowed' ? { allowed: allowed! } : {}),
      rights: { state: line(rights, 'state', 'rights.state') || 'unclear', print: uses.includes('print'), live: uses.includes('live'), says: line(rights, 'says', 'rights.says', 600) },
      link, ...(home === '' ? {} : { home }), listen, books: table(raw.books, 'books'), unsure: lines(raw.unsure, 'unsure'), single: raw.single === true, blank: raw.blank === '-' ? '-' : raw.blank === '' ? '' : raw.blank === ' ' ? ' ' : '_', psalms,
      not: lines(raw.not, 'not'), same: lines(raw.same, 'same'), works, hours: table(raw.hours, 'hours'), nextFrom: typeof raw.nextFrom === 'number' ? Math.max(0, Math.min(31, Math.round(raw.nextFrom))) : 0,
      ...(read === undefined ? {} : { read }), expects, ...(checked === undefined ? {} : { checked })
    }
  };
}
