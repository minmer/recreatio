/**
 * How one enters a group, and who sees what, with made-up persons (`app-group-entry-check.mjs`). `?view=overview&case=<case>`, `?view=sides&case=<case>` (a group that whole groups enter), `?view=edit&case=<case>`,
 * `?view=new`, `?view=enter&case=<case>`, `?view=who&case=<case>`, `?view=older`, `?view=part&case=<part>`, `?view=member&case=<case>` (what another group asks a member), `?view=slot&case=<case>` (the same at the entrance), `?view=groups&case=<case>` (the page of a group about other groups), `?view=enters` (a leader brings a group), each with `&lang=&mode=`. The group, its parts and all keys are made on this page by the code of the app itself; the service is
 * a small one in memory that keeps what it is sent. Nothing here is real.
 */
import { createRoot } from 'react-dom/client';
import '../../src/app/styles/base.css';
import '../../src/app/ui/ui.css';
import '../../src/app/groupspace/groupspace.css';
import { aad, Field, fromBase64Url, newRolePair, seal, sealText, toBase64Url, wrapKey } from '../../src/app/core/crypto';
import { Ring, type SealedRole } from '../../src/app/core/keys';
import { holdRing } from '../../src/app/core/names';
import { planGroup, readBlueprint } from '../../src/app/groups/groupPlan';
import { buildGroup } from '../../src/app/groups/groupCreate';
import { NewGroup } from '../../src/app/groups/NewGroup';
import weekly from '../../src/app/groups/blueprints/weekly-group.json';
import { EditEntry } from '../../src/app/groupspace/entry/EditEntry';
import { EnterBox } from '../../src/app/groupspace/entry/EnterPage';
import { MemberGoing } from '../../src/app/groupspace/entry/ForMembers';
import { GroupEnters } from '../../src/app/groupspace/entry/GroupEnters';
import type { Going, SentCopy } from '../../src/app/groupspace/entry/groups';
import { GroupSlot } from '../../src/app/groupspace/entry/GroupSlot';
import { GroupsPage } from '../../src/app/groupspace/entry/GroupsPage';
import { Overview } from '../../src/app/groupspace/entry/Overview';
import { Sides } from '../../src/app/groupspace/entry/Sides';
import { OlderGroup } from '../../src/app/groupspace/entry/OlderGroup';
import { PartPage } from '../../src/app/groupspace/entry/PartPage';
import { WhoSeesPage } from '../../src/app/groupspace/entry/WhoSees';
import { valueAad } from '../../src/app/forms/form';
import { registerGroupThings } from '../../src/app/people/things';
import { seatAad } from '../../src/app/seats/seat';
import type { Asked, Description, OwnEntry, Place } from '../../src/app/groupspace/entry/model';

const q = new URLSearchParams(location.search);
const view = q.get('view') ?? 'overview';
const which = q.get('case') ?? 'plain';
const lang = q.get('lang') ?? 'en';
document.documentElement.dataset.mode = q.get('mode') ?? 'light';
document.documentElement.dataset.look = 'trail';
document.documentElement.dataset.scheme = 'sand';
document.documentElement.lang = lang;
(globalThis as any).__recreatioI18n.app = lang;

const id = (n: number) => `0a1b2c3d-0000-4000-8000-${String(n).padStart(12, '0')}`;
const boss = { id: id(900), version: 2, name: 'Quiet Meadow Association', address: 'Sample Street 1, 12345 Sampletown', email: 'office@example.org', phone: null, dpo: null, authority: null };
const W = { en: 0, de: 1, pl: 2 }[lang as 'en' | 'de' | 'pl'] ?? 0;
const w = (...all: string[]) => all[W]!;

/* -- The overview alone ------------------------------------------------------------------------------------------ */

