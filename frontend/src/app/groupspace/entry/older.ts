/**
 * AN OLDER GROUP GETS ITS PROTECTED PARTS (0170): what is made, for whom, and what lies in the group today. Nothing in the group is moved and
 * nobody gets or loses a right in it; the two parts are empty until the group describes how one enters.
 *
 * And what still leads into a group past its questions (`EntrySettings.past`): ended with one press, before or after describing.
 */

import { loadMembers, type Member } from '../../areas/area';
import { readBlueprint } from '../../groups/groupPlan';
import { call, WorkspaceError } from '../../core/session';
import { t } from '../../core/i18n';
import { loadFields } from '../../forms/form';
import { loadRegistrations } from '../../forms/submissions';
import { makeLinkAsk } from '../../links/linkAccess';
import { thingsOf, type ThingKind } from '../../people/things';
import { groupDocOf, type AccountCaller } from '../caller';
import type { Past } from './description';
import { buildParts, type PartRole } from './parts';

const low = (id: string): string => id.toLowerCase();

export interface Reader { readonly id: string; readonly name: string; readonly wrapPublicKey: string; readonly person: boolean }
export interface OlderPlan {
  /** Whoever leads the group: they read both parts. */
  readonly leads: readonly Reader[];
  /** Persons who lead without a role this browser holds: the answers cannot be sealed for them here, so they get no part and are named. */
  readonly without: readonly string[];
  /** The same, whose name this browser does not know. */
  readonly nameless: number;
  /** Roles that may change something in the group. Whether they help to lead, only the group knows. */
  readonly writes: readonly (Reader & { readonly helps: boolean })[];
}

/** The roles of the group, and which of them its own document calls helpers. */
export async function planOlder(caller: AccountCaller): Promise<OlderPlan> {
  const { ring } = caller.me;
  const [{ members }, doc] = await Promise.all([loadMembers(caller.areaId), groupDocOf(caller)]);
  const rights = new Map<string, string>();
  if (doc.group !== null) {
    const read = readBlueprint(doc.group.blueprint, 'device');
    if (!('error' in read)) for (const p of read.blueprint.positions) { const id = doc.group.roles[p.key]; if (id !== undefined) rights.set(low(id), p.rights); }
  }
  const nameOf = async (m: Member): Promise<string | null> => caller.me.names.get(m.roleId) ?? await ring.name(m.roleId);
  const reader = async (m: Member): Promise<Reader> => ({ id: m.roleId, name: await nameOf(m) ?? t('groupEntry.inside.someone'), wrapPublicKey: m.wrapPublicKey, person: m.kind === 'person' });
  const some = members.filter((m) => m.kind === 'group' || m.kind === 'person');
  const leads = await Promise.all(some.filter((m) => m.capabilities.includes('admin')).map(reader));
  const outside = await Promise.all(some.filter((m) => m.capabilities.includes('admin') && !ring.has(m.roleId)).map(nameOf));
  const without = outside.filter((n): n is string => n !== null && n !== '');
  return {
    leads: leads.filter((r) => ring.has(r.id)), without, nameless: outside.length - without.length,
    writes: await Promise.all(some.filter((m) => m.kind === 'group' && m.capabilities.includes('write') && !m.capabilities.includes('admin') && ring.has(m.roleId)).map(async (m) => ({ ...await reader(m), helps: rights.get(low(m.roleId)) === 'cooperate' })))
  };
}

/** Make the two parts, in one step. `helps`: the roles that read the leaders' part besides whoever leads. */
export async function giveParts(caller: AccountCaller, plan: OlderPlan, helps: ReadonlySet<string>, groupName: string): Promise<void> {
  const { ring, roles } = caller.me;
  /* In the name of a role that leads the group itself: the service takes nothing from anybody else. */
  const by = roles.find((r) => r.kind === 'person' && ring.maySign(r.id));
  if (by === undefined) throw new WorkspaceError(t('groupHome.lead.cannot'));
  /* A role that several hold comes first: under its key the office of a form seals again what it has read. */
  const rolesOf: PartRole[] = [
    ...[...plan.leads].sort((a, b) => Number(a.person) - Number(b.person)).filter((r) => low(r.id) !== low(by.id)).map((r): PartRole => ({ id: r.id, wrapPublicKey: r.wrapPublicKey, rights: 'lead' })),
    ...plan.writes.filter((r) => helps.has(r.id)).map((r): PartRole => ({ id: r.id, wrapPublicKey: r.wrapPublicKey, rights: 'cooperate' }))
  ];
  const parts = await buildParts(ring, by, caller.areaId, groupName, rolesOf, undefined, true);
  await call(`/workspace/area/${encodeURIComponent(caller.areaId)}/entry/parts`, { method: 'POST', body: JSON.stringify({ parts }) });
}

