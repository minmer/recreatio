/**
 * What each role may do in a group, with made-up persons (`app-group-rights-check.mjs`): `?view=settings&case=<case>` the settings of the
 * group (the table), `?view=groups` the line on the page of all own groups; each with `&lang=&mode=`. The group, its protected parts and all
 * keys are made on this page by the code of the app itself; the service is a small one in memory. Nothing here is real.
 */
import { createRoot } from 'react-dom/client';
import '../../src/app/styles/base.css';
import '../../src/app/ui/ui.css';
import '../../src/app/app.css';
import { aad, Field, newRolePair, seal, toBase64Url } from '../../src/app/core/crypto';
import { Ring, type SealedRole } from '../../src/app/core/keys';
import { holdRing } from '../../src/app/core/names';
import { knowWho } from '../../src/app/core/session';
import { planGroup, readBlueprint, withEntry } from '../../src/app/groups/groupPlan';
import { buildGroup } from '../../src/app/groups/groupCreate';
import choir from '../../src/app/groups/blueprints/choir.json';
import { openGroupSettings } from '../../src/app/people/personStore';
import { PersonSheet } from '../../src/app/people/PersonSheet';
import { WideGroups } from '../../src/app/people/WideGroups';
import { UiHosts } from '../../src/app/ui/dialogs';

const q = new URLSearchParams(location.search);
const which = q.get('case') ?? 'parts';
const lang = q.get('lang') ?? 'en';
document.documentElement.dataset.mode = q.get('mode') ?? 'light';
document.documentElement.dataset.look = 'trail';
document.documentElement.dataset.scheme = 'sand';
document.documentElement.lang = lang;
(globalThis as any).__recreatioI18n.app = lang;