const asked = (n: number, label: string, kept: string, shown: boolean, purpose: string, more: Partial<Asked> = {}): Asked => ({
  id: id(n), kind: 'line', identity: 'none', label, help: null, options: null, purpose, required: true, when: null, kept, shown, until: null, replaces: null, ...more
});
const place = (key: string, administrators: number, leaders: number, members: number, others: number, added: Partial<Place> = {}): Place => {
  const p = { key, administrators, leaders, members, others, links: 0, outside: others > 0, wide: key === 'person' ? leaders + members > 0 : key === 'leaders' && members > 0, everybody: false, ai: false, ...added };
  return { ...p, more: p.outside || p.wide || p.links > 0 || p.everybody || p.ai };
};
const entries: Asked[] = [
  asked(1, w('First name', 'Vorname', 'Imię'), 'leaders', true, w('So that the others know how to call you.', 'Damit die anderen wissen, wie du heisst.', 'Żeby inni wiedzieli, jak masz na imię.')),
  asked(2, w('Surname', 'Nachname', 'Nazwisko'), 'leaders', true, w('For the list of the journey.', 'Für die Liste der Fahrt.', 'Do listy uczestników wyjazdu.')),
  asked(3, w('What you do not eat', 'Was du nicht isst', 'Czego nie jesz'), 'leaders', false, w('For the kitchen of the house.', 'Für die Küche im Haus.', 'Dla kuchni w domu.'), { required: false, until: '2027-08-15' }),
  asked(4, w('Birthday', 'Geburtstag', 'Data urodzenia'), 'person', false, w('The insurance asks for it.', 'Die Versicherung fragt danach.', 'Pyta o to ubezpieczyciel.')),
  asked(5, w('Consent of your parents', 'Einverständnis deiner Eltern', 'Zgoda rodziców'), 'person', false, w('Without it we may not take you along.', 'Ohne sie dürfen wir dich nicht mitnehmen.', 'Bez niej nie możemy cię zabrać.'), { when: 'minor' })
];
const describe = (places: Place[], more: Partial<Description> = {}): Description => ({
  areaId: id(100), name: 'Quiet Meadow', version: 1, asking: 'no', who: 'persons', roles: [], entries, members: null,
  parts: [{ key: 'leaders', part: 'leaders' }, { key: 'person', part: 'person' }], places, controller: boss as Description['controller'], ...more
});
const CASES: Record<string, () => Description> = {
  plain: () => describe([place('group', 2, 3, 14, 0), place('person', 2, 0, 0, 0), place('leaders', 2, 3, 0, 0)]),
  odd: () => describe([place('group', 1, 3, 14, 2, { links: 3, everybody: true, ai: true, live: true }), place('person', 1, 1, 0, 1, { links: 1 }), place('leaders', 1, 3, 2, 5, { ai: true })]),
  stranger: () => describe([{ key: 'group', more: false }, { key: 'person', more: true }, { key: 'leaders', more: true }], { name: null }),
  nobody: () => describe([place('group', 1, 0, 0, 0), place('person', 1, 0, 0, 0), place('leaders', 1, 0, 0, 0)], { controller: null }),
  nothing: () => describe([place('group', 1, 0, 0, 0)], { entries: [] })
};
/* Whole groups enter as well: `both`, only they (`groups`), and nothing is asked about their members (`silent`). */
const ofGroup: Asked[] = [
  asked(6, w('Name of the group', 'Name der Gruppe', 'Nazwa grupy'), 'leaders', true, w('So that we know who comes.', 'Damit wir wissen, wer kommt.', 'Żebyśmy wiedzieli, kto przyjedzie.'), { about: 'name' }),
  asked(7, w('Who leads it, and how do we reach them?', 'Wer leitet sie, und wie erreichen wir sie?', 'Kto ją prowadzi i jak się skontaktować?'), 'leaders', false, w('For questions before the journey.', 'Für Fragen vor der Fahrt.', 'Na pytania przed wyjazdem.'), { about: 'lead' })
];
const withGroups = (): Description => describe([place('group', 2, 3, 14, 0, { live: which === 'both' }), place('person', 2, 0, 0, 0), place('leaders', 2, 3, 0, 0)], {
  who: which === 'groups' ? 'groups' : 'both', entries: [...entries, ...ofGroup], members: which === 'silent' ? null : [id(1), id(3)]
});

