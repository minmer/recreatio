/**
 * 0170 — "NO NEW CONVERSATION WITH THIS PERSON": my rules, as the service holds them (`Chat.Rules.cs`). The service alone keeps them;
 * here is only what the dialogs, the window of a person and the list in the account need.
 *
 * WHOM a rule is against, the service tells nobody, not even me: it stands between accounts, and which account a person belongs to is
 * not mine to know. So the browser writes down for itself, sealed under the key of my own person, the name I know and the entries I
 * chose (`RuleLabel`). By them the window of a person knows that a rule stands. A second name of the same account is not recognised
 * here; there the service refuses with a plain sentence.
 *
 * A service from before 0170 does not know the address, or says `ready: false`: then the choice is offered nowhere.
 */

import { useEffect, useSyncExternalStore } from 'react';

import { aad, Field, fromBase64Url, openText, sealText, toBase64Url } from '../core/crypto';
import { forgetOnLeaving } from '../core/leaving';
import { keysFor } from '../core/ringOf';
import { call, whoNow, WorkspaceError } from '../core/session';
import { refKey, type PersonRef } from '../people/refs';
import { personsOf } from '../roles/roles';
import { noteHidden, type RemovalMode } from './chatHidden';

/** What I wrote down for myself: the name as I knew it, and the entries I chose (`person:<id>`, `seat:<id>`, `chat:<id>`). */
export interface RuleLabel { readonly name: string; readonly refs: readonly string[] }

export interface ContactRule { readonly id: string; readonly createdAt: string; readonly label: RuleLabel | null }

export interface ContactRules {
  /** The service has the rules. Until then the choice is offered nowhere. */
  readonly ready: boolean;
  readonly rules: readonly ContactRule[];
  /** I have more than one person in this account: said where a rule is made. */
  readonly several: boolean;
}

export const NO_RULES: ContactRules = { ready: false, rules: [], several: false };

/* -- The sealed label ------------------------------------------------------------------ */

/** The service takes 1024 bytes; a name is cut long before. */
const NAME_MAX = 80;
const REFS_MAX = 8;

const labelAad = (accountId: string) => aad('account', 'contact_rule', accountId, Field.ContactRuleLabel, 1);

export const sealLabel = async (key: Uint8Array, accountId: string, label: RuleLabel): Promise<string> =>
  toBase64Url(await sealText(key, labelAad(accountId), JSON.stringify({ name: [...label.name.trim()].slice(0, NAME_MAX).join(''), refs: label.refs.slice(0, REFS_MAX) })));

/** `null`: it does not open here (another key, another form). The rule stands all the same and can be lifted. */
export async function openLabel(key: Uint8Array, accountId: string, sealed: string | null): Promise<RuleLabel | null> {
  if (sealed === null) return null;
  try {
    const said = JSON.parse(await openText(key, labelAad(accountId), fromBase64Url(sealed))) as { name?: unknown; refs?: unknown };
    return typeof said.name !== 'string' ? null
      : { name: said.name, refs: Array.isArray(said.refs) ? said.refs.filter((r): r is string => typeof r === 'string') : [] };
  } catch {
    return null;
  }
}

/* -- Pure (`app-contact-rules-check`) --------------------------------------------------- */

/** The rules that stand against one of these entries, as I wrote them down. */
export const rulesOn = (rules: readonly ContactRule[], refs: readonly string[]): readonly ContactRule[] =>
  rules.filter((r) => r.label !== null && r.label.refs.some((one) => refs.includes(one)));

/**
 * One line of the list: what I made in one step (a person with an account and a link) stands together and is lifted together. Another entry
 * of mine may mean the same human; the service does not say so, and nor does the list.
 */
export interface RuleLine { readonly ids: readonly string[]; readonly name: string | null; readonly refs: readonly string[]; readonly createdAt: string }

