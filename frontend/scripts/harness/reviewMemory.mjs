/**
 * A SERVICE IN THE MEMORY FOR THE REVIEW LOG AND THE AI ACCESS (0126, 0145, 0168), beside harness/orbisMemory.mjs, for `app-review-check.mjs`: it
 * keeps sealed bytes and answers as the routes do. It cannot open anything. Nothing real is ever asked.
 */
import { answer, stubs } from './orbisMemory.mjs';

const SERVICE = `
import { WorkspaceError } from '@app/core/session';
export * from '@app/core/session';
const mem = (globalThis.__mem ??= { libs: new Map(), files: new Map(), down: false });
const s = (mem.review ??= { on: true, epoch: 1, writes: true, me: 'role-me', leads: true, names: new Map(), closed: new Set(), page: 500, keys: new Map(), notes: [], holds: new Map(), links: new Map(), sent: [], clock: 0 });
const no = (message, verdict) => { throw new WorkspaceError(message, verdict); };
const bytes = (b) => new Uint8Array(b);
const stamp = () => new Date(Date.UTC(2026, 11, 29, 8, 0, 0) + 60000 * s.clock++).toISOString();
const mark = (id) => { const l = mem.libs.get(id); return l === undefined ? '0.0' : [...l.entries.values()].reduce((n, e) => n + e.version, l.rev ?? 0) + '.' + (l.entries.size + (l.list?.length ?? 0)); };
const b64 = (b) => text64(b).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const text64 = (b) => btoa(String.fromCharCode(...b));
const of = (map, id) => { if (!map.has(id)) map.set(id, new Map()); return map.get(id); };
export async function call(path, init = {}) {
  const url = new URL(path, 'http://x');
  const at = url.pathname.split('/').slice(1).map(decodeURIComponent);
  const method = init.method ?? 'GET';
  const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body;
  if (path === '/workspace/library/features') return { orbis: true, review: s.on };
  /* Only what the caller may read (s.closed: what they may not). */
  if (url.pathname === '/workspace/library/marks') return { marks: Object.fromEntries(url.searchParams.get('ids').split(',').filter((id) => mem.libs.has(id) && !s.closed.has(id)).map((id) => [id, mark(id)])) };
  if (at[1] === 'library' && at[3] === 'review') {
    if (!s.on) no('off', 'migration');
    const lib = at[2].toLowerCase(), keys = of(s.keys, lib), holds = of(s.holds, lib);
    if (method === 'GET') {
      const limit = Number(url.searchParams.get('limit') ?? 100), before = Number(url.searchParams.get('before') ?? Infinity);
      const rows = s.notes.map((n, seq) => ({ ...n, seq })).filter((n) => n.library === lib && n.seq < before).reverse();
      const shown = rows.slice(0, limit), after = url.searchParams.get('holdsAfter');
      const held = [...holds.values()].sort((a, b) => (a.slot < b.slot ? -1 : 1)).filter((h) => after === null || h.slot > after);
      return {
        now: new Date().toISOString(), epoch: s.epoch, writes: s.writes, leads: s.leads, keys: [...keys].map(([epoch, sealed]) => ({ epoch, sealed })),
        holds: held.slice(0, s.page).map((h) => ({ ...h, mine: h.actor === 'human' && h.roleId === s.me })), holdsNext: held.length > s.page ? held[s.page - 1].slot : null,
        notes: shown.map((n) => ({ ...n, roleId: n.actor === 'ai' ? null : n.roleId, mine: n.roleId === s.me })), next: rows.length > limit ? shown.at(-1).seq : null
      };
    }
    if (at[4] === 'key') {
      const had = keys.get(body.epoch);
      if (body.epoch !== s.epoch) no('epoch', 'epoch');
      const replaces = s.leads && had !== undefined && had === body.replaces;
      if (had === undefined || replaces) keys.set(body.epoch, body.sealed);
      if (replaces) for (const l of s.links.values()) l.reviews.delete(lib);
      return { created: had === undefined || replaces, epoch: body.epoch, sealed: keys.get(body.epoch) };
    }
    if (at[4] === 'notes') {
      if (body.epoch !== s.epoch) no('epoch', 'epoch');
      s.notes.push({ library: lib, id: body.id, epoch: body.epoch, actor: 'human', roleId: s.me, sealed: body.sealed, createdAt: stamp() });
      return { id: body.id };
    }
    return { results: body.slots.map((slot) => {
      const had = holds.get(slot), open = had !== undefined && (had.state === 'taken' || had.state === 'waiting'), mine = had?.actor === 'human' && had.roleId === s.me;
      const put = (state, days) => {
        holds.set(slot, { slot, id: 'h' + holds.size, actor: 'human', roleId: s.me, client: null, createdAt: stamp(), changedAt: stamp(), state, until: days === 0 ? null : new Date(Date.now() + days * 864e5).toISOString() });
        return { slot, ok: true, verdict: null, hold: holds.get(slot) };
      };
      if (body.action === 'take') return open ? { slot, ok: false, verdict: 'taken', hold: had } : put('taken', 2);
      if (body.action === 'waiting' && open && mine) return put('waiting', 30);
      if (body.action === 'imported' && open) return put('imported', 0);
      if (!open && body.action !== 'free') return { slot, ok: false, verdict: 'notYours', hold: null };
      if (body.action === 'free' || (body.action === 'giveBack' && mine)) { holds.delete(slot); return { slot, ok: true, verdict: null, hold: null }; }
      return mine ? put('taken', 2) : { slot, ok: false, verdict: 'notYours', hold: had ?? null };
    }) };
  }
  if (at[3] === 'ai-access') {
    const link = s.links.get(at[4]);
    if (at.length === 4 && method === 'POST') {
      s.links.set(body.id, { id: body.id, libraries: body.libraries, parts: new Map(), texts: new Map(), reviews: new Map(), review: false });
      return { id: body.id, token: 'T'.repeat(43), expiresAt: '2027-03-01T00:00:00Z' };
    }
    if (at.length === 4) {
      return { writes: true, leads: s.leads, limit: 9, days: [30], currentEpoch: s.epoch, accesses: [...s.links.values()].map((l) => ({
        id: l.id, createdAt: '', expiresAt: '2027-03-01T00:00:00Z', lastUsedAt: null, uses: 0, ready: l.key !== undefined, expired: false, mine: true, creatorLeads: true, works: true, wholeArea: true,
        review: l.review, epoch: l.key?.epoch ?? null, keySealed: l.key?.keySealed ?? null, tokenSealed: s.leads ? l.key?.tokenSealed ?? null : null,
        parts: l.libraries.map((id) => ({
          libraryId: id, kind: mem.libs.get(id)?.kind ?? 'knowledge', mark: mark(id), madeFrom: l.parts.get(id)?.mark ?? null, madeAt: null, entries: null, bytes: null, reviewFrom: l.reviews.get(id)?.mark ?? null, reviewRests: l.reviews.get(id)?.rests ?? null
        }))
      })) };
    }
    if (at[5] === 'key') { link.key = body; return {}; }
    if (at[5] === 'renew') {
      if (!s.leads || body.epoch !== s.epoch || link.key.epoch >= s.epoch) return { renewed: false };
      link.before = link.key.keyWrapped;
      link.key = { ...body };
      link.reviews.clear();
      s.sent.push('POST renew');
      return { renewed: true };
    }
    if (method === 'PUT' && link.key.epoch < s.epoch) no('the key of the area changed', 'epoch');
    const lib = at[6];
    s.sent.push(method + ' ' + (at.slice(7).map((x) => (x.length === 64 ? '#' : x)).join('/') || 'snapshot'));
    if (at.length === 7) { link.parts.set(lib, { mark: url.searchParams.get('mark'), entries: Number(url.searchParams.get('entries')), sealed: bytes(body) }); return {}; }
    if (at[7] === 'review') { if (!link.review) no('not for review', null); const all = bytes(body), n = Number(url.searchParams.get('rests') ?? 0); link.reviews.set(lib, { mark: url.searchParams.get('mark'), sealed: all.slice(n), rests: n === 0 ? null : b64(all.slice(0, n)) }); return {}; }
    if (at[7] === 'text') { of(link.texts, lib).set(at[8], bytes(body)); return {}; }
    if (at[8] === 'keep') { for (const h of [...of(link.texts, lib).keys()]) if (!body.hashes.includes(h)) of(link.texts, lib).delete(h); return {}; }
    return { hashes: [...of(link.texts, lib).keys()], max: 0 };
  }
  return no('not here: ' + method + ' ' + path, null);
}`;