/* Entering: the names are fields of their own here. Two public halves of real keys, so that the answers are really sealed. */
const town = asked(6, w('Where you get on', 'Wo du einsteigst', 'Gdzie wsiadasz'), 'leaders', false, w('For the stops of the coach.', 'Für die Halte des Busses.', 'Żeby zaplanować przystanki.'), { replaces: id(8) });
let [forPerson, forLeaders] = ['', ''];
const entrance = (mine: readonly OwnEntry[]) => ({
  ...CASES.stranger!(), name: which === 'account' || view === 'who' ? 'Quiet Meadow' : null, version: 3, open: which !== 'closed', stamp: 'stamp-1', keys: { person: forPerson, leaders: forLeaders }, mine,
  entries: (which === 'short' ? entries.slice(0, 1) : which === 'news' ? [...entries, town] : entries).map((e): Asked => ({ ...e, ...(which === 'shows' && e.id === id(3) ? { shown: true } : which === 'told' && e.id === id(3) ? { until: null } : {}), kind: e.id === id(4) ? 'date' : e.id === id(5) ? 'consent' : 'line', identity: e.id === id(1) ? 'given_name' : e.id === id(2) ? 'surname' : e.id === id(4) ? 'born' : 'none' }))
});
const own = (more: Partial<OwnEntry> = {}): OwnEntry => ({ registrationId: id(700), seatId: id(701), roleId: PERSON_ID, letIn: true, version: 3, askedVersion: 3, agreed: false, allowed: more.agreed === true ? YES() : [], named: false, ...more });
/* What this person said yes to: the surname had another spelling then. */
const YES = () => [{ id: id(1), label: entries[0]!.label }, { id: id(2), label: which === 'told' || which === 'renamed' ? w('Surnam', 'Nachnam', 'Nazwiko') : entries[1]!.label }];
const PERSON_ID = id(500);
const entered = { mine: [] as OwnEntry[], posts: 0 };

/** Ada's answers and the empty ones of a minor, sealed as the app seals them; the surname also hides whether the wrong part was opened. */
const GIVEN: readonly (readonly [number, string])[] = [[1, 'Ada'], [2, 'Meadow'], [3, w('Nuts', 'Nüsse', 'Orzechy')], [4, '1990-05-01'], [8, 'Riverton']];
const inPart = (n: number): 'person' | 'leaders' => (n === 4 || n === 5 ? 'person' : 'leaders');
interface Sealed { readonly fieldId: string; readonly sealed: string; readonly wrappedKey: string; readonly officeKeySealed: null; readonly seatKeySealed: string }
async function sealedAnswers(given: readonly (readonly [number, string])[], seatKey: Uint8Array): Promise<Sealed[]> {
  return Promise.all(given.map(async ([n, text]) => {
    const key = crypto.getRandomValues(new Uint8Array(32)), a = valueAad(id(n));
    return {
      fieldId: id(n), sealed: toBase64Url(await sealText(key, a, text)), officeKeySealed: null, seatKeySealed: toBase64Url(await seal(seatKey, a, key)),
      wrappedKey: toBase64Url(await wrapKey(fromBase64Url(inPart(n) === 'person' ? forPerson : forLeaders), a, key))
    };
  }));
}
/* What lies in a group from before, and in a part besides the entries. */
if (view === 'older' || view === 'part') registerGroupThings({
  id: 'sample', order: 1, load: async () => (view === 'part' ? [{ key: 'calendar:1', kind: 'calendar', icon: 'calendar', label: w('Meetings of the leaders', 'Treffen der Leitung', 'Spotkania prowadzących'), href: '#/' }] : [
    { key: `form:${id(60)}`, kind: 'form', icon: 'list', label: w('Sign-up for the journey', 'Anmeldung zur Fahrt', 'Zapisy na wyjazd'), href: '#/' }, { key: 'calendar:1', kind: 'calendar', icon: 'calendar', label: 'x', href: null }])
});

/* What lies there of what this person sent: the copy they open themselves. */
let copy: SentCopy | null = null;
/*
 * What another group says to a member since they answered: `boss` only who answers for the data; `all` everything else as well. `sent`: nothing new;
 * `over`: it asks nothing any more, and what was sent is still there; `closed`: the same in a browser without the key; `back`: the same after it was taken back; `none`: nothing was sent and nothing is asked; `link`: somebody with only the link of the group.
 */