const id = (n: number) => `0a1b2c3d-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PERSON = id(500), OTHER = id(501), DOOR = id(502);
const NAME = { en: 'Quiet Meadow Choir', de: 'Chor Stille Wiese', pl: 'Chór Cicha Łąka' }[lang as 'en'] ?? 'Quiet Meadow Choir';
const sent: { path: string; body: any }[] = [];
Object.assign(window, { __sent: sent });

async function service() {
  const pair = await newRolePair();
  const key = crypto.getRandomValues(new Uint8Array(32));
  const person = {
    id: PERSON, kind: 'person', isPersonal: true, createdAt: '2026-01-01T00:00:00Z', displayNameSealed: null, keyLayout: 0,
    wrapPublicKey: toBase64Url(pair.wrapPublicKey), signPublicKey: toBase64Url(pair.signPublicKey),
    wrapPrivateSealed: toBase64Url(await seal(key, aad('kernel', 'role', PERSON, Field.RoleWrapPrivate, 1), pair.wrapPrivateKey)),
    signPrivateSealed: toBase64Url(await seal(key, aad('kernel', 'role', PERSON, Field.RoleSignPrivate, 1), pair.signPrivateKey))
  } as SealedRole;
  const ring = Ring.ofRoles([{ role: person, key }]);
  const read = readBlueprint(choir, 'built-in');
  if ('error' in read) throw new Error(read.error);
  /* `parts`: made with a description; `wider`: with one, and somebody got more since; `older`: from before. */
  const described = which === 'parts' || which === 'wider';
  const blueprint = withEntry(read.blueprint, described);
  const built = await buildGroup(ring, person, blueprint, planGroup(blueprint, NAME, lang as 'en'), null, undefined, new Date(), true);
  holdRing(ring);
  (window as any).__keys = { ring, graph: { personRoleId: id(499), roles: [person], edges: [] } };
  knowWho({ accountId: id(1), loginId: 'sample' } as any);

  const G = built.areaId;
  const made = which === 'parts' ? (built.batch.parts ?? []) as readonly any[] : [];
  const areas = [built.batch.area as any, ...made.map((p) => p.area)];
  const roles = built.stored.roles as Record<string, string>;
  /* Per group or part: role -> its capabilities. */
  const state = new Map<string, Map<string, string[]>>();
  const at = (areaId: string) => { if (!state.has(areaId)) state.set(areaId, new Map()); return state.get(areaId)!; };
  at(G).set(PERSON, ['admin']);
  for (const g of built.batch.grants as any[]) at(G).set(g.roleId, [g.certificate.capability]);
  for (const p of made) { at(p.area.areaId).set(PERSON, ['admin']); for (const g of p.grants) at(p.area.areaId).set(g.roleId, [g.certificate.capability]); }
  if (which === 'older' || which === 'wider') {
    at(G).set(roles.singers!, ['write']);
    at(G).set(DOOR, ['read', 'certify']);
    at(G).set(OTHER, ['write']);
  }
  Object.assign(window, { __group: G, __me: PERSON, __roles: roles, __state: () => JSON.stringify([...state].map(([a, m]) => [a, [...m]])) });

  const rights = () => ({
    areaId: G, ...(described ? { described } : {}),
    columns: areas.map((a) => { const part = made.find((p) => p.area.areaId === a.areaId)?.part ?? 'group'; return { areaId: a.areaId, part, mayChange: part !== 'person' }; }),
    rows: [...new Set([...state.values()].flatMap((m) => [...m.keys()]))].map((roleId) => ({
      roleId, kind: roleId === PERSON || roleId === OTHER ? 'person' : 'group',
      persons: roleId === roles.singers ? 14 : roleId === roles.helpers ? 2 : 1, links: roleId === roles.singers ? 1 : 0, places: roleId === roles.singers ? 3 : 0,
      levels: Object.fromEntries([...state].flatMap(([a, m]) => (m.has(roleId) ? [[a, m.get(roleId)]] : [])))
    }))
  });

  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    const post = init?.method === 'POST';
    const body = post && init?.body !== undefined ? JSON.parse(String(init.body)) : null;
    sent.push({ path, body });
    const say = (answer: unknown, status = 200) => new Response(JSON.stringify(answer), { status, headers: { 'Content-Type': 'application/json' } });
    const has = (end: string) => path.endsWith(end);
    if (has('/session')) return say({ accountId: id(1), loginId: 'sample' });
    if (has('/workspace/areas')) {
      return say({ areas: areas.map((a) => ({ areaId: a.areaId, name: a.name, currentEpoch: 1, heldEpochs: 1, publishedEpochs: 0, myLevel: which === 'member' ? 'read' : 'admin', mayCertify: true,
        parentAreaId: a.parentAreaId, publicLevel: 'none', seatLevel: 'own', personal: false, ownChat: null })) });
    }
    if (has('/workspace/areas/wide')) return which === 'before' ? say({ error: 'x' }, 404) : say({ groups: [{ areaId: G, roles: 2 }] });
    const area = /\/workspace\/area\/([^/]+)\/(keys|members|setup|rights|level)$/.exec(path);
    if (area !== null) {
      const [, areaId, what] = area as unknown as [string, string, string];
      const sealed = areas.find((a) => a.areaId === areaId);
      if (what === 'rights') return which === 'before' ? say({ error: 'Nie ma.' }, 404) : say(rights());
      if (what === 'level') {
        if ((window as any).__refuse !== undefined) return say({ error: 'Po polsku.', code: (window as any).__refuse }, 409);
        at(areaId).set(body.roleId, [body.certificate.capability]);
        return say({ areaId, roleId: body.roleId, level: body.certificate.capability, changed: true });
      }
      if (what === 'keys') return say({ keys: [{ roleId: PERSON, epoch: 1, sealedBlob: sealed?.wrappedKey ?? null, sealedHeld: null }] });
      if (what === 'members') return say({ areaId, members: [...at(areaId)].map(([roleId, capabilities]) => ({ roleId, kind: roleId === PERSON ? 'person' : 'group', wrapPublicKey: '', capabilities, expires: {} })) });
      return say({ setup: areaId === G ? { ...(built.batch.setup as any), version: 1 } : null });
    }
    return say({ error: 'nothing here' }, 404);
  }) as typeof fetch;
  return { G, area: areas.map((a) => ({ areaId: a.areaId, name: a.name, myLevel: 'admin', personal: false, ownChat: null })) };
}

void service().then(({ G, area }) => {
  createRoot(document.getElementById('root')!).render(
    <div className="wk-root"><main className="wk-main"><h1 className="wk-h1">{NAME}</h1>{q.get('view') === 'groups' && <WideGroups areas={area as any} />}</main><PersonSheet /><UiHosts /></div>
  );
  if (q.get('view') !== 'groups') openGroupSettings(G, NAME);
}, (e: unknown) => { document.body.textContent = `harness: ${String((e as Error).stack ?? e)}`; });
