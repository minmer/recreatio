/**
 * 2027-01-02 — THE REAL PAGES OF ORBIS IN A HEADLESS BROWSER (`ui/OrbisPage.tsx`) over a service that is only a map in the memory
 * (`orbis-session-kit.mjs`), for the checks that press buttons and listen (`app-orbis-story-play-check`, `app-orbis-sound-play-check`).
 * Like there, a check sets `globalThis.__orbisKitMore` before it imports this file. NO_BROWSER=1: nothing is checked.
 */
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrowser, launch } from './harness/cdp.mjs';
import { buildPage } from './harness/build.mjs';

if (process.env.NO_BROWSER === '1') { console.log('skipped: NO_BROWSER'); process.exit(0); }
if (findBrowser() === null) { console.error('FAIL no browser (or NO_BROWSER=1)'); process.exit(1); }

const outside = globalThis.fetch;
const { anna, check, HOME, roleKeys, score, service, signedIn, tidy } = await import('./orbis-session-kit.mjs');
export { check, HOME, service, signedIn };
const inside = globalThis.fetch;
globalThis.fetch = (input, init) => (String(input).startsWith('http://orbis.test') ? inside(input, init) : outside(input, init));

const APP = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
export const shots = process.argv[2] ?? null, dir = mkdtempSync(join(tmpdir(), 'orbis-page-'));
if (shots !== null) mkdirSync(shots, { recursive: true });