export function linesOf(rules: readonly ContactRule[]): readonly RuleLine[] {
  const out = new Map<string, { ids: string[]; name: string | null; refs: readonly string[]; createdAt: string }>();
  for (const rule of rules) {
    const slot = rule.label === null || rule.label.refs.length === 0 ? rule.id : [...rule.label.refs].sort().join(',');
    const had = out.get(slot);
    if (had === undefined) out.set(slot, { ids: [rule.id], name: rule.label === null || rule.label.name === '' ? null : rule.label.name, refs: rule.label?.refs ?? [], createdAt: rule.createdAt });
    else had.ids.push(rule.id);
  }
  return [...out.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** The service's word that I made the rule myself (then there is a way to the list), whatever language the sentence is in. */
export const isMyRule = (e: unknown): boolean => codeOf(e) === 'contact-rule';
/** Refused because of a rule, mine or not told. */
export const isRefusal = (e: unknown): boolean => ['contact-rule', 'undelivered'].includes(codeOf(e) ?? '');

function codeOf(e: unknown): string | null {
  if (!(e instanceof WorkspaceError) || e.detail === null || typeof e.detail !== 'object') return null;
  const { code } = e.detail as { code?: unknown };
  return typeof code === 'string' ? code : null;
}

/* -- Held in this tab ------------------------------------------------------------------- */

let state: ContactRules | null = null;
let asking: Promise<ContactRules> | null = null;
let era = 0;
const listeners = new Set<() => void>();
const tell = (next: ContactRules | null) => { state = next; for (const one of listeners) one(); };

async function read(): Promise<ContactRules> {
  const who = whoNow();
  if (who === null) return NO_RULES;
  const got = await call<{ ready?: boolean; rules?: readonly { id: string; labelSealed: string | null; createdAt: string }[] }>('/workspace/contact-rules');
  if (got.ready !== true) return NO_RULES;
  const { ring, graph } = await keysFor(who);
  const key = ring === null || graph.personRoleId === null ? null : ring.keyOf(graph.personRoleId);
  const rules = await Promise.all((got.rules ?? []).map(async (r) => ({
    id: r.id, createdAt: r.createdAt, label: key === null ? null : await openLabel(key, who.accountId, r.labelSealed)
  })));
  return { ready: true, rules, several: personsOf(graph).length > 1 };
}

/** Ask the service again. Fails like any question; what was known stays. */
export function loadRules(): Promise<ContactRules> {
  if (asking !== null) return asking;
  const when = era;
  const mine = read().then((found) => { if (when === era) tell(found); return found; }).finally(() => { if (asking === mine) asking = null; });
  asking = mine;
  return mine;
}

/**
 * My rules, asked once in a tab. `null`: not known yet, or the service did not answer. An older service (no such address) is an answer:
 * not ready.
 */
export function useContactRules(): ContactRules | null {
  const now = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state, () => state);
  useEffect(() => {
    if (now !== null) return;
    void loadRules().catch((e: unknown) => { if (state === null && e instanceof WorkspaceError && (e as { status?: number }).status === 404) tell(NO_RULES); });
  }, [now]);
  return now;
}

/* -- Making and lifting ------------------------------------------------------------------ */

export interface RuleTarget {
  readonly name: string;
  /** The entries of this human the service knows (a person, a personal link). */
  readonly refs: readonly PersonRef[];
  /** The conversation with exactly this human, where there is one. */
  readonly chatId?: string | null;
}

/**
 * A personal link can lie in several hands (two parents), and the rule then meets each of them. How many hold it is not mine to know, so
 * this is said for every link.
 */
export const maybeShared = (target: RuleTarget): boolean => target.refs.some((r) => r.kind === 'seat');

/** What the label remembers: every entry, and the conversation. */
export const labelOf = (target: RuleTarget): RuleLabel => ({
  name: target.name,
  refs: [...(target.chatId == null ? [] : [`chat:${target.chatId}`]), ...target.refs.map(refKey)]
});

/**
 * Make the rule. With `chatId` the service finds the other one by the conversation (and, with `remove`, deletes it in the same step: both
 * or neither). Without one, for every entry of this human; an entry nobody stands behind does not stop the others.
 */
export async function makeRule(target: RuleTarget, remove?: RemovalMode): Promise<{ removed: boolean }> {
  const who = whoNow();
  if (who === null) throw new WorkspaceError('');
  const { ring, graph } = await keysFor(who);
  const labelSealed = ring === null || graph.personRoleId === null ? null
    : await sealLabel(ring.keyOf(graph.personRoleId), who.accountId, labelOf(target));
  const send = (body: Record<string, unknown>) => call<{ ruled: boolean; removed: boolean; hiddenAt: string | null }>('/workspace/contact-rules', {
    method: 'POST', body: JSON.stringify({ ...body, labelSealed })
  });

  let removed = false;
  if (target.chatId != null) {
    const done = await send(remove === undefined ? { chatId: target.chatId } : { chatId: target.chatId, remove });
    removed = done.removed;
    if (done.hiddenAt !== null) noteHidden(target.chatId, done.hiddenAt);
  } else {
    let made = 0;
    let why: unknown = null;
    for (const ref of target.refs) {
      if (ref.kind !== 'person' && ref.kind !== 'seat') continue;
      try { await send(ref.kind === 'person' ? { roleId: ref.id } : { seatId: ref.id }); made += 1; } catch (e) { why = e; }
    }
    if (made === 0) throw why ?? new WorkspaceError('');
  }
  await loadRules().catch(() => undefined);
  return { removed };
}

/** Lift: gone, without a history. One that is gone already (another tab) is no failure. */
export async function liftRules(ids: readonly string[]): Promise<void> {
  for (const id of ids) {
    try {
      await call(`/workspace/contact-rules/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (e) {
      if (!(e instanceof WorkspaceError) || (e as { status?: number }).status !== 404) throw e;
    }
  }
  await loadRules().catch(() => undefined);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  era += 1;
  asking = null;
  state = null;
  tell(null);
});
