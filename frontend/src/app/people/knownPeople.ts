/**
 * THE PEOPLE THIS BROWSER KNOWS (package 3, "the man from the text message") — for "the same person?" and for naming
 * someone in an appointment. Three places, each read in the browser, none asked of the service by name or number:
 *
 * <code>
 *   contacts   the own address book (`phone/contactStore.ts`)          contact:<id>          name, numbers
 *   register   the households of a register this account reads        household:<id>#<who>  name, the household's number
 *   forms      the entries of the forms this account reads (offices)  seat:<id>             name, numbers of the answers
 * </code>
 *
 * Each list is kept three minutes in this tab. What could not be looked at is named (`missing`), never hidden.
 */

import { forgetOnLeaving } from '../core/leaving';
import { loadAreas } from '../areas/area';
import { t } from '../core/i18n';
import { whoNow } from '../core/session';
import { loadEntryDesk } from '../forms/entryDesk';
import { loadModules } from '../modules/module';
import { contactsOf } from '../phone/lines';
import { phoneKey } from '../phone/numbers';
import { householdById, loadRegistry, openHouseholds } from '../registry/postal';
import type { Candidate } from './notesDoc';
import { personRef, refKey, type PersonRef } from './refs';
import { ringNow } from './sheetData';

export interface KnownList {
  readonly people: readonly Candidate[];
  /** Names of places this account may read but that were not looked at (too many, or they did not open). */
  readonly missing: readonly string[];
}

const KEEP_MS = 3 * 60_000;
/** So many forms are looked at; the rest is named as missing. */
export const FORMS_AT_MOST = 40;

const keys = (numbers: readonly (string | null | undefined)[]): string[] =>
  [...new Set(numbers.map((n) => phoneKey(n)).filter((n) => n !== ''))];

function kept<T>(store: Map<string, { at: number; value: Promise<T> }>, key: string, make: () => Promise<T>): Promise<T> {
  const was = store.get(key);
  if (was !== undefined && Date.now() - was.at < KEEP_MS) return was.value;
  const value = make();
  store.set(key, { at: Date.now(), value });
  value.catch(() => store.delete(key));
  return value;
}

const contactsKept = new Map<string, { at: number; value: Promise<KnownList> }>();
const registersKept = new Map<string, { at: number; value: Promise<KnownList> }>();
const formsKept = new Map<string, { at: number; value: Promise<{ readonly entries: readonly KnownEntry[]; readonly missing: readonly string[] }> }>();

/** The own address book. */
export function contactPeople(): Promise<KnownList> {
  const who = whoNow();
  if (who === null) return Promise.resolve({ people: [], missing: [] });
  return kept(contactsKept, who.accountId, async () => {
    const list = await contactsOf(who);
    const place = t('people.known.contacts');
    return {
      people: list.flatMap((c) => {
        const ref = personRef('contact', c.id);
        return ref === null || c.name.trim() === '' ? [] : [{ ref, name: c.name.trim(), areaId: null, phones: keys(c.phones.map((p) => p.number)), place }];
      }),
      missing: []
    };
  });
}

/** The people of the register of one area (only people who already have an id in their household). */
export function registerPeople(areaId: string): Promise<KnownList> {
  return kept(registersKept, areaId, async () => {
    const ring = await ringNow();
    if (ring === null) return { people: [], missing: [] };
    const registry = await loadRegistry(areaId);
    if (registry.households.length === 0) return { people: [], missing: [] };
    const households = await openHouseholds(ring, areaId, registry.households);
    const place = t('people.known.register');
    return {
      people: households.flatMap((h) => h.people.flatMap((p) => {
        const ref = p.id === undefined ? null : personRef('household', h.householdId, p.id);
        return ref === null ? [] : [{ ref, name: p.name.trim(), areaId, phones: keys([h.phone]), place }];
      })),
      missing: []
    };
  });
}

/** 2026-12-26 — one form entry with its numbers: who, which form, under which question each number stands. */
export interface KnownEntry {
  readonly ref: PersonRef | null;
  readonly name: string;
  readonly areaId: string | null;
  readonly phones: readonly { readonly key: string; readonly label: string | null }[];
  readonly formId: string;
  readonly form: string;
  readonly registrationId: string;
  readonly at: string;
}