export const reviewStubs = {
  ...stubs,
  'library/library': `${stubs['library/library']}
export const STUDIO_KIND = 'studio';
export const studioRows = () => [];
export const isNotesLibrary = () => false;`,
  /** An open collection of a Lexicon: `mem.libs.get(id).list`. */
  'library/libraryStore': `const mem = (globalThis.__mem ??= { libs: new Map(), files: new Map(), down: false });
export const storeOf = (_ring, row) => {
  const list = () => mem.libs.get(row.libraryId.toLowerCase()).list ?? [];
  return { libraryId: row.libraryId, loaded: true, sync: async () => {}, all: list, get: (id) => list().find((e) => e.id === id), heavyMany: async () => [] };
};`,
  session: SERVICE,
  chat: `const keys = (globalThis.__areaKeys ??= new Map([[1, new Uint8Array(32).fill(1)]]));
export const areaKeys = async () => new Map(keys);
export const loadAreaNames = async () => ({ names: [...globalThis.__mem.review.names].map(([roleId, name]) => ({ roleId, name })) });
export const openNames = async (_keys, _area, names) => new Map(names.map((n) => [n.roleId, n.name]));
export const newestKey = (all) => { const epoch = Math.max(...all.keys()); return { epoch, key: all.get(epoch) }; };`
};

/** esbuild plugin setup (`written`: name → file on disk). */
export const reviewAnswer = (written, appDir) => (b) => {
  answer(written, appDir)(b);
  b.onResolve({ filter: /(library\/library|library\/libraryStore|core\/session|chat\/chat)$/ }, (a) => {
    if (!/\/app\/(aiAccess|review)$/.test(a.resolveDir.replace(/\\/g, '/'))) return undefined;
    const name = /library\/library$/.test(a.path) ? 'library/library' : /libraryStore$/.test(a.path) ? 'library/libraryStore' : /session$/.test(a.path) ? 'session' : 'chat';
    return { path: written[name] };
  });
};
