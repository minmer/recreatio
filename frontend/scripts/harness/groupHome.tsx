/** The entrance of a group with made-up persons, for `app-group-home-check.mjs`: `?who=<person>&lang=&mode=`. Nothing here is real. */
import { createRoot } from 'react-dom/client';
import '../../src/app/styles/base.css';
import '../../src/app/ui/ui.css';
import { toBase64Url } from '../../src/app/core/crypto';
import { arrange, spotOf } from '../../src/app/groupspace/arrange';
import { askValues } from '../../src/app/groupspace/ask';
import { AskPage } from '../../src/app/groupspace/AskPage';
import { Away } from '../../src/app/groupspace/bits';
import { EntrancePage } from '../../src/app/groupspace/EntrancePage';
import { useEntrance } from '../../src/app/groupspace/useEntrance';
import '../../src/app/groupspace/groupspace.css';
import { HeldLinkBar } from '../../src/app/links/HeldLinkBar';
import { JoinLink, JoinWithoutAccount } from '../../src/app/links/JoinLink';
import { keepLinkFromAddress } from '../../src/app/links/linkKeep';

const q = new URLSearchParams(location.search);
const who = q.get('who') ?? 'participant-link';
document.documentElement.dataset.mode = q.get('mode') ?? 'light';
document.documentElement.dataset.look = 'trail';
document.documentElement.dataset.scheme = 'sand';
const lang = q.get('lang') ?? 'en';
(globalThis as any).__recreatioI18n.app = lang;
document.documentElement.lang = lang;

const AREA = '0a1b2c3d-0000-4000-8000-0000000000a1';
const FORM = '0a1b2c3d-0000-4000-8000-0000000000f1';
const id = (n: number) => `0a1b2c3d-0000-4000-8000-${String(n).padStart(12, '0')}`;
const day = (n: number, hour = 19) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(hour, 0, 0, 0); return d; };
const asked: string[] = [];
(window as any).__asked = asked;
(window as any).__ticks = [];

/* The questions of a request, and a key that lives only on this page: `stubGroupIntake.ts` gives its private half to who leads. */
const FIELDS = [{ fieldId: id(31), kind: 'line', isRequired: true }, { fieldId: id(32), kind: 'text', isRequired: false }];
const intake: Promise<{ publicKey: string; priv: Uint8Array | null }> = (async () => {
  const pair = await crypto.subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt']);
  const of = async (format: 'spki' | 'pkcs8', key: CryptoKey) => new Uint8Array(await crypto.subtle.exportKey(format, key));
  return { publicKey: toBase64Url(await of('spki', pair.publicKey)), priv: q.get('keyless') === '1' ? null : await of('pkcs8', pair.privateKey) };
})();
(window as any).__intake = intake;
(window as any).__sent = [];

/* `who=link-…`: the first page of a link, opened by its address as in the app. */
const TOKEN = toBase64Url(new Uint8Array(32).fill(9));
const LINK_ROLE = id(90);
const boss = { id: 'c1', name: 'Quiet Office', address: 'Sample Street 1', email: 'office@example.org', phone: null, dpo: null, authority: null };
const inviteOf = (): any => {
  const group = { areaId: AREA, name: common.areaName, capability: q.get('may') ?? 'read', controller: q.get('controller') === 'none' ? null : boss };
  const many = [group, { ...group, areaId: id(71), name: 'Quiet Meadow Parish › Choir' }];
  return {
    invitationId: id(91), roleId: LINK_ROLE, label: 'Parents · Confirmation group', capability: 'read', state: q.get('state'), once: q.get('once') === '1', expiresAt: '2030-06-30T10:00:00Z',
    areas: q.get('groups') === '2' ? many : [group], aim: q.get('aim'), ...(q.get('along') === '1' ? { along: true } : {})
  };
};
if (who.startsWith('link-')) {
  location.hash = `#/dolacz/${TOKEN}${q.get('about') === '1' ? '/o-linku' : ''}`;
  keepLinkFromAddress(location.hash);
  const persons = [{ id: id(51), kind: 'person', createdAt: '2026-01-01' }, { id: id(52), kind: 'person', createdAt: '2026-01-02' }];
  (window as any).__keys = {
    ring: { has: (role: string) => who === 'link-joined' && role === LINK_ROLE, maySign: () => true, names: async () => new Map([[id(51), 'Wanda Przykład'], [id(52), 'Olek Przykład']]) },
    graph: { personRoleId: id(50), roles: persons, edges: persons.map((p) => ({ fromRoleId: id(50), toRoleId: p.id, edgeKind: 'holds' })) }
  };
}

