/**
 * FETCHING — THE REQUEST ITSELF, from this device straight to the website: our service has no part in it. Nothing of the person goes along (no cookies,
 * no address of the page they are on), nothing of the website stays: not in a cache, not as a cookie. Limits of size and of time; another address only
 * on the same host. What comes back is letters, or the reason why not.
 *
 *   browser   only websites that allow it (CORS). The browser itself adds the name of our website to such a question (`Origin`); no page can leave it out.
 *   app       the request of the system (`CapacitorHttp`), called here and nowhere else; it is never switched on for the whole app.
 *
 * Pure but for the two wires. Check: `scripts/app-fetch-check.mjs`.
 */
import { addressOk, type ReadRules } from './template';

export type NoAnswer = 'net' | 'slow' | 'big' | 'away' | 'refused' | 'kind' | 'letters' | 'device';
export type Answer = { readonly ok: true; readonly text: string } | { readonly ok: false; readonly why: NoAnswer };

export const MOST_ANSWER = 1_500_000;
export const LONGEST_MS = 12_000;
const MOST_MOVES = 3;

/** One question, one answer; a move to another address is told, never followed. */
export interface Reply { readonly status: number; readonly type: string; readonly moved?: string; readonly bytes: Uint8Array; readonly cookies?: string }
export type Wire = (url: string, limits: { readonly bytes: number; readonly ms: number; readonly signal: AbortSignal }) => Promise<Reply | NoAnswer>;

/* -- Letters --------------------------------------------------------------------------------------------------------------------------------- */

const SETS: Readonly<Record<string, string>> = { 'utf-8': 'utf-8', utf8: 'utf-8', 'us-ascii': 'utf-8', ascii: 'utf-8', 'iso-8859-2': 'iso-8859-2', latin2: 'iso-8859-2', 'iso-8859-1': 'windows-1252', latin1: 'windows-1252', 'windows-1250': 'windows-1250', 'cp1250': 'windows-1250', 'windows-1252': 'windows-1252' };
/** Which letters the answer is written in: what it says itself, else what the template says, else UTF-8. Anything unusual is not read at all. */
export function lettersOf(bytes: Uint8Array, type: string, told = ''): string | null {
  const head = /charset\s*=\s*["']?([\w-]+)/i.exec(type)?.[1];
  let meta: string | undefined;
  if (head === undefined) { let first = ''; for (const b of bytes.subarray(0, 2048)) first += String.fromCharCode(b); meta = /<meta[^>]{0,200}?charset\s*=\s*["']?([\w-]+)/i.exec(first)?.[1]; }
  if (bytes[0] === 0xfe && bytes[1] === 0xff || bytes[0] === 0xff && bytes[1] === 0xfe) return null;
  const name = SETS[(head ?? meta ?? (told === '' ? 'utf-8' : told)).toLowerCase()];
  if (name === undefined) return null;
  try { return new TextDecoder(name).decode(bytes); } catch { return null; }
}

const HTML = /^(?:text\/html|application\/xhtml\+xml)\b/i, JSON_ = /^application\/(?:[\w.-]+\+)?json\b/i;

/** The page of an address, by one of the wires. */
export async function askPage(wire: Wire, url: string, site: string, rules: Pick<ReadRules, 'as' | 'charset'>, outer?: AbortSignal): Promise<Answer> {
  const no = (why: NoAnswer): Answer => ({ ok: false, why });
  const gate = new AbortController(), stop = (): void => gate.abort();
  if (outer?.aborted === true) return no('net');
  outer?.addEventListener('abort', stop, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  /* A wire that cannot be stopped is at least not waited for. */
  const late = new Promise<'slow'>((done) => { timer = setTimeout(() => { done('slow'); stop(); }, LONGEST_MS); });
  const left = new Promise<'net'>((done) => { gate.signal.addEventListener('abort', () => setTimeout(() => done('net'), 0), { once: true }); });
  const until = Date.now() + LONGEST_MS;
  try {
    let at = url;
    for (let moves = 0; ; moves += 1) {
      if (!addressOk(at, site)) return no('away');
      const got = await Promise.race([wire(at, { bytes: MOST_ANSWER, ms: Math.max(1, until - Date.now()), signal: gate.signal }), late, left]);
      if (typeof got === 'string') return no(got);
      if (got.cookies !== undefined && !cookiesOk(got.cookies, site)) return no('away');
      if (got.moved !== undefined) {
        if (moves >= MOST_MOVES) return no('away');
        try { at = new URL(got.moved, at).href.replace(/#.*$/, ''); } catch { return no('away'); }
        continue;
      }
      if (got.status >= 500 || got.status === 429) return no('net');
      if (got.status !== 200) return no('refused');
      if (got.bytes.length > MOST_ANSWER) return no('big');
      if (!(rules.as === 'json' ? JSON_ : HTML).test(got.type.trim())) return no('kind');
      const text = lettersOf(got.bytes, got.type, rules.charset);
      return text === null ? no('letters') : { ok: true, text };
    }
  } catch { return no('net'); } finally { clearTimeout(timer); outer?.removeEventListener('abort', stop); }
}

/** A cookie that names another place than the website itself: such an answer is not taken. */
export const cookiesOk = (cookies: string, site: string): boolean =>
  [...cookies.matchAll(/;\s*domain\s*=\s*\.?([^;,\s]+)/gi)].every((m) => { const d = m[1]!.toLowerCase(); return d === site || site.endsWith(`.${d}`) && d.includes('.'); });

/* -- The browser ------------------------------------------------------------------------------------------------------------------------------ */

export const browserWire: Wire = async (url, { bytes: most, signal }) => {
  const res = await fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', redirect: 'error', keepalive: false, signal });
  const type = res.headers.get('Content-Type') ?? '';
  if (Number(res.headers.get('Content-Length') ?? 0) > most) { void res.body?.cancel().catch(() => undefined); return 'big'; }
  if (res.body === null) return 'net';
  const reader = res.body.getReader(), parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) { void reader.cancel().catch(() => undefined); return 'big'; }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return { status: res.status, type, bytes: all };
};
