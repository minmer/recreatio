/**
 * How one enters a group, and who sees what, with made-up persons (`app-group-entry-check.mjs`). `?view=overview&case=<case>`, `?view=sides&case=<case>` (a group that whole groups enter), `?view=edit&case=<case>`,
 * `?view=new`, `?view=enter&case=<case>`, `?view=who&case=<case>`, each with `&lang=&mode=`. The group, its parts and all keys are made on this page by the code of the app itself; the service is
 * a small one in memory that keeps what it is sent. Nothing here is real.
 */
import { createRoot } from 'react-dom/client';
import '../../src/app/styles/base.css';
import '../../src/app/ui/ui.css';
import '../../src/app/groupspace/groupspace.css';
import { aad, Field, newRolePair, seal, toBase64Url } from '../../src/app/core/crypto';
import { Ring, type SealedRole } from '../../src/app/core/keys';
import { holdRing } from '../../src/app/core/names';
import { planGroup, readBlueprint } from '../../src/app/groups/groupPlan';
import { buildGroup } from '../../src/app/groups/groupCreate';
import { NewGroup } from '../../src/app/groups/NewGroup';
import weekly from '../../src/app/groups/blueprints/weekly-group.json';
import { EditEntry } from '../../src/app/groupspace/entry/EditEntry';
import { EnterBox } from '../../src/app/groupspace/entry/EnterPage';
import { Overview } from '../../src/app/groupspace/entry/Overview';
import { Sides } from '../../src/app/groupspace/entry/Sides';
import { WhoSeesPage } from '../../src/app/groupspace/entry/WhoSees';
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
const boss = { id: id(900), name: 'Quiet Meadow Association', address: 'Sample Street 1, 12345 Sampletown', email: 'office@example.org', phone: null, dpo: null, authority: null };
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
  odd: () => describe([place('group', 1, 3, 14, 2, { links: 3, everybody: true, ai: true }), place('person', 1, 1, 0, 1, { links: 1 }), place('leaders', 1, 3, 2, 5, { ai: true })]),
  stranger: () => describe([{ key: 'group', more: false }, { key: 'person', more: true }, { key: 'leaders', more: true }], { name: null }),
  nobody: () => describe([place('group', 1, 0, 0, 0), place('person', 1, 0, 0, 0), place('leaders', 1, 0, 0, 0)], { controller: null }),
  nothing: () => describe([place('group', 1, 0, 0, 0)], { entries: [] })
};
/* Whole groups enter as well: `both`, only they (`groups`), and nothing is asked about their members (`silent`). */
const ofGroup: Asked[] = [
  asked(6, w('Name of the group', 'Name der Gruppe', 'Nazwa grupy'), 'leaders', true, w('So that we know who comes.', 'Damit wir wissen, wer kommt.', 'Żebyśmy wiedzieli, kto przyjedzie.'), { about: 'name' }),
  asked(7, w('Who leads it, and how do we reach them?', 'Wer leitet sie, und wie erreichen wir sie?', 'Kto ją prowadzi i jak się skontaktować?'), 'leaders', false, w('For questions before the journey.', 'Für Fragen vor der Fahrt.', 'Na pytania przed wyjazdem.'), { about: 'lead' })
];
const withGroups = (): Description => describe([place('group', 2, 3, 14, 0), place('person', 2, 0, 0, 0), place('leaders', 2, 3, 0, 0)], {
  who: which === 'groups' ? 'groups' : 'both', entries: [...entries, ...ofGroup], members: which === 'silent' ? null : [id(1), id(3)]
});

