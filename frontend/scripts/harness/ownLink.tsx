/**
 * The personal link as the person and whoever leads see it (`app-own-link-view-check.mjs`): `?view=handed`, `closed&case=leader|first|person`, `care`, `kinds`,
 * `office&case=free|held|waits|claimed`, `bind&left=3` (somebody connects the place; `case=known`: others may know the link), `account` (the place in the
 * account; `case=two`: one that came back, and another one; `case=waits`: a link that whoever leads made waits beside it; `closed&claimed=1`: two say that the
 * place is theirs, so whoever leads can help; `office&case=inside`: whoever leads is in it themselves), `many` (links for everybody who never had one), `back&case=|two|over|leads|faster` (somebody took
 * the account away; `closed&back=1`: the same behind a link that ended).
 * The real components with the real seals; the service is a small one in memory. Nothing here is real.
 */
import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import '../../src/app/styles/base.css';
import '../../src/app/ui/ui.css';
import '../../src/app/styles/areas.css';
import '../../src/app/styles/links-and-notices.css';
import '../../src/app/styles/forms.css';
import '../../src/app/cogita/classes/classes.css';
import { fromBase64Url, seal, sha256, toBase64Url, wrapKey } from '../../src/app/core/crypto';
import { CodeKind, OldCodes } from '../../src/app/cogita/classes/ClassCode';
import { SendPanel, type SeatLinks } from '../../src/app/forms/FormLinks';
import HandLinks from '../../src/app/forms/HandLinks';
import { BindSeat } from '../../src/app/seats/BindSeat';
import { placesOfWhoever } from '../../src/app/seats/accountSeats';
import { LinkCare } from '../../src/app/seats/LinkCare';
import { PlaceAccess } from '../../src/app/seats/PlaceAccess';
import LinkGate from '../../src/app/seats/LinkGate';
import { seatAad, sealForHolder, sealNamed, type MySeatRow } from '../../src/app/seats/seat';
import { TakenAwayHere } from '../../src/app/seats/TakenAwayHere';
import { allSeats, keepFromAddress, linkToAsk, remember, SEATS_EVENT } from '../../src/app/seats/seatKeep';
import { UiHosts } from '../../src/app/ui/dialogs';
import { pairHere, PERSON } from './ownLinkStub';

const q = new URLSearchParams(location.search);
const view = q.get('view') ?? 'handed', which = q.get('case') ?? '', lang = q.get('lang') ?? 'en';
document.documentElement.dataset.mode = q.get('mode') ?? 'light';
document.documentElement.dataset.look = 'trail';
document.documentElement.dataset.scheme = 'sand';
document.documentElement.lang = lang;
(globalThis as any).__recreatioI18n.app = lang;
if (q.get('kept') === null) localStorage.clear();

const SEAT = '0a1b2c3d-0000-4000-8000-000000000001', PATH = 'parish/class';
const key = new Uint8Array(32).fill(7), seatKey = new Uint8Array(32).fill(9);
const say = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const asked: string[] = [];
(globalThis as any).__asked = asked;

/** The link in force, the one that waits, and what happened. */
interface Note { kind: string; at: string; byRoleId?: string | null; bySealed: string | null; signed: boolean }
const state = { live: '', handed: 'handed-link', key: '', own: null as string | null, notes: [] as Note[], holders: [] as object[] };
const sent: { path: string; body: any }[] = [];
(globalThis as any).__sent = sent;
const LEADER = '0a1b2c3d-0000-4000-8000-0000000000ba', MOTHER = '0a1b2c3d-0000-4000-8000-0000000000bb';
const claimedAt = which === 'two' || which === 'waits' || which === 'claimed' || which === 'inside' ? '2026-03-06T10:00:00Z' : null;
const taken = view === 'back' || q.get('back') === '1';
let row: MySeatRow | null = null, waiting: string | null = null;
const hash = async (token: string) => toBase64Url(await sha256(token));

