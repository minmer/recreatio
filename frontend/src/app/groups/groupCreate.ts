/**
 * P5 — EINE GRUPPE AUS EINEM BAUPLAN ANLEGEN: alles, was Rechte trägt, in EINER Anfrage.
 *
 * <b>Dieselben Bausteine wie sonst.</b> Bereich (`createArea`), Rollen (`createRoleWithKeys`), Zuteilungen und
 * Zertifikate (`joinAreaWithKey`), Namen im Bereich (`setMemberName`), Links (`createLink`), Rozmowa und Kanał,
 * Terminarz, die Art und das Dokument der Gruppe: jeder rechnet seine Schlüssel und Unterschriften im Browser wie
 * immer — nur schickt er nicht selbst, sondern legt sein Stück in den Korb (`collect`). Erst wenn alles gerechnet ist,
 * geht der Korb als `POST /workspace/groups` hinaus, und der Dienst schreibt alles in einer Transaktion oder nichts.
 * Bricht etwas vorher ab (eine Schlüsselrechnung, der Browser), ist nichts gesendet; lehnt der Dienst ein Stück ab,
 * bleibt nichts liegen.
 *
 * <b>Was keine Rechte trägt, folgt</b> (`completeGroup`): die Schlüssel, unter denen die alten Werkzeuge der Art ihre
 * Rollen finden, ein Formular (das eine Position gibt), eine Baza wiedzy. Fehlt danach etwas, sagt es die Gruppe, und
 * derselbe Aufruf holt es nach. Ebenso eine Rozmowa, solange niemand für die Daten geradesteht (`mayTalk`, 0129):
 * der Dienst nähme sie nicht an, und die ganze Gruppe scheiterte an ihr.
 */

import { createArea, joinAreaWithKey, type AreaRow } from '../areas/area';
import { saveImportKeys } from '../areas/profile';
import { setMemberName } from '../chat/chat';
import { sealSetupValue } from '../communities/communityRoot';
import { saveSetup } from '../communities/communityStore';
import { thingKey, wordOf, type Thing } from '../communities/community';
import { toBase64Url } from '../core/crypto';
import { t, type Lang } from '../core/i18n';
import { newId } from '../core/ids';
import type { Ring, SealedRole } from '../core/keys';
import { forgetKeys, keysFor } from '../core/ringOf';
import type { Send } from '../core/send';
import { call, WorkspaceError, type Who } from '../core/session';
import { setMemberRoles } from '../roles/memberRole';
import { createRoleWithKeys } from '../roles/roles';
import { createLink } from '../links/linkAccess';
import { createModule } from '../modules/module';
import { invalidate, refreshDesk } from '../workspace/viewData';
import {
  missingThings, planGroup, planProblem, storedBlueprintName, storedFor, withOptional,
  type GroupBlueprint, type GroupPlan, type StoredGroup
} from './groupPlan';
import { loadGroupSetup } from './groupStore';

/* -- Der Korb --------------------------------------------------------------------------------------------------- */

export interface Piece { readonly path: string; readonly body: Readonly<Record<string, unknown>> }

/** Was der Dienst auf das einzelne Stück geantwortet hätte — die Bausteine lesen daraus höchstens eine Kennung. */
function answerOf(path: string, body: Readonly<Record<string, unknown>>): unknown {
  if (path === '/workspace/roles') return { id: body.id };
  if (path === '/workspace/invites') return { invitationId: body.invitationId };
  if (path === '/workspace/chats') return { chatId: body.chatId };
  if (path === '/workspace/calendar') return { calendarId: body.calendarId };
  if (/\/holders$/.test(path)) return { id: (body.edge as { id?: unknown } | undefined)?.id ?? null };
  if (path === '/workspace/area') return { areaId: body.areaId };
  return { ok: true };
}

/** Ein `send`, das nichts schickt, sondern sammelt. */
export function collect(): { readonly send: Send; readonly pieces: Piece[] } {
  const pieces: Piece[] = [];
  const send: Send = async <T,>(path: string, init?: RequestInit): Promise<T> => {
    if (init?.method !== 'POST' || typeof init.body !== 'string') throw new WorkspaceError(t('groups.create.notInOne'));
    const body = JSON.parse(init.body) as Record<string, unknown>;
    pieces.push({ path, body });
    return answerOf(path, body) as T;
  };
  return { send, pieces };
}