const going = (): Going => {
  const none = { added: [], shown: [], purpose: [], wording: [], details: [], required: [], until: [], controller: true };
  const news = which === 'all' ? { ...none, added: [id(1)], purpose: [id(3)], wording: [{ id: id(2), before: w('Surnam', 'Nachnam', 'Nazwiko') }], details: [id(3)], required: [id(2)], until: [id(3)] } : none;
  return {
    entryId: id(800), areaId: id(801), name: w('Summer retreat', 'Sommerfahrt', 'Rekolekcje letnie'), since: '2026-12-01T10:00:00Z', open: true, version: 3, stamp: 'stamp-1', keys: { person: forPerson, leaders: forLeaders },
    entries: ['over', 'closed', 'none', 'back'].includes(which) ? [] : entries.slice(0, 3).map((e) => ({ ...e, shown: false })), parts: describe([]).parts, places: CASES.stranger!().places, controller: boss as Description['controller'],
    mine: which === 'link' || which === 'none' ? [] : [{ memberId: PERSON_ID, at: '2026-12-10T10:00:00Z', state: which === 'silent' || which === 'back' ? 'nothing' : which === 'aside' ? 'gone' : 'sent', again: which !== 'sent', news, sent: ['silent', 'aside', 'back'].includes(which) ? null : copy }]
  };
};

/* -- The service in memory ------------------------------------------------------------------------------------------- */

const PERSON = id(500);
const sent: { path: string; body: any }[] = [];
(window as any).__sent = sent;

async function madeUpGroup() {
  const pair = await newRolePair();
  const key = crypto.getRandomValues(new Uint8Array(32));
  const person: SealedRole = {
    id: PERSON, kind: 'person', isPersonal: true, createdAt: '2026-01-01T00:00:00Z', displayNameSealed: null, keyLayout: 0,
    wrapPublicKey: toBase64Url(pair.wrapPublicKey), signPublicKey: toBase64Url(pair.signPublicKey),
    wrapPrivateSealed: toBase64Url(await seal(key, aad('kernel', 'role', PERSON, Field.RoleWrapPrivate, 1), pair.wrapPrivateKey)),
    signPrivateSealed: toBase64Url(await seal(key, aad('kernel', 'role', PERSON, Field.RoleSignPrivate, 1), pair.signPrivateKey))
  } as SealedRole;
  const ring = Ring.ofRoles([{ role: person, key }]);
  const read = readBlueprint(weekly, 'built-in');
  if ('error' in read) throw new Error(read.error);
  const built = await buildGroup(ring, person, read.blueprint, planGroup(read.blueprint, 'Quiet Meadow', lang as 'en'), null, undefined, new Date(), true);
  return { ring, person, built };
}