async function start(): Promise<void> {
  const by = await sealNamed(seatKey, SEAT, { roleId: LEADER, name: 'Marek' });
  if (taken) waiting = toBase64Url(await wrapKey((await pairHere()).wrapPublicKey, seatAad(SEAT), seatKey));
  if (which === 'claimed' || which === 'inside') state.holders = await Promise.all(([[PERSON, 'Nela Harbour'], [MOTHER, 'Ewa']] as const).map(async ([roleId, name]) => ({ roleId, nameSealed: await sealNamed(seatKey, SEAT, { roleId, name }), since: '2026-02-01T10:00:00Z' })));
  if (view === 'bind' || view === 'account' || which === 'accounts') {
    const pair = await pairHere(), wrapPublicKey = toBase64Url(pair.wrapPublicKey);
    const holder = async (roleId: string, name: string, leads: boolean) => ({ roleId, person: true, since: '2026-02-01T10:00:00Z', nameSealed: await sealNamed(seatKey, SEAT, { roleId, name }), leads, wrapPublicKey });
    if (which === 'accounts') state.holders = [await holder(LEADER, 'Marek', true), await holder(MOTHER, 'Ewa', false)];
    if (view === 'account') {
      state.holders = [await holder(PERSON, 'Nela Harbour', false), ...(which === 'two' ? [await holder(MOTHER, 'Ewa', false)] : [])];
      row = {
        seatId: SEAT, areaId: 'a', areaName: 'Class 6b', roleId: PERSON, seatKeySealed: toBase64Url(await wrapKey(pair.wrapPublicKey, seatAad(SEAT), seatKey)), epoch: 1, status: 'active', expiresAt: null, grants: [], mayRenew: true,
        linkSealed: which === 'unknown' ? null : await sealForHolder(SEAT, wrapPublicKey, { token: 'kept-link', key: toBase64Url(key) }, PATH), under: PATH
      } as MySeatRow;
    }
  }
  state.key = toBase64Url(await seal(key, seatAad(SEAT), seatKey));
  state.notes = [{ kind: 'leader', at: '2026-03-03T10:00:00Z', byRoleId: LEADER, bySealed: by, signed: true }];
  if (view === 'care' || view === 'bind' || view === 'account') {
    state.live = await hash('kept-link'); state.handed = '';
    state.own = '2026-03-04T10:00:00Z';
    state.notes.unshift({ kind: 'first', at: '2026-03-04T10:00:00Z', bySealed: null, signed: false });
    if (which === 'known') { state.own = null; state.notes = []; }
    if (which === 'waits') state.notes.unshift({ kind: 'leader', at: '2026-03-07T10:00:00Z', byRoleId: LEADER, bySealed: by, signed: true });
    if (which === 'two') {
      state.notes.unshift({ kind: 'away', at: '2026-03-05T10:00:00Z', byRoleId: null, bySealed: null, signed: false });
      state.notes.unshift({ kind: 'back', at: '2026-03-06T10:00:00Z', byRoleId: PERSON, bySealed: null, signed: true });
    }
    if (which === 'accounts') state.notes.unshift({ kind: 'connect', at: '2026-03-05T10:00:00Z', byRoleId: LEADER, bySealed: by, signed: false });
  }
  window.fetch = async (input, init) => {
    const parts = new URL(String(input), 'http://check.test').pathname.split('/').filter(Boolean), token = parts[1] ?? '';
    asked.push(`${init?.method ?? 'GET'} ${parts.slice(2).join('/')}`);
    if (typeof init?.body === 'string') sent.push({ path: parts.slice(-1)[0]!, body: JSON.parse(init.body) });
    const signedIn = view === 'bind' || view === 'account' || taken;
    if (parts[3] === 'class-codes') {
      const code = (id: string, learnOnly: boolean, mayEnd: boolean) => ({ invitationId: id, roleId: `r-${id}`, learnOnly, mayEnd, createdAt: '2026-09-02T08:00:00Z', expiresAt: '2027-08-31T00:00:00Z' });
      const codes = { none: [code('i1', true, true)], shown: [code('i1', false, true)], behind: [code('i1', true, true), code('i2', false, true)], theirs: [code('i1', false, true), code('i2', false, false)], nobodys: [code('i2', false, false)] }[which ?? ''];
      return codes === undefined ? say({ error: 'no' }, 404) : say({ codes, learnOnly: true });
    }
    if (parts[0] === 'session') return signedIn ? say({ accountId: 'account', loginId: 'nela', masterKeySealed: null }) : say({}, 401);
    if (parts[0] === 'workspace' && signedIn) {
      if (parts[1] === 'seats') return say({ links: true, seats: row === null ? [] : [row], gone: waiting === null ? [] : [{ seatId: SEAT, areaName: 'Class 6b', at: '2026-03-05T10:00:00Z', until: '2026-04-04T10:00:00Z', leads: false, under: PATH }] });
      if (parts[3] === 'back') {
        if (which === 'over') return say({ error: 'no', code: 'back-over' }, 404);
        if (which === 'leads') return say({ error: 'no', code: 'back-leads' }, 403);
        if (init?.method !== 'POST') return say({ seatId: SEAT, roleId: PERSON, areaName: 'Class 6b', under: PATH, until: '2026-04-04T10:00:00Z', seatKeySealed: waiting });
        waiting = null;
        if (which === 'faster') return say({ back: true, already: true });
        const body = JSON.parse(String(init.body)) as { tokenSha256: string; seatKeySealed: string; nameSealed: string }, wrapPublicKey = toBase64Url((await pairHere()).wrapPublicKey);
        Object.assign(state, { live: body.tokenSha256, key: body.seatKeySealed, own: '2026-03-06T10:00:00Z' });
        state.holders = [{ roleId: PERSON, person: true, since: '2026-02-01T10:00:00Z', nameSealed: body.nameSealed, leads: false, wrapPublicKey },
          ...(which === 'two' ? [{ roleId: MOTHER, person: true, since: '2026-03-05T10:00:00Z', nameSealed: null, leads: false, wrapPublicKey }] : [])];
        return say({ back: true });
      }
      if (parts[1] === 'change') return say({ thing: `seat:${SEAT}`, roleId: PERSON, persons: [PERSON] });
      if (parts[3] === 'link') return say({ ready: true, state: state.own === null ? 'known' : 'own', ownAt: state.own, waits: which === 'waits', claimedAt, exposed: false, learnOnly: false, held: true, me: PERSON, holders: state.holders, notes: state.notes });
      if (parts[3] === 'own-link') { state.live = JSON.parse(String(init!.body)).tokenSha256; row = { ...row!, linkSealed: JSON.parse(String(init!.body)).linkSealed }; return say({ made: true }); }
      if (parts[3] === 'let-go') { state.holders = []; return say({ left: true }); }
    }
    if (parts[0] !== 'seat') return say({ error: 'no' }, 401);
    if (view === 'closed' && parts[2] === 'claim') return q.get('say') === 'no' ? say({ error: 'no' }, 429) : say({ said: true });
    if (view === 'closed') return say({ ready: true, state: 'ended', kind: which, held: q.get('held') === '1', claimed: q.get('claimed') === '1', maySay: q.get('say') !== null, at: '2026-03-04T10:00:00Z' });
    if (parts[2] === 'chats') return say({ seatId: SEAT, identity: null, chats: [] });
    if (parts[2] === 'take') {
      const body = JSON.parse(String(init!.body)) as { tokenSha256: string; seatKeySealed: string };
      Object.assign(state, { live: body.tokenSha256, key: body.seatKeySealed, handed: '', own: '2026-03-05T10:00:00Z' });
      return say({ taken: true });
    }
    if (parts[2] === 'bind' || parts[2] === 'holder-link') return say({ bound: true, kept: true });
    const handed = token === state.handed;
    if (which === 'slow' && token === 'kept-link' && asked.some((a) => a.includes('take'))) await new Promise((done) => { setTimeout(done, 1200); });
    if (!handed && await hash(token) !== state.live) return say({ ready: true, state: 'ended', kind: 'person', at: '2026-03-05T10:00:00Z' });
    return say({ ready: true, seatId: SEAT, state: handed ? 'handed' : state.own === null ? 'known' : 'own', verify: null, seatKeySealed: handed ? state.key : null, ownAt: state.own, exposed: which === 'known', held: state.holders.length > 0, holders: state.holders, learnOnly: false, claimedAt, waits: which === 'waits', notes: state.notes });
  };
}