/* Entering: the names are fields of their own here. Two public halves of real keys, so that the answers are really sealed. */
let [forPerson, forLeaders] = ['', ''];
const entrance = (mine: readonly OwnEntry[]) => ({
  ...CASES.stranger!(), name: which === 'account' || view === 'who' ? 'Quiet Meadow' : null, version: 3, open: which !== 'closed', stamp: 'stamp-1', keys: { person: forPerson, leaders: forLeaders }, mine,
  entries: (which === 'short' ? entries.slice(0, 1) : entries).map((e): Asked => ({ ...e, kind: e.id === id(4) ? 'date' : e.id === id(5) ? 'consent' : 'line', identity: e.id === id(1) ? 'given_name' : e.id === id(2) ? 'surname' : e.id === id(4) ? 'born' : 'none' }))
});
const own = (more: Partial<OwnEntry> = {}): OwnEntry => ({ registrationId: id(700), seatId: id(701), roleId: PERSON_ID, letIn: true, version: 3, askedVersion: 3, agreed: false, named: false, ...more });
const PERSON_ID = id(500);
const entered = { mine: [] as OwnEntry[], posts: 0 };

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
  [forPerson, forLeaders] = (await Promise.all([newRolePair(), newRolePair()])).map((p) => toBase64Url(p.wrapPublicKey)) as [string, string];
  holdRing(ring);
  (window as any).__keys = { ring, graph: { personRoleId: PERSON, roles: [person], edges: [] } };
  const parts = (built.batch.parts ?? []) as readonly any[];
  const areas = [built.batch.area as any, ...parts.map((p) => p.area)];
  const setups = new Map<string, any>(parts.map((p) => [p.area.areaId, { ...p.setup, version: 1 }]));
  const grants = (areaId: string): any[] => (areaId === built.areaId ? built.batch.grants as any[] : parts.find((p) => p.area.areaId === areaId)?.grants ?? []);
  const state = { formId: null as string | null, version: 0, asking: 'no', doc: null as any, fields: [] as any[] };
  (window as any).__state = state;
  const G = built.areaId;
  const readers = (areaId: string) => [PERSON, ...grants(areaId).map((g) => g.roleId)];
  const settings = () => ({
    areaId: G, described: state.version > 0, isClass: which === 'class', version: state.version, asking: state.asking, formId: state.formId,
    controller: which === 'nobody' ? null : boss,
    parts: which === 'older' ? [] : parts.map((p) => (which === 'notMine' && p.part === 'person' ? { part: p.part, key: p.part, areaId: null, readers: null } : { part: p.part, key: p.part, areaId: p.area.areaId, readers: readers(p.area.areaId) })),
    fields: state.formId === null ? null : state.fields.map((f) => ({ id: f.fieldId, areaId: f.areaId, kind: f.kind, identity: f.identityRole, required: f.isRequired })),
    doc: state.doc, versions: [], places: [place('group', 1, 0, 0, 0), place('person', 1, 0, 0, 0), place('leaders', 1, 0, 0, 0)],
    past: { forms: [], small: [], links: [] }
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
    if (has('/workspace/areas')) {
      return say({ areas: areas.map((a) => ({ areaId: a.areaId, name: a.name, currentEpoch: 1, heldEpochs: 1, publicEpochs: 0, myLevel: 'admin', mayCertify: true, parentAreaId: a.parentAreaId, publicLevel: 'none', seatLevel: 'own', personal: false, ownChat: null,
        partOf: a.areaId === G ? null : G, part: parts.find((p) => p.area.areaId === a.areaId)?.part ?? null })) });
    }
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
    const area = /\/workspace\/area\/([^/]+)\/(keys|members|setup)$/.exec(path);
    if (area !== null) {
      const [, areaId, what] = area as unknown as [string, string, string];
      if (what === 'keys') return say({ keys: [{ roleId: PERSON, epoch: 1, sealedBlob: areas.find((a) => a.areaId === areaId)?.wrappedKey ?? null, sealedHeld: null }] });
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
    if (view === 'enter' || view === 'who') {
      if (/\/entry\/(agree|leave)$/.test(path)) {
        if (which === 'elsewhere' && path.endsWith('leave')) return say({ error: 'Po polsku.', code: 'elsewhere' }, 409);
        entered.mine = path.endsWith('leave') ? [] : entered.mine.map((m) => ({ ...m, agreed: body.agreed, named: false }));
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
    if (view === 'who' && which !== 'plain') entered.mine = [own(which === 'agreed' ? { agreed: true } : which === 'waiting' ? { letIn: false } : {})];
    const { ring } = (window as any).__keys;
    const caller = { kind: 'account', areaId: G, areaName: 'Quiet Meadow', level: 'read', who, me: { ring, names: new Map([[PERSON, 'Ada Meadow']]), roles: [] } } as any;
    root.render(
      <main className="wk-main">
        {view === 'new' ? <NewGroup who={who} parentAreaId={G} onClose={() => undefined} />
          : view === 'who' ? <WhoSeesPage caller={caller} back="#/moje" again={() => undefined} />
          : view === 'enter' ? <div className="gs-page gs-plain"><h1 className="wk-h1">Quiet Meadow</h1><EnterBox areaId={G} who={null} link={null} onIn={() => { (window as any).__in = true; }} none={<p data-none="">none</p>} /></div> : <EditEntry areaId={G} who={who} back="#/moje" />}
      </main>
    );
  }, (e: unknown) => { document.body.textContent = `harness: ${String((e as Error).stack ?? e)}`; });
}