async function service() {
  const { ring, person, built } = await madeUpGroup();
  const pairs = await Promise.all([newRolePair(), newRolePair()]);
  [forPerson, forLeaders] = pairs.map((p) => toBase64Url(p.wrapPublicKey)) as [string, string];
  const seatKey = crypto.getRandomValues(new Uint8Array(32));
  const answers = await sealedAnswers(GIVEN, seatKey);
  const seatKeySealed = toBase64Url(await wrapKey(fromBase64Url(person.wrapPublicKey), seatAad(id(701)), seatKey));
  copy = {
    seatId: id(701), forPerson: which === 'closed' ? toBase64Url(crypto.getRandomValues(new Uint8Array(384))) : seatKeySealed, forLink: null,
    values: answers.slice(0, 3).map((a, i) => ({ fieldId: a.fieldId, label: entries[i]!.label, kind: 'line', identity: 'none', sealed: a.sealed, seatKeySealed: a.seatKeySealed }))
  };
  const news = { left: true };
  holdRing(ring);
  (window as any).__keys = { ring, graph: { personRoleId: PERSON, roles: [person], edges: [] } };
  const parts = (built.batch.parts ?? []) as readonly any[];
  const areas = [built.batch.area as any, ...parts.map((p) => p.area)];
  const setups = new Map<string, any>(parts.map((p) => [p.area.areaId, { ...p.setup, version: 1 }]));
  const grants = (areaId: string): any[] => (areaId === built.areaId ? built.batch.grants as any[] : parts.find((p) => p.area.areaId === areaId)?.grants ?? []);
  const partOf = (kind: string): string => parts.find((p) => p.part === kind)?.area.areaId;
  const intakes = new Map(await Promise.all(pairs.map(async (pair, i) => {
    const areaId = partOf(i === 0 ? 'person' : 'leaders');
    return [areaId, { areaId, sealedForRoleId: PERSON, publicKey: toBase64Url(pair.wrapPublicKey), privateKeySealed: toBase64Url(await seal(ring.keyOf(PERSON), aad('intake', 'area', areaId, Field.EventIntakeKey, 1), pair.wrapPrivateKey)) }] as const;
  })));
  const linked = view === 'edit' && which === 'links';
  const state = { formId: linked ? id(60) : null as string | null, version: linked ? 1 : 0, asking: 'no', doc: null as any, fields: [] as any[], named: false, tied: which === 'past' };
  (window as any).__state = state;
  const G = built.areaId;
  const readers = (areaId: string) => [PERSON, ...grants(areaId).map((g) => g.roleId)];
  const rows = () => areas.map((a) => ({ areaId: a.areaId, name: a.name, currentEpoch: 1, heldEpochs: 1, publicEpochs: 0, myLevel: 'admin', mayCertify: true, parentAreaId: a.parentAreaId, publicLevel: 'none', seatLevel: 'own', personal: false, ownChat: null,
    partOf: a.areaId === G ? null : G, part: parts.find((p) => p.area.areaId === a.areaId)?.part ?? null }));
  (window as any).__areas = rows();
  const settings = () => ({
    areaId: G, described: state.version > 0, isClass: which === 'class', version: state.version, asking: state.asking, formId: state.formId,
    controller: which === 'nobody' ? null : boss,
    parts: which === 'older' ? [] : parts.map((p) => (which === 'notMine' && p.part === 'person' ? { part: p.part, key: p.part, areaId: null, readers: null } : { part: p.part, key: p.part, areaId: p.area.areaId, readers: readers(p.area.areaId) })),
    fields: state.formId === null ? null : state.fields.map((f) => ({ id: f.fieldId, areaId: f.areaId, kind: f.kind, identity: f.identityRole, required: f.isRequired })),
    nameFor: state.named ? null : PERSON,
    past: { ties: state.tied ? [{ chatId: id(64), formId: id(65), mayEnd: true }] : [], ...(which === 'past' ? { forms: [{ formId: id(60), asks: true, mayChange: true, keeps: [] }], small: [], links: [] }
      : linked ? { forms: [], small: [], links: [{ invitationId: id(61), label: w('Poster in the hall', 'Aushang im Saal', 'Plakat w sali') }, { invitationId: id(62), label: null }, { invitationId: id(63), label: w('Both choirs', 'Beide Chöre', 'Oba chóry'), mayAsk: false }] } : { forms: [], small: [], links: [] }) },
    doc: state.doc, versions: [], places: [place('group', 1, 0, 0, 0), place('person', 1, 0, 0, 0), place('leaders', 1, 0, 0, 0)]
  });

  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    const post = init?.method === 'POST';
    const body = post && init?.body !== undefined ? JSON.parse(String(init.body)) : null;
    if (post) sent.push({ path, body });
    const say = (answer: unknown, status = 200) => new Response(JSON.stringify(answer), { status, headers: { 'Content-Type': 'application/json' } });
    if ((window as any).__offline === true) throw new TypeError('no network');
    const has = (end: string) => path.endsWith(end);
    if (has('/workspace/entry/features')) return say({ describe: true, enter: which !== 'today' });
    if (has('/session')) return say({ accountId: id(1), loginId: 'sample' });
    if (has('/workspace/areas')) return say({ areas: rows() });
    if (has(`/workspace/area/${G}/entry/version`)) {
      if ((window as any).__refuse !== undefined) return say({ error: 'Po polsku.', code: (window as any).__refuse }, 409);
      if (state.doc !== null && JSON.stringify(state.doc) === JSON.stringify(body.doc)) return say({ areaId: G, version: state.version, changed: false });
      state.version += 1; state.doc = body.doc;
      return say({ areaId: G, version: state.version, changed: true });
    }
    if (has(`/workspace/area/${G}/entry`)) {
      if (!post) return say(settings());
      if (body.formId !== undefined) state.formId = body.formId;
      if (body.asking !== undefined) state.asking = body.asking;
      return say({ areaId: G, version: state.version });
    }
    if (path.endsWith(`/workspace/area/${G}/going`)) {
      const one = { entryId: id(800), areaId: id(801), name: w('Summer retreat', 'Sommerfahrt', 'Rekolekcje letnie'), letIn: true, since: '2026-12-01T10:00:00Z', endedAt: null, mine: true, people: 2, asks: [], answered: [] };
      return say({ areaId: G, people: [], roles: [], going: view !== 'groups' || which === 'certify' || which === 'taken' ? [] : which === 'waiting' ? [{ ...one, letIn: false, name: null }] : which === 'left' ? [{ ...one, endedAt: '2026-12-27T10:00:00Z', stays: true }]
        : [{ ...one, more: which === 'more', stays: which === 'stays' }] });
    }
    if (path.endsWith(`/area/${G}/going`)) return say({ areaId: G, members: which === 'link' ? [] : [PERSON],
      ended: which === 'left' ? [{ entryId: id(800), name: w('Summer retreat', 'Sommerfahrt', 'Rekolekcje letnie'), endedAt: '2026-12-27T10:00:00Z', sent: false }] : [], going: view === 'slot' ? [going()] : [] });
    if (view === 'groups' && has('/entry/people')) {
      const one = { seatId: id(721), roleId: id(504), letIn: true, version: 3, askedVersion: 3, agreed: true, at: '2026-12-22T10:00:00Z', byOffice: false, group: true, leading: 2 };
      return say({
        areaId: G, version: 3, asking: 'no', formId: which === 'certify' ? null : id(60), personAreaId: null, roles: [], people: ['plain', 'waiting', 'left'].includes(which) ? [] : [{ ...one, registrationId: id(720), more: which === 'taken', stays: which === 'stays' }],
        through: { entries: [], left: which === 'left' ? [{ registrationId: id(720), at: '2026-12-27T10:00:00Z', stays: true }] : [], back: which === 'taken' && !sent.some((x) => x.path.endsWith('/remove')) ? [{ registrationId: id(700), at: '2026-12-24T10:00:00Z' }] : [] }
      });
    }
    if (view === 'groups' && /\/registration\/[^/]+\/(hide|remove)$/.test(path)) return say({ removed: true, hidden: true });
    if (view === 'groups' && has('/leave')) return say({ error: 'Po polsku.', code: 'last' }, 409);
    if (view === 'part' || view === 'older' || view === 'groups') {
      const intake = /\/workspace\/area\/([^/]+)\/intake$/.exec(path);
      if (intake !== null) return say(intakes.get(intake[1]!) ?? {}, intakes.has(intake[1]!) ? 200 : 404);
      if (path.includes('/registrations')) return say({ registrations: [{ registrationId: id(700), seatId: id(701), roleId: PERSON, submittedAt: '2026-12-20T10:00:00Z', withdrawnAt: null, hidden: false, values: answers, checks: [], confirmedAt: null, baseId: null }] });
      if (/\/workspace\/part\/[^/]+\/fields$/.test(path)) return say({ fields: entries.map((e) => ({ fieldId: e.id, areaId: partOf(inPart(Number(e.id.slice(-3)))), kind: 'line', identityRole: e.id === id(4) ? 'born' : 'none', position: 0 })), design: null });
      if (has('/entry/inside')) {
        const one = { letIn: true, byOffice: false, askedVersion: 3, agreed: true, positions: [], missing: [], maybe: [], cleared: [], roleId: PERSON };
        return say({
          areaId: G, version: 3, formId: id(60), notesId: null, before: { persons: [id(503)], places: 1 },
          parts: parts.map((p) => ({ areaId: p.area.areaId, part: p.part, key: p.part, leads: true })),
          people: [{ ...one, registrationId: id(700), seatId: id(701), at: '2026-12-20T10:00:00Z' }, { ...one, registrationId: id(710), seatId: id(711), roleId: null, byOffice: true, at: '2026-12-21T10:00:00Z', missing: [id(2), id(4)] },
            { ...one, registrationId: id(720), seatId: id(721), roleId: id(504), group: true, at: '2026-12-22T10:00:00Z' }],
          overdue: [{ fieldId: id(4), label: entries[3]!.label, count: 2, until: '2026-12-01' }]
        });
      }
    }
    const area = /\/workspace\/area\/([^/]+)\/(keys|members|setup)$/.exec(path);
    if (area !== null) {
      const [, areaId, what] = area as unknown as [string, string, string];
      if (what === 'keys') return say({ keys: [{ roleId: PERSON, epoch: 1, sealedBlob: areas.find((a) => a.areaId === areaId)?.wrappedKey ?? null, sealedHeld: null }] });
      if (what === 'members' && view === 'older') {
        return say({ areaId, members: [
          { roleId: PERSON, kind: 'person', wrapPublicKey: person.wrapPublicKey, capabilities: ['admin', 'write', 'read'] }, { roleId: id(502), kind: 'person', wrapPublicKey: '', capabilities: ['admin'] },
          ...grants(areaId).map((g) => ({ roleId: g.roleId, kind: 'group', wrapPublicKey: '', capabilities: [g.certificate.capability] }))
        ] });
      }
      if (what === 'members') return say({ areaId, members: grants(areaId).map((g) => ({ roleId: g.roleId, kind: 'group', wrapPublicKey: '', capabilities: [g.certificate.capability] })) });
      if (!post) return say({ setup: setups.get(areaId) ?? null });
      if (body.version !== (setups.get(areaId)?.version ?? 0)) return say({ error: 'changed' }, 409);
      setups.set(areaId, { ...body, version: body.version + 1 });
      return say({ version: body.version + 1 });
    }
    if (has('/workspace/module') && post) return say({ moduleId: body.moduleId });
    if (/\/workspace\/part\/[^/]+\/fields$/.test(path)) return say({ fields: state.fields, design: null });
    if (/\/workspace\/part\/[^/]+\/field$/.test(path)) { state.fields.push({ ...body, options: null, currentEpoch: 1 }); return say({ fieldId: body.fieldId }); }
    const field = /\/workspace\/field\/([^/]+)(\/remove)?$/.exec(path);
    if (field !== null) {
      if (field[2] !== undefined) state.fields = state.fields.filter((f) => f.fieldId !== field[1]);
      else state.fields = state.fields.map((f) => (f.fieldId === field[1] ? { ...f, ...body, areaId: body.moveTo ?? f.areaId } : f));
      return say({ removed: true });
    }
    if (/\/intake\/[^/]+$/.test(path)) return say({ publicKey: 'AA', controller: boss });
    if (has('/workspace/groups')) return say({ areaId: body.area.areaId, ...(which === 'old' || body.parts === undefined ? {} : { partIds: body.parts.map((p: any) => p.area.areaId) }) });
    if (has('/controller')) return say({ areaId: G, controller: which === 'nobody' ? null : boss });
    if (has('/workspace/controllers')) return say({ records: [] });
    if (has('/entry/mine')) {
      const fresh = which === 'news' && news.left;
      return say({ version: 3, notes: true, entries: entered.mine.map((m) => ({
        ...m, seatKeySealed, values: answers, cleared: [], shownSealed: null, shownEpoch: null,
        news: {
          added: fresh ? [id(6)] : [], shown: !news.left ? [] : which === 'shows' ? [id(3)] : which === 'renamed' ? [id(2)] : [], purpose: fresh || (which === 'told' && news.left) ? [id(3)] : [],
          wording: news.left && (which === 'told' || which === 'renamed') ? [{ id: id(2), before: YES()[1]!.label }] : [],
          details: which === 'told' && news.left ? [id(4)] : [], required: which === 'told' && news.left ? [id(3)] : [], until: which === 'told' && news.left ? [id(3)] : [], controller: which === 'told' && news.left
        },
        older: which === 'news' ? [{ id: id(8), label: w('Town', 'Ort', 'Miejscowość'), kind: 'line', identity: 'none', kept: 'leaders' }] : []
      })) });
    }
    if (has('/entry/answers') && post) { news.left = false; return say({ registrationId: body.registrationId }); }
    if (/\/going\/[^/]+\/(keep|nothing)$/.test(path)) return say({ sent: false });
    if (has('/entry/members')) return say({ people: [], total: 1, leadersNamed: true, nameFor: null });
    if (has(`/workspace/area/${G}/names`) && post) state.named = true;
    if (has('/entry/shown') || has(`/workspace/area/${G}/names`)) return say({});
    if (path.includes('/workspace/audience/chat/') && post) { state.tied = false; return say({ linked: false }); }
    if (view === 'enter' || view === 'who' || view === 'part') {
      if (/\/entry\/(agree|leave)$/.test(path)) {
        if (which === 'elsewhere' && path.endsWith('leave')) return say({ error: 'Po polsku.', code: 'elsewhere' }, 409);
        entered.mine = path.endsWith('leave') ? [] : entered.mine.map((m) => ({ ...m, agreed: body.agreed, allowed: body.agreed ? YES() : [], named: false }));
        return say({ registrationId: body.registrationId });
      }
      if (has(`/area/${G}/entry`) && post) {
        entered.posts += 1;
        const no = (window as any).__refuse;
        if (no !== undefined) { if (no === 'changed') (window as any).__refuse = undefined; return say({ error: 'Po polsku.', code: no }, 409); }
        return say({ areaId: G, registrationId: id(700), seatId: body.seat.seatId, letIn: which === 'in' });
      }
      if (has(`/area/${G}/entry`) && which !== 'none') return say({ ...entrance(entered.mine), areaId: G });
    }
    if (has(`/area/${G}/entry`)) return which === 'none' ? say({ error: 'Nie ma takiej grupy.' }, 404) : say(CASES.plain!());
    return say({ error: 'nothing here' }, 404);
  }) as typeof fetch;
  return G;
}