/** Die Anfrage an `POST /workspace/groups` — je Stück der Körper, den sein eigener Weg bekäme. */
export interface GroupBatch {
  area: Readonly<Record<string, unknown>> | null;
  /** Die Art des Bereichs (`class`, `course` …) — der Wert, den `POST …/profile` als `kind` bekäme. */
  kind: string | null;
  roles: Readonly<Record<string, unknown>>[];
  holders: Readonly<Record<string, unknown>>[];
  grants: Readonly<Record<string, unknown>>[];
  names: Readonly<Record<string, unknown>>[];
  invites: Readonly<Record<string, unknown>>[];
  calendars: Readonly<Record<string, unknown>>[];
  chats: Readonly<Record<string, unknown>>[];
  setup: Readonly<Record<string, unknown>> | null;
}

const ROUTES: readonly { readonly re: RegExp; readonly put: (b: GroupBatch, m: RegExpMatchArray, body: Readonly<Record<string, unknown>>) => void }[] = [
  { re: /^\/workspace\/area$/, put: (b, _m, body) => { b.area = body; } },
  { re: /^\/workspace\/area\/[^/]+\/profile$/, put: (b, _m, body) => { b.kind = typeof body.kind === 'string' ? body.kind : null; } },
  { re: /^\/workspace\/roles$/, put: (b, _m, body) => { b.roles.push(body); } },
  { re: /^\/workspace\/roles\/([^/]+)\/holders$/, put: (b, m, body) => { b.holders.push({ roleId: decodeURIComponent(m[1]), ...body }); } },
  { re: /^\/workspace\/area\/[^/]+\/grant$/, put: (b, _m, body) => { b.grants.push(body); } },
  { re: /^\/workspace\/area\/[^/]+\/names$/, put: (b, _m, body) => { b.names.push(body); } },
  { re: /^\/workspace\/invites$/, put: (b, _m, body) => { b.invites.push(body); } },
  { re: /^\/workspace\/calendar$/, put: (b, _m, body) => { b.calendars.push(body); } },
  { re: /^\/workspace\/chats$/, put: (b, _m, body) => { b.chats.push(body); } },
  { re: /^\/workspace\/area\/[^/]+\/setup$/, put: (b, _m, body) => { b.setup = body; } }
];

/** Die Stücke in die Gestalt der Anfrage — ein Stück, das keinen Platz hat, ist ein Fehler, kein Schweigen. */
export function batchOf(pieces: readonly Piece[]): GroupBatch {
  const b: GroupBatch = { area: null, kind: null, roles: [], holders: [], grants: [], names: [], invites: [], calendars: [], chats: [], setup: null };
  for (const p of pieces) {
    const route = ROUTES.map((r) => ({ r, m: p.path.match(r.re) })).find((x) => x.m !== null);
    if (route === undefined) throw new WorkspaceError(t('groups.create.notInOne'));
    route.r.put(b, route.m!, p.body);
  }
  return b;
}

/* -- Anlegen ---------------------------------------------------------------------------------------------------- */

export interface CreateInput {
  readonly who: Who;
  readonly blueprint: GroupBlueprint;
  readonly name: string;
  readonly parentAreaId: string | null;
  readonly lang: Lang;
  readonly stage?: (what: string) => void;
  /** Steht über dem Platz jemand für die Daten gerade (`mayTalk`)? Fehlt es, fragt `createGroup` selbst. */
  readonly talk?: boolean;
  /** The optional positions that were ticked, by key. Missing: none. */
  readonly optional?: readonly string[];
}

/** `leads`: whoever has it leads the group. */
export interface CreatedLink { readonly key: string; readonly name: string; readonly url: string; readonly leads: boolean }

const RANK = { read: 0, write: 1, admin: 2 } as const;

export interface Created {
  readonly areaId: string;
  readonly links: readonly CreatedLink[];
  /** Was noch fehlt — die Gruppe sagt es, „Uzupełnij" holt es nach. */
  readonly missing: readonly Thing[];
}

/** Bund und eigene Person — ohne beide entsteht nichts. */
async function mine(who: Who): Promise<{ ring: Ring; person: SealedRole }> {
  const held = await keysFor(who);
  if (held.ring === null) throw new WorkspaceError(t('groups.create.needPassword'));
  const ring = held.ring;
  const person = held.graph.roles.find((r) => r.kind === 'person' && ring.maySign(r.id)) ?? null;
  if (person === null) throw new WorkspaceError(t('groups.create.noPerson'));
  return { ring, person };
}

/**
 * Alles, was Rechte trägt, rechnen und in den Korb legen. Rein bis auf die Schlüsselrechnung: es geht nichts hinaus.
 * `app-groups-check` ruft es mit einem eigenen Bund.
 */