/* The service of this page: what it does not know is a 404, as the real one says it. */
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  asked.push(`${init?.method ?? 'GET'} ${url}`);
  const say = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  /* `who=switch`: an account whose answers come, then another one in the same tab whose answers do not come yet. */
  if (who === 'switch') {
    const second = (window as any).__second === true;
    if (url.endsWith('/session')) return say({ accountId: id(second ? 62 : 61), loginId: second ? 'second' : 'first' });
    if (url.endsWith('/workspace/areas')) return say({ areas: [{ areaId: AREA, name: 'Quiet Meadow', myLevel: 'read', mayCertify: false }] });
    if (url.includes('/workspace/agenda')) {
      if (second) return new Promise<Response>(() => undefined);
      return say({ claims: [], occurrences: [{ itemId: id(1), areaId: AREA, visibilityAreaId: AREA, ownerRoleId: id(2), kind: 'event', occurrenceAt: day(3).toISOString(), startsAt: day(3).toISOString(), endsAt: day(3, 21).toISOString(), allDay: false, status: 'confirmed', titlePublic: 'Only for the first one', fields: [], parentItemId: null }] });
    }
    return say({ error: 'nothing here' }, 404);
  }
  if (/\/invite\/[^/]+$/.test(url) && q.get('state') !== 'none') return say(inviteOf());
  if (url.endsWith('/import-keys')) return say({ keys: [{ kind: 'form', key: 'entrance-ask', refId: FORM, refText: null }] });
  if (url.endsWith(`/area/${AREA}/profile`)) return say({ areaId: AREA, profile: null, controller: { areaId: AREA }, archived: false });
  if (url.endsWith('/workspace/modules')) return say({ modules: [{ moduleId: FORM, kind: 'form', areaId: AREA, name: 'x', nameSealed: null, nameEpoch: null, closed: false, audience: 'public', pages: [] }] });
  if (url.includes('/registrations')) {
    const values = await askValues({ fields: FIELDS, publicKey: (await intake).publicKey }, 'Dorota Wzorcowa', 'I sing with you on Sundays.');
    return say({ registrations: [{ registrationId: id(41), roleId: id(42), hidden: false, withdrawnAt: null, submittedAt: day(0, 8).toISOString(), values, checks: [], confirmedAt: null, baseId: null }] });
  }
  if (url.includes('/fields')) return say({ fields: FIELDS, design: null });
  if (url.endsWith(`/area/${AREA}/ask`) && q.get('ask') !== 'none') {
    if (init?.method === 'POST') { (window as any).__sent.push(String(init.body)); return say({ registrationId: id(43) }); }
    return say({ areaId: AREA, publicKey: (await intake).publicKey, fields: FIELDS, controller: { areaId: AREA, name: 'Quiet Office', address: 'Sample Street 1', email: 'office@example.org' }, mine: (window as any).__sent.length > 0 && (window as any).__answered !== true ? 'waiting' : null });
  }
  return say({ error: 'nothing here' }, 404);
}) as typeof fetch;

const date = (n: number, title: string, at: number, place: string | null, cancelled = false): any => ({
  key: `meeting:${n}`, kind: 'date', icon: 'clock', label: title, href: null, date: { itemId: id(n), start: day(at).toISOString(), end: day(at, 21).toISOString(), allDay: false, place, cancelled, partOf: null }
});
const task = (n: number, title: string, mine: boolean, late = false): any => ({
  key: `task:${n}`, kind: 'task', icon: 'check', label: title, href: mine ? '#/workspace/calendar' : null,
  task: { done: false, due: day(late ? -2 : 5).toISOString(), late, set: mine ? async (done: boolean) => { (window as any).__ticks.push([n, done]); } : null }
});
const chat = (speaks: boolean, introduce = false, unread = 0): any => ({
  key: 'chat:1', kind: 'chat', icon: 'chat', label: 'Confirmation group', href: null, note: 'group chat',
  chat: { chatId: id(9), kind: 'area', unread, last: { who: 'Alma Beispiel', text: 'Please bring warm shoes and a torch, the way down is dark.', at: day(0, 7).toISOString() }, said: true, speaks, introduce }
});
const base = (href: string | null, due: number | null): any => ({ key: 'library:1', kind: 'base', icon: 'cap', label: 'Words for the candidates', href, note: 'knowledge base', learn: { due } });
const world = (href: string | null): any => ({ key: 'library:2', kind: 'world', icon: 'map', label: 'A world of the seven gifts', href, note: 'Orbis world', learn: { due: null } });
const form = (href: string): any => ({ key: 'form:1', kind: 'form', icon: 'form', label: 'Sign-up for the retreat', href, note: 'form' });
const dates = [date(1, 'Meeting: seven gifts', 5, 'Parish hall, room 2'), date(2, 'Retreat in the mountains', 12, 'House on the hill'), date(3, 'Meeting in small groups', 19, null, true), date(4, 'Mass with the candidates', 26, 'Church')];

