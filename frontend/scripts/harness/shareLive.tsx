/* i18n-ignore-file — a test harness. */
/**
 * THE HARNESS PAGE of `app-share-live-check.mjs`: the window that gives a text and its sheet music to others by a link (`liturgy/show/ShareWindow.tsx`), over
 * an invented collection with one edition nobody has allowed to be shown live. The service is made up: it notes what is asked of it, keeps the yes for showing
 * something live, and begins nothing.
 *
 * Query: signed=1 (the switch is on) · keeps=1 (the library keeps rights) · record=no|yes (a record that forbids or allows showing it live) · yes=1 (allowed before)
 */
import { createRoot } from 'react-dom/client';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import { MemoryStore } from '../../src/app/cogita/memoryBase';
import { setAppLang } from '../../src/app/core/i18n';
import { ShareWindow } from '../../src/app/library/liturgy/show/ShareWindow';
import { rightsId } from '../../src/app/library/rights/rights';
import { UiHosts } from '../../src/app/ui/dialogs';

const q = new URLSearchParams(location.search), G = globalThis as never as Record<string, unknown>;
setAppLang('pl', false);
G.__signed = true;
G.__trial = q.get('signed') === '1';
const asked: string[] = [];
G.__asked = asked;
const U = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const store = new MemoryStore(U(900), U(910));
G.__stores = new Map([[U(900), store]]);
const lit = (id: string, title: string, entity_type: string, more: object) => ({ id, title, entity_type, language: 'pl', status: 'verified', ...more });
const usage = q.get('yes') === '1' ? ['share', 'live'] : ['share'], record = q.get('record');
const start: { id: string; kind: string; data: object }[] = [
  { id: U(1), kind: 'lit_edition', data: lit('river.book', 'Śpiewnik znad rzeki', 'text_edition', { license: 'wymyślona', permitted_usage: usage }) },
  { id: U(2), kind: 'lit_text', data: lit('river.song', 'Pieśń przewoźnika', 'text_resource', { resource_type: 'hymn', edition_id: 'river.book', text: 'Płynie prom', text_version: '1' }) },
  ...(record === null ? [] : [{ id: rightsId(U(1)), kind: 'rights', data: { of: U(1), state: record === 'yes' ? 'permission' : 'protected', uses: record === 'yes' ? ['read', 'live'] : ['read'], by: 'hand', on: '2026-12-31' } }])
];
store.adopt(start.map((e) => ({ libraryId: U(900), version: 1, epoch: 1, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', publishedAt: null, publishedAs: null, ...e })) as never);
store.keepsRights = q.get('keeps') === '1';

const live = new Map<string, number>(q.get('yes') === '1' ? [[U(1), 30]] : []);
window.fetch = async (url, init) => {
  const at = new URL(String(url), 'https://recreatio.pl').pathname, method = init?.method ?? 'GET', json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  asked.push(`${method} ${at}`);
  const one = /\/entry\/([^/]+)\/live$/.exec(at);
  if (one !== null && method === 'PUT') { live.set(one[1]!, 30); return json({}); }
  if (at.endsWith('/live')) return json({ live: [...live].map(([entryId, devices]) => ({ entryId, devices })) });
  return json({ error: 'this service begins nothing' }, 409);
};
const source = () => ({ doc: { v: 1 as const, title: 'Pieśń przewoźnika', language: 'pl', parts: [{ title: 'Pieśń przewoźnika', steps: [{ lines: [{ segs: [{ text: 'Płynie prom' }] }] }] }] }, from: [{ libraryId: U(900), edition: 'river.book' }], music: [{ part: 0, libraryId: U(900), text: 'river.song' }] });
Object.assign(store, { writeKeyNow: () => Promise.resolve({ epoch: 1, key: new Uint8Array(32) }) });
createRoot(document.getElementById('root')!).render(<><ShareWindow me={{ roles: [{ id: U(920), kind: 'person', name: 'X' }] } as never} store={store} writes source={source} storeFor={() => store} /><UiHosts /></>);