/* -- The service, heard by the page ------------------------------------------------------------------------------------------ */
const server = createServer((req, res) => {
  const parts = [];
  req.on('data', (c) => parts.push(c));
  req.on('end', () => {
    const open = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*' };
    if (req.method === 'OPTIONS') { res.writeHead(204, open); res.end(); return; }
    const body = Buffer.concat(parts), file = (req.headers['content-type'] ?? '').includes('json') ? body.toString('utf8') : new Blob([body]);
    service.as = 'anna';
    inside(`http://orbis.test${req.url}`, { method: req.method, ...(body.length === 0 ? {} : { body: file }) }).then(async (r) => {
      const type = r.headers.get('Content-Type'), epoch = r.headers.get('X-Epoch');
      res.writeHead(r.status, { ...open, ...(type === null ? {} : { 'Content-Type': type }), ...(epoch === null ? {} : { 'X-Epoch': epoch }) });
      res.end(Buffer.from(await r.arrayBuffer()));
    }).catch(() => { res.destroy(); });
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const API = `http://127.0.0.1:${server.address().port}`;

/** What everything after it needs. */
export const must = (name, got, want) => { const had = score.failed; check(name, got, want); if (score.failed > had) throw new Error(`stopped at: ${name}`); };

/* -- The page ---------------------------------------------------------------------------------------------------------------- */
const b64 = (u) => Buffer.from(u).toString('base64url');
writeFileSync(join(dir, 'me.ts'), `
import { useEffect, useState } from 'react';
import { Ring } from '${APP}core/keys';
import { fromBase64Url } from '${APP}core/crypto';
import { signInWithKey } from '${APP}core/session';
const bytes = fromBase64Url;
const ring: any = (Ring as any).ofRoles([{ role: { id: 'role-anna' }, key: bytes('${b64(roleKeys.anna)}') }]);
ring.wrapPrivate = () => Promise.resolve(bytes('${b64(await anna.wrapPrivate())}'));
const person: any = { id: 'person-anna', kind: 'person', wrapPublicKey: '${b64(anna.wrapPublicKey)}' };
const me: any = { ring, roles: [person], person, names: new Map([['person-anna', 'Anna']]) };
const who = signInWithKey('anna', bytes('${b64(service.accounts.get('anna').key)}')) as Promise<any>;
export function useWho(): any { const [w, set] = useState<any>(undefined); useEffect(() => { void who.then(set, (e) => { console.error(String(e)); set(null); }); }, []); return w; }
export const useMe = (w: any): any => (w == null ? w : me);
export const loadMe = async () => me;
export const loadMeNow = loadMe;
`);
const source = join(dir, 'page.tsx');
writeFileSync(source, `
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '${APP}styles/base.css';
import '${APP}ui/ui.css';
import OrbisPage from '${APP}orbis/ui/OrbisPage';
const q = new URLSearchParams(location.search);
document.documentElement.dataset.mode = q.get('mode') ?? 'light';
const lang = q.get('lang') ?? 'en';
(globalThis as any).__recreatioI18n.app = lang; document.documentElement.lang = lang;
/* What the page hands over as a file, and every sound it makes. */
const made: Blob[] = []; (window as any).__made = made;
const url = URL.createObjectURL.bind(URL); URL.createObjectURL = (b: any) => { if (b?.type === 'application/zip') made.push(b); return url(b); };
const heard: any[] = []; (window as any).__heard = heard;
const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (!heard.includes(this)) heard.push(this); return play.call(this); };
const spot = () => location.hash.replace(/^#\\//, '').split('/').slice(3).filter((x) => x !== '');
function App() {
  const [trail, set] = useState(spot);
  useEffect(() => { const on = () => set(spot()); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  return <main style={{ fontFamily: 'system-ui' }} data-at={trail.join('/')}><OrbisPage key={trail[0]} layer={trail[0]!} trail={trail.slice(1)} /></main>;
}
createRoot(document.getElementById('root')!).render(<App />);
`);

/** Silence as an MP3: frames of 26 ms, each a header and nothing in it. `seed` in the tag before them makes every file another one. */
export const mp3 = (seed, seconds) => {
  const tag = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 20, 0x54, 0x49, 0x54, 0x32, 0, 0, 0, 10, 0, 0, 0, ...[...String(seed).padStart(9, '0')].map((c) => c.charCodeAt(0))]);
  const frame = new Uint8Array(417);
  frame.set([0xff, 0xfb, 0x90, 0xc4]);
  return new Blob([tag, ...Array.from({ length: Math.ceil(seconds / 0.0261) }, () => frame)], { type: 'audio/mpeg' });
};
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABgAAAAQCAIAAACDRijCAAAAHklEQVR4nGNgYHhAFTRq0KhBowaNGjRq0KhBlBoEAJ4tb5J9f0B5AAAAAElFTkSuQmCC', 'base64');

let open = null;
/** The browser with the page, and short words for what one does in it. */
export async function stage() {
  /* Only the made-up service can be reached: every other address is refused. */
  const pre = `(function(){var f=window.fetch.bind(window);window.fetch=function(u,i){var s=String(u&&u.url||u);if(s.indexOf('https://api./')===0)s=${JSON.stringify(API)}+s.slice(12);else if(!/^(blob|data):/.test(s))return Promise.reject(new TypeError('refused: '+s));i=Object.assign({},i||{});delete i.credentials;return f(s,i)}})()`;
  const page = await buildPage(dir, 'page', source, { lang: 'en', body: 'margin:0;padding:12px', pre, alias: [[/core\/me$/, join(dir, 'me.ts')]] });
  const b = await launch({ page, width: 1000, height: 800 });
  const ev = (x) => b.eval(x), Q = (s) => `document.querySelector(${JSON.stringify(s)})`;
  const has = (s, ms = 12_000) => b.until(`!!${Q(s)}`, ms);
  const press = async (s) => { if (!(await has(s))) return false; const [x, y] = await ev(`(() => { const e = ${Q(s)}; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); await b.click(x, y); await b.sleep(80); return true; };
  const at = (to, more = '') => b.open(`n=${Math.random()}${more}#/workspace/cogita/orbis/${to}`, 200);
  const jump = async (to) => { await ev(`location.hash = '#/workspace/cogita/orbis/${to}'`); await b.sleep(100); };
  const shot = async (name) => { if (shots !== null) await b.shot(join(shots, `${name}.png`)); };
  const putIn = async (selector, file) => { await has(selector); const { result: { root } } = await b.send('DOM.getDocument'); const { result: { nodeId } } = await b.send('DOM.querySelector', { nodeId: root.nodeId, selector }); await b.send('DOM.setFileInputFiles', { nodeId, files: [file] }); };
  const text = (s = 'main') => ev(`${Q(s)}?.innerText ?? ''`);
  open = b;
  return { b, ev, Q, has, press, at, jump, shot, putIn, text };
}

/** Runs the check, puts everything away and says how it went. */
export async function playing(name, run) {
  try { await run(); } catch (e) { score.failed += 1; console.error(e, open === null ? '' : [...new Set(open.problems)].slice(0, 6)); }
  await open?.close();
  server.close();
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* the temp folder keeps it */ }
  await tidy();
  console.log(`${score.failed === 0 ? `${name}: all` : 'FAILED:'} ${score.passed} ok${score.failed === 0 ? '' : `, ${score.failed} failed`}`);
  process.exit(score.failed === 0 ? 0 : 1);
}