const people = [
  { key: 'a', name: 'Alma Beispiel', word: null, leads: true, me: false }, { key: 'b', name: 'Bruno Beispiel-Musterowski', word: null, leads: false, me: false },
  { key: 'c', name: 'Cleo Przykład', word: null, leads: false, me: false }
];
/* What whoever only reads is given (`groupspace/people.ts`): who leads, oneself, and numbers. */
const counts = [{ word: 'Candidates', count: 14 }, { word: 'Parents', count: 9 }, { word: null, count: 1 }];
const led = [people[0]!, { key: 'd', name: 'Dana Przykład', word: 'Candidates', leads: false, me: true }];
const common = { areaId: AREA, areaName: 'Quiet Meadow Parish › Confirmation group', key: async () => undefined };
const me: any = { ring: { maySign: () => true, has: () => false }, roles: [], person: { id: id(50), kind: 'person' }, names: new Map() };
const area = (level: string, certify: boolean): any => ({ areaId: AREA, name: common.areaName, myLevel: level, mayCertify: certify });
const account = (level: string, certify = false): any => ({
  ...common, kind: 'account', who: { accountId: id(60), loginId: 'made-up' }, me, graph: { roles: [], edges: [] },
  area: area(level, certify), areas: [area(level, certify), { ...area('read', false), areaId: id(70) }], level
});
const link: any = { ...common, kind: 'link', me, token: 'MADEUP', label: 'Parents', level: 'read', held: { links: [], roles: [], areaKeys: new Map() } };
const road = ['Start', 'Retreat', 'The seven gifts', 'Exam', 'Confirmation'].map((label, i) => ({ key: String(i), label, state: i < 1 ? 'done' : i === 1 ? 'now' : 'ahead', ...(i === 1 || i === 4 ? { note: '15 Jan' } : {}) }));

const PERSONS: Record<string, { caller: any; lines: any[]; people: any[]; counts?: any[]; road: any }> = {
  'participant-link': { caller: link, lines: [...dates, chat(false, true), base(null, null)], people: led, counts, road },
  participant: { caller: account('read'), lines: [...dates, chat(true, false, 3), base('#/workspace/cogita', 7), world('#/workspace/cogita'), form('#/made-up')], people: led, counts, road },
  parent: { caller: link, lines: [...dates, chat(false, false)], people: [people[0]!], counts, road: null },
  animator: { caller: account('write'), lines: [...dates, task(1, 'Book the coach', true), task(2, 'Collect the consent forms of the parents', true, true), chat(false), base('#/workspace/cogita', 0)], people, road },
  admin: { caller: account('admin', true), lines: [...dates, task(1, 'Book the coach', true), chat(true), base('#/workspace/cogita', 0), form('#/workspace/forms')], people, road },
  empty: { caller: account('read'), lines: [], people: [], road: null },
  'empty-lead': { caller: account('admin', true), lines: [], people: [], road: null }
};

const Switching = () => {
  const { at, things, again } = useEntrance(AREA);
  (window as any).__again = again;
  return <div className="gs-page" data-switch={at.state === 'here' && at.caller.kind === 'account' ? at.caller.who.loginId : at.state}>{things.dates.map((d) => <p key={d.key}>{d.label}</p>)}</div>;
};

const App = () => {
  if (who === 'switch') return <Switching />;
  if (who === 'link-guest') return <JoinWithoutAccount token={TOKEN} about={q.get('about') === '1'} onSignIn={() => { asked.push('sign in'); }} />;
  if (who.startsWith('link-')) {
    const signed: any = { accountId: id(61), loginId: 'made-up-2' };
    return <><HeldLinkBar who={signed} /><JoinLink token={TOKEN} who={signed} about={q.get('about') === '1'} /></>;
  }
  if (who === 'away') return <Away onAgain={() => { asked.push('again'); }} />;
  if (who === 'stranger' || who === 'stranger-in') {
    const signed: any = who === 'stranger' ? null : { accountId: id(61), loginId: 'made-up-2' };
    return <AskPage areaId={AREA} stranger={{ kind: 'stranger', who: signed, locked: false, linkToAdd: null, linkThatAsks: null, holds: false }} onSignedIn={() => undefined} again={() => { asked.push('entrance again'); }} entered={false} />;
  }
  const p = PERSONS[who]!;
  const entrance: any = {
    at: { state: 'here', caller: p.caller }, things: arrange(p.lines), waiting: new Set(), failed: q.get('part') === 'off',
    doc: { view: null, group: null }, people: { people: p.people, unnamed: 0, counts: p.counts ?? [], ...(q.get('named') === null ? {} : { agreed: true, leadersNamed: q.get('named') === '1', nameFor: q.get('named') === '1' ? null : id(51) }) }, road: p.road, again: () => { asked.push('again'); }
  };
  return <EntrancePage alone={false} spot={spotOf(q.get('spot') ?? undefined)} caller={p.caller} entrance={entrance} />;
};
createRoot(document.getElementById('root')!).render(<div className="wk-root wk-plain"><main className="wk-main"><App /></main></div>);