const root = createRoot(document.getElementById('root')!);
if (view === 'overview') {
  root.render(<main className="wk-main"><div className="gs-page gs-plain"><h1 className="wk-h1">Quiet Meadow</h1><Overview description={CASES[which]!()} /></div></main>);
} else if (view === 'sides') {
  root.render(<main className="wk-main"><div className="gs-page gs-plain"><Sides description={withGroups()} heading={1} /></div></main>);
} else {
  void service().then((G) => {
    (window as any).__group = G;
    const who = { accountId: id(1), loginId: 'sample' } as any;
    if (view === 'who' && which !== 'plain') entered.mine = [own(which === 'agreed' ? { agreed: true } : which === 'waiting' ? { letIn: false } : ['news', 'told', 'shows', 'renamed'].includes(which) ? { askedVersion: 2, agreed: true, named: true } : {})];
    const { ring } = (window as any).__keys;
    const { graph } = (window as any).__keys;
    const caller = { kind: 'account', areaId: G, areaName: 'Quiet Meadow', level: 'read', who, areas: (window as any).__areas ?? [], me: { ring, names: new Map([[PERSON, 'Ada Meadow']]), roles: graph.roles }, key: async () => undefined } as any;
    /* Somebody who only holds the link of their group. */
    const asLink = { kind: 'link', areaId: G, areaName: 'Quiet Meadow', level: 'read', token: 'link-1', label: null, held: { links: [{ token: 'link-1', info: { invitationId: id(61), roleId: id(502) } }] }, key: async () => undefined } as any;
    root.render(
      <main className="wk-main">
        {view === 'new' ? <NewGroup who={who} parentAreaId={G} onClose={() => undefined} />
          : view === 'older' ? <OlderGroup caller={caller} back="#/moje" />
          : view === 'member' ? <div className="gs-page gs-plain"><h1 className="wk-h1">Quiet Meadow</h1><MemberGoing caller={which === 'link' ? asLink : caller} mine={{ self: which === 'link' ? null : { kind: 'account', ring }, list: { areaId: G, members: which === 'link' ? [] : [PERSON], going: [going()], ended: [] } }} g={going()} look={async () => undefined} /></div>
          : view === 'slot' ? <div className="gs-page gs-plain"><h1 className="wk-h1">Quiet Meadow</h1><GroupSlot caller={which === 'link' ? asLink : caller} lead={false} again={() => undefined} /></div>
          : view === 'groups' ? <GroupsPage caller={{ ...caller, level: which === 'certify' ? 'read' : 'admin', area: { mayCertify: true } }} back="#/moje" again={() => undefined} />
          : view === 'enters' ? <div className="gs-page gs-plain"><h1 className="wk-h1">Quiet Meadow</h1><GroupEnters whole={{ ...withGroups(), name: 'Quiet Meadow', open: true, stamp: 'stamp-1', keys: { person: forPerson, leaders: forLeaders }, mine: [] }} me={caller.me} who={who} link={null} alone={null} personIn={false} onIn={() => undefined} /></div>
          : view === 'part' ? <PartPage caller={caller} part={which} back="#/moje" />
          : view === 'who' ? <WhoSeesPage caller={caller} back="#/moje" again={() => undefined} />
          : view === 'enter' ? <div className="gs-page gs-plain"><h1 className="wk-h1">Quiet Meadow</h1><EnterBox areaId={G} who={null} link={null} onIn={() => { (window as any).__in = true; }} none={<p data-none="">none</p>} /></div> : <EditEntry areaId={G} who={who} back="#/moje" />}
      </main>
    );
  }, (e: unknown) => { document.body.textContent = `harness: ${String((e as Error).stack ?? e)}`; });
}