/** The entries of the forms this account reads as an office (their desks, kept by `entryDesk.ts` as well). */
export async function formPeople(): Promise<KnownList> {
  const { entries, missing } = await formEntries();
  return {
    people: entries.flatMap((e) => (e.ref === null ? [] : [{ ref: e.ref, name: e.name, areaId: e.areaId, phones: [...new Set(e.phones.map((p) => p.key))], place: e.form }])),
    missing
  };
}

export function formEntries(): Promise<{ readonly entries: readonly KnownEntry[]; readonly missing: readonly string[] }> {
  const who = whoNow();
  if (who === null) return Promise.resolve({ entries: [], missing: [] });
  return kept(formsKept, who.accountId, async () => {
    const ring = await ringNow();
    if (ring === null) return { entries: [], missing: [] };
    const [{ modules }, { areas }] = await Promise.all([loadModules(), loadAreas()]);
    const office = new Set(areas.filter((a) => a.myLevel === 'write' || a.myLevel === 'admin').map((a) => a.areaId));
    const forms = modules.filter((m) => m.kind === 'form' && m.areaId !== null && office.has(m.areaId));
    const looked = forms.slice(0, FORMS_AT_MOST);
    const missing = forms.slice(FORMS_AT_MOST).map((m) => m.name);
    const entries: KnownEntry[] = [];
    /* Three at a time: each desk opens its answers in this browser. */
    for (let at = 0; at < looked.length; at += 3) {
      await Promise.all(looked.slice(at, at + 3).map(async (form) => {
        try {
          const desk = await loadEntryDesk(form.moduleId, ring);
          for (const row of desk.rows) {
            const ref = personRef('seat', row.s.seatId) ?? personRef('person', row.s.roleId ?? null);
            if (row.values === undefined || row.s.withdrawnAt !== null) continue;
            entries.push({
              ref, name: row.name, areaId: form.areaId, formId: form.moduleId, form: form.name, registrationId: row.s.registrationId, at: row.s.submittedAt,
              phones: row.phones.map((p) => ({ key: phoneKey(p.dial), label: desk.form.fields.find((f) => f.fieldId === p.fieldId)?.label ?? null })).filter((p) => p.key !== '')
            });
          }
        } catch {
          missing.push(form.name);
        }
      }));
    }
    return { entries, missing };
  });
}

/** For the check and after a sign-out: forget every list. */
export function forgetKnownPeople(): void {
  contactsKept.clear();
  registersKept.clear();
  formsKept.clear();
}

/** Resolve within `ms`, or `null` (the work goes on and is kept for the next time). */
export const within = <T,>(promise: Promise<T>, ms: number): Promise<T | null> => new Promise((resolve) => {
  const timer = setTimeout(() => resolve(null), ms);
  promise.then((v) => { clearTimeout(timer); resolve(v); }, () => { clearTimeout(timer); resolve(null); });
});

/**
 * The numbers of the person made of `refs` (as `phoneKey`), from what this browser knows: the contacts, the households,
 * the form entries (only if their list is ready within a few seconds).
 */
export async function phonesOf(refs: readonly PersonRef[]): Promise<string[]> {
  const wanted = new Set(refs.map(refKey));
  const lists = await Promise.all([
    refs.some((r) => r.kind === 'contact') ? contactPeople().catch(() => null) : null,
    refs.some((r) => r.kind === 'seat' || r.kind === 'person') ? within(formPeople(), 8_000) : null
  ]);
  const out = new Set<string>();
  for (const list of lists) for (const c of list?.people ?? []) if (wanted.has(refKey(c.ref))) for (const p of c.phones ?? []) out.add(p);
  const households = refs.filter((r) => r.kind === 'household');
  if (households.length > 0) {
    const ring = await ringNow();
    for (const ref of households) {
      const h = ring === null ? null : await householdById(ring, ref.id).catch(() => null);
      for (const p of keys([h?.phone])) out.add(p);
    }
  }
  return [...out];
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  contactsKept.clear(); registersKept.clear(); formsKept.clear();
});