function Page() {
  const [held, setHeld] = useState(false);
  const [passed, setPassed] = useState(false);
  const ask = linkToAsk(PATH, null);
  return passed || ask === null
    ? <p className="wk-lede" data-page="">{`${allSeats().length} place`}</p>
    : <div data-held={String(held)}><LinkGate token={ask} path={PATH} onHold={() => setHeld(true)} onPass={() => setPassed(true)} /></div>;
}

/** The page takes the new link, as the real one does; `case=slow`: the answer about the old link comes last. */
function Care() {
  const [token, setToken] = useState('kept-link');
  useEffect(() => { const again = (): void => setToken((now) => allSeats()[0] ?? now); window.addEventListener(SEATS_EVENT, again); return () => window.removeEventListener(SEATS_EVENT, again); }, []);
  return <LinkCare seat={{ token, seatId: SEAT, seatKey, accounts: 0, leaderHolds: false }} />;
}

function Office() {
  const row = { seatId: SEAT, status: 'active', viewCount: 1, createdAt: '2026-03-01T10:00:00Z', expiresAt: null, revokedAt: null, under: PATH, personHolds: which === 'held' || claimedAt !== null, claimedAt, claimHand: claimedAt === null ? null : which === 'claimed', handedAt: which === 'waits' ? '2026-03-03T10:00:00Z' : null, linkSealed: null, claims: claimedAt === null ? null : state.holders };
  const links = {
    rows: new Map([[SEAT, row]]), theirs: true, peek: async () => null, forSms: async () => 'https://example.org/#/parish/class', renew: async () => 'https://example.org/#/parish/class?miejsce=new-link.key',
    key: async () => seatKey, warm: async () => undefined, reload: async () => undefined, areaOf: () => 'a'
  } as unknown as SeatLinks;
  return <SendPanel seatId={SEAT} registrationId="r" values={new Map()} fields={[]} checks={[]} links={links} onError={() => undefined} onChanged={() => undefined} />;
}