/* -- What lies in the group today ---------------------------------------------------------------------------------------------- */

export interface LyingForm { readonly id: string; readonly name: string; readonly href: string | null; readonly answers: number; readonly to: 'person' | 'leaders' }
export interface Lying { readonly forms: readonly LyingForm[]; readonly others: readonly { readonly kind: ThingKind; readonly count: number }[]; readonly failed: boolean }

/** Pure: answers about how to reach somebody, their birthday or a signed permission go to the personal data, everything else to the leaders. */
export const goesTo = (fields: readonly { readonly identityRole: string; readonly kind: string }[]): 'person' | 'leaders' =>
  fields.some((f) => ['born', 'phone', 'email', 'address'].includes(f.identityRole) || f.kind === 'consent') ? 'person' : 'leaders';

export async function lyingIn(caller: AccountCaller): Promise<Lying> {
  const { lines, failed } = await thingsOf(caller.areaId, { signal: new AbortController().signal, caller, whole: true });
  const forms = await Promise.all(lines.filter((l) => l.kind === 'form' && l.key.startsWith('form:')).map(async (l): Promise<LyingForm> => {
    const id = l.key.slice(5);
    const [{ registrations }, { fields }] = await Promise.all([loadRegistrations(id, true), loadFields(id)]);
    return { id, name: l.label, href: l.href, answers: registrations.length, to: goesTo(fields) };
  }));
  const counts = new Map<ThingKind, number>();
  for (const l of lines) if (l.kind !== 'form') counts.set(l.kind, (counts.get(l.kind) ?? 0) + 1);
  return { forms: forms.filter((f) => f.answers > 0), others: [...counts].map(([kind, count]) => ({ kind, count })), failed };
}

/* -- What leads in past the questions --------------------------------------------------------------------------------------------- */

/** The forms that give something, and the small groups of the form that asks: what one press can end. */
export const givesStill = (past: Past): boolean => past.forms.length + past.small.length > 0;

export async function endGiving(past: Past): Promise<void> {
  for (const f of past.forms) if (f.mayChange) await call(`/workspace/part/${encodeURIComponent(f.formId)}/members/role`, { method: 'POST', body: JSON.stringify({ roleIds: f.keeps }) });
  for (const s of past.small) if (!s.used) await call(`/workspace/virtual/${encodeURIComponent(s.areaId)}/release`, { method: 'POST', body: '{}' });
}

/** Forms that open a conversation of the group to whoever fills them in: untied, they go on asking what they ask. */
export async function endTies(past: Past): Promise<void> {
  for (const one of past.ties) if (one.mayEnd) await call(`/workspace/audience/chat/${encodeURIComponent(one.chatId)}/forms`, { method: 'POST', body: JSON.stringify({ moduleId: one.formId, linked: false }) });
}

/** What stays after that press, because somebody else has to do it. */
export const cannotEnd = (past: Past): boolean => past.forms.some((f) => !f.mayChange) || past.small.some((s) => s.used);

export async function letLinksAsk(ids: readonly string[]): Promise<void> {
  for (const id of ids) await makeLinkAsk(id);
}

/* The reminder is put aside per browser: it is about links, not about people, and the page of the description always shows it. */
const ASIDE = 'rc:entry-links-aside:';
export const linksAside = (areaId: string): boolean => { try { return window.localStorage.getItem(ASIDE + low(areaId)) !== null; } catch { return false; } };
export const putLinksAside = (areaId: string): void => { try { window.localStorage.setItem(ASIDE + low(areaId), new Date().toISOString()); } catch { /* asked again the next time */ } };