export async function buildGroup(ring: Ring, person: SealedRole, bp: GroupBlueprint, plan: GroupPlan, parentAreaId: string | null,
  stage: (what: string) => void = () => undefined, at: Date = new Date()):
  Promise<{ areaId: string; key: Uint8Array; batch: GroupBatch; links: CreatedLink[]; stored: StoredGroup; pieces: readonly Piece[] }> {
  const { send, pieces } = collect();

  stage(t('groups.create.stageArea'));
  const area = await createArea(ring, person, plan.name, parentAreaId ?? undefined, {}, send);
  const keys = new Map([[area.epoch, area.key]]);
  const areaPath = `/workspace/area/${encodeURIComponent(area.areaId)}`;
  if (plan.kind !== null) await send(`${areaPath}/profile`, { method: 'POST', body: JSON.stringify({ kind: plan.kind }) });

  let here = ring;
  const roles: Record<string, string> = {};
  for (const r of plan.roles) {
    stage(t('groups.create.stageRole', { name: r.name }));
    const made = await createRoleWithKeys(here, person, { kind: 'group', name: r.name }, send);
    here = here.withRole(made.role, made.roleKey, made.signKey);
    await joinAreaWithKey(here, area.areaId, area.epoch, area.key, { id: made.id, kind: 'group', wrapPublicKey: made.wrapPublicKey }, person.id, r.capability, send);
    await setMemberName(area.areaId, keys, made.id, r.name, person.id, send);
    roles[r.key] = made.id;
  }

  const links: Record<string, string> = {};
  const shown: (CreatedLink & { readonly rank: number })[] = [];
  for (const r of plan.roles) {
    if (r.linkDays === null) continue;
    stage(t('groups.create.stageLink', { name: r.name }));
    const made = await createLink(here, person,
      { label: r.name, roles: [{ roleId: roles[r.key], lead: r.linkLeads }], once: false, maxUses: null, expiresDays: r.linkDays, aim: `moje/${area.areaId}` },
      () => undefined, send);
    links[r.key] = made.invitationId;
    shown.push({ key: r.key, name: r.name, url: made.url, leads: r.capability === 'admin', rank: RANK[r.capability] });
  }

  /* 2026-12-29 — the link for most people first, the one that lets somebody lead last: nobody sends that one by mistake. */
  shown.sort((a, b) => a.rank - b.rank);

  const made: Record<string, string> = {};
  for (const x of plan.now) {
    if (x === 'calendar') {
      const calendarId = newId();
      await send('/workspace/calendar', {
        method: 'POST',
        body: JSON.stringify({ calendarId, areaId: area.areaId, title: plan.name, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
      });
      made[thingKey(x)] = calendarId;
    } else {
      const chatId = newId();
      await send('/workspace/chats', {
        method: 'POST',
        body: JSON.stringify({ chatId, areaId: area.areaId, kind: x === 'channel' ? 'channel' : 'area', asRoleId: person.id, postingPolicy: x === 'channel' ? 'writers' : 'members' })
      });
      made[thingKey(x)] = chatId;
    }
  }

  const stored = storedFor(bp, plan, roles, links, made, at);
  const sealed = await sealSetupValue(area.key, area.areaId, stored);
  await send(`${areaPath}/setup`, { method: 'POST', body: JSON.stringify({ epoch: area.epoch, sealed: toBase64Url(sealed), version: 0, roleId: null }) });

  return { areaId: area.areaId, key: area.key, batch: batchOf(pieces), links: shown, stored, pieces };
}

/**
 * 0129 — nimmt eine Rozmowa unter diesem Bereich etwas an? Nur, wenn darüber (oder in ihm) jemand für die Daten
 * geradesteht. Ohne Platz, oder wenn der Dienst es nicht sagt: nein — dann wartet sie, statt alles scheitern zu lassen.
 */
export async function mayTalk(areaId: string | null): Promise<boolean> {
  if (areaId === null) return false;
  const { loadAreaControllerState } = await import('../areas/controllers');
  /* Was gilt, ist immer ein lebender Datensatz (Controllers.OfAreaAsync); ein geschlossener gilt nirgends. */
  return loadAreaControllerState(areaId).then((s) => s.controller !== null, () => false);
}

/** Of the groups a new one may lie under: those where somebody is responsible for the data already, so that a conversation starts at once. */
export async function parentsThatTalk(parents: readonly AreaRow[]): Promise<readonly AreaRow[]> {
  const { listControllers } = await import('../areas/controllers');
  const homes = new Set((await listControllers()).records.map((r) => r.homeAreaId.toLowerCase()));
  const some = parents.filter((a) => homes.has(a.areaId.toLowerCase())).slice(0, 4);
  const yes = await Promise.all(some.map((a) => mayTalk(a.areaId)));
  return some.filter((_, i) => yes[i]);
}

export async function createGroup(input: CreateInput): Promise<Created> {
  const stage = input.stage ?? (() => undefined);
  const talk = input.talk ?? await mayTalk(input.parentAreaId);
  const blueprint = withOptional(input.blueprint, input.optional);
  const plan = planGroup(blueprint, input.name, input.lang, talk);
  const problem = planProblem(plan);
  if (problem !== null) throw new WorkspaceError(problem);

  stage(t('groups.create.stageKeys'));
  const { ring, person } = await mine(input.who);
  const built = await buildGroup(ring, person, blueprint, plan, input.parentAreaId, stage);

  stage(t('groups.create.stageSend'));
  await call('/workspace/groups', { method: 'POST', body: JSON.stringify(built.batch) });
  forgetKeys();
  invalidate();
  refreshDesk();

  const missing = await completeGroup(input.who, built.areaId, input.lang, stage, plan.name).catch(() => missingThings(built.stored));
  return { areaId: built.areaId, links: built.links, missing };
}

/* -- Was folgt ------------------------------------------------------------------------------------------------- */

/**
 * Was folgt: die Schlüssel der Rollen (die Werkzeuge der Art finden sie darunter), dann jedes fehlende Ding — was
 * keine Rechte trägt, und eine Rozmowa, die auf jemanden wartete, der für die Daten geradesteht. Jedes Ding wird
 * gleich gemerkt — bricht ein späteres ab, findet der nächste Aufruf, was schon steht. Zurück: was fehlt.
 * `name` — der Titel eines Terminarz, falls einer fehlt (sonst der Name des Bauplans).
 */
export async function completeGroup(who: Who, areaId: string, lang: Lang, stage: (what: string) => void = () => undefined,
  name?: string): Promise<Thing[]> {
  const { ring, person } = await mine(who);
  const found = await loadGroupSetup(ring, areaId);
  if (found === null) return [];
  let { stored, version } = found;

  await saveImportKeys(areaId, Object.entries(stored.roles).map(([key, refId]) => ({ kind: 'role' as const, key, refId, refText: null }))).catch(() => undefined);

  let talk: boolean | null = null;
  for (const x of missingThings(stored)) {
    const key = thingKey(x);
    try {
      if (x === 'chat' || x === 'channel') {
        talk ??= await mayTalk(areaId);
        if (!talk) continue;
        stage(t('groups.create.stageChat'));
        const chatId = newId();
        await call('/workspace/chats', {
          method: 'POST',
          body: JSON.stringify({ chatId, areaId, kind: x === 'channel' ? 'channel' : 'area', asRoleId: person.id, postingPolicy: x === 'channel' ? 'writers' : 'members' })
        });
        stored = { ...stored, things: { ...stored.things, [key]: chatId } };
      } else if (x === 'calendar') {
        stage(t('groups.create.stageCalendar'));
        const title = (name ?? storedBlueprintName(stored, lang)).slice(0, 120);
        const made = await call<{ calendarId: string }>('/workspace/calendar', {
          method: 'POST',
          body: JSON.stringify({ areaId, title, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone })
        });
        stored = { ...stored, things: { ...stored.things, [key]: made.calendarId } };
      } else if ('form' in x) {
        stage(t('groups.create.stageForm'));
        const formId = newId();
        await createModule(formId, 'form', wordOf(x.words, x.form, lang).slice(0, 120), areaId, 'person');
        if (x.feeds !== undefined && stored.roles[x.feeds] !== undefined) await setMemberRoles(formId, [stored.roles[x.feeds]]);
        await saveImportKeys(areaId, [{ kind: 'form', key: x.form, refId: formId, refText: null }]).catch(() => undefined);
        stored = { ...stored, things: { ...stored.things, [key]: formId } };
      } else {
        stage(t('groups.create.stageBase'));
        const { createLibrary } = await import('../library/library');
        const libraryId = await createLibrary(ring, areaId, wordOf(x.words, x.base, lang).slice(0, 120), 'knowledge');
        await saveImportKeys(areaId, [{ kind: 'library', key: x.base, refId: libraryId, refText: null }]).catch(() => undefined);
        stored = { ...stored, things: { ...stored.things, [key]: libraryId } };
      }
      version = await saveSetup(ring, areaId, stored, version, null);
    } catch {
      /* Bleibt fehlend; die Gruppe sagt es. */
    }
  }
  invalidate();
  return missingThings(stored);
}