void start().then(async () => {
  if (view === 'back') await placesOfWhoever();
  if (view === 'handed' || view === 'closed') keepFromAddress(`#/${PATH}?miejsce=handed-link.${toBase64Url(key)}`);
  if (view === 'care' || view === 'bind') remember('kept-link', fromBase64Url(toBase64Url(key)), PATH);
  createRoot(document.getElementById('root')!).render(
    <main className="wk-main" style={{ padding: 16 }}>
      {view === 'care' && which === 'slow' ? <Care /> : view === 'care' ? <LinkCare seat={{ token: 'kept-link', seatId: SEAT, seatKey, accounts: state.holders.length, leaderHolds: which === 'accounts', claimed: claimedAt !== null }} />
        : view === 'bind' ? <BindSeat seat={{ token: 'kept-link', seatId: SEAT, seatKey, recipientName: 'Nela Harbour' }} />
        : view === 'account' ? <PlaceAccess seatId={SEAT} row={row!} onGone={() => { (globalThis as any).__gone = true; }} />
        : view === 'many' ? <HandLinks people={['Ada', 'Ben', 'Cleo'].map((name, i) => ({ seatId: `s${i}`, name, check: [] }))} onDone={() => undefined} onClose={() => { (globalThis as any).__closed = true; }}
          hand={async (id) => { asked.push(`hand ${id}`); if (id === 's1' && !asked.slice(0, -1).includes('hand s1')) throw new Error('no'); return `https://example.org/#/parish/class?miejsce=${id}.key`; }} />
        : view === 'back' ? <TakenAwayHere path={PATH} />
        : view === 'kinds' ? <><CodeKind kind="old" /><CodeKind kind="learning" /></>
        : view === 'codes' ? <OldCodes me={{} as never} klass={{ areaId: 'class-1', joinInvitationId: 'i1' } as never} kind="old" onReplaced={() => undefined} />
          : view === 'office' ? <Office /> : <Page />}
      <UiHosts />
    </main>
  );
});
