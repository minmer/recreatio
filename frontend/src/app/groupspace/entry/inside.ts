/**
 * THE PROTECTED PARTS OF A GROUP, for whoever reads one of them (0170): who is in, what they answered, what is still missing, what is not
 * needed any more, and the notes of whoever leads. The service says which parts this account reads (`Entry.Inside.cs`); the answers are read
 * where they lie and open with the keys of those parts.
 */

import { myEpochKeys, type AreaRow } from '../../areas/area';
import { newId } from '../../core/ids';
import { t } from '../../core/i18n';
import { fromBase64Url } from '../../core/crypto';
import { call, WorkspaceError } from '../../core/session';
import { addField, loadFields } from '../../forms/form';
import { loadPublicIntake } from '../../forms/intake';
import { addOfficeEntry, reviseAcrossAsOffice } from '../../forms/revisions';
import { loadRegistrations, readAcross, type Submission } from '../../forms/submissions';
import { createModule } from '../../modules/module';
import { isNo } from '../../orbis/store/faults';
import type { AccountCaller } from '../caller';
import type { HeldPosition } from '../people';
import { isMinor } from './enter';
import { loadDescription, type Asked, type PartKind, type Until } from './model';
import { partKeys, wordsOf } from './requests';

export interface InsidePerson {
  readonly registrationId: string; readonly seatId: string; readonly roleId: string | null; readonly letIn: boolean;
  readonly at: string; readonly byOffice: boolean; readonly askedVersion: number; readonly agreed: boolean;
  /** A whole group: whoever leads it came in with this entry. */
  readonly group?: boolean;
  /** The roles of the description this person has. Empty: they belong to the group without a position. */
  readonly positions: readonly string[];
  /** Needed from everybody and not answered. */
  readonly missing: readonly string[];
  /** Not answered, and needed only from some: whether from this person, only whoever opens the birthday can tell. */
  readonly maybe: readonly string[];
  readonly cleared: readonly string[];
}

export interface Overdue { readonly fieldId: string; readonly label: string; readonly count: number; readonly until: Until }

export interface InsidePart { readonly areaId: string; readonly part: PartKind; readonly key: string; readonly leads: boolean }

export interface Inside {
  readonly areaId: string;
  /** 0: nothing is described yet, so nobody has answered anything. */
  readonly version: number;
  readonly formId: string | null;
  readonly notesId: string | null;
  readonly parts: readonly InsidePart[];
  readonly people: readonly InsidePerson[];
  /** Whoever was in before there were questions: they stay, and there are no answers from them. */
  readonly before: { readonly persons: readonly string[]; readonly places: number } | null;
  readonly overdue: readonly Overdue[];
}

/** `null`: this account reads no part of this group, or the group has none. */
export const loadInside = (areaId: string): Promise<Inside | null> =>
  call<Inside>(`/workspace/area/${encodeURIComponent(areaId)}/entry/inside`).catch((e: unknown) => { if (isNo(e)) return null; throw e; });

export const partPath = (areaId: string, key: string): string => `#/moje/${encodeURIComponent(areaId)}/czesc/${encodeURIComponent(key)}`;

/** "For the leaders", "Personal data", or the name the group gave a part of its own. */
export const partTitle = (part: Pick<InsidePart, 'part' | 'areaId'>, areas: readonly AreaRow[]): string =>
  part.part === 'extra' ? areas.find((a) => a.areaId.toLowerCase() === part.areaId.toLowerCase())?.name ?? t('groupEntry.inside.extra') : t(`groupEntry.inside.${part.part}`);

export const beforeCount = (i: Pick<Inside, 'before'>): number => (i.before === null ? 0 : i.before.persons.length + i.before.places);

const low = (id: string): string => id.toLowerCase();

export interface PartPerson {
  readonly row: InsidePerson;
  /** `null`: this account does not read the answer with the name. */
  readonly name: string | null;
  readonly answers: readonly { readonly id: string; readonly label: string; readonly value: string }[];
  readonly missing: readonly string[];
  readonly words: readonly string[];
  readonly note: Note | null;
}
export interface Note { readonly registrationId: string; readonly text: string }

export interface PartView {
  readonly people: readonly PartPerson[];
  readonly asked: readonly Asked[];
  /** The one question of the notes. `null`: there are no notes yet, or this is not the part of the leaders. */
  readonly noteField: string | null;
}

/** Pure: the questions somebody still owes. What only a minor has to say counts only if the birthday says so. */
export function owed(entries: readonly Asked[], row: Pick<InsidePerson, 'missing' | 'maybe'>, values: ReadonlyMap<string, string>, today = new Date()): readonly string[] {
  const minor = row.maybe.length > 0 && isMinor(entries, Object.fromEntries(values), today) === true;
  const ids = new Set([...row.missing, ...(minor ? row.maybe : [])].map(low));
  return entries.filter((e) => ids.has(low(e.id))).map((e) => e.label);
}

/** What somebody is here, in the words of the group: who leads need not hold the roles of the others, and cannot read their names then. */
export const positionWords = (ids: readonly string[], held: readonly Pick<HeldPosition, 'roleId' | 'word'>[], names: ReadonlyMap<string, string>): string[] =>
  ids.map((id) => held.find((p) => p.roleId !== null && low(p.roleId) === low(id))?.word ?? names.get(id) ?? '').filter((w) => w !== '');

/** Everybody who is in, with what this account may read of them. `key`: whose answers are listed; the name comes from wherever it lies. */
export async function readPart(caller: AccountCaller, inside: Inside, key: string, held: readonly HeldPosition[]): Promise<PartView> {
  const here = inside.parts.find((p) => p.key === key);
  if (here === undefined || inside.formId === null || inside.version === 0) return { people: [], asked: [], noteField: null };
  const { ring } = caller.me;
  const notes = here.part === 'leaders' && inside.notesId !== null;
  const [{ registrations }, { fields }, { entries }, noteRows, noteFields] = await Promise.all([
    loadRegistrations(inside.formId), loadFields(inside.formId), loadDescription(inside.areaId),
    notes ? loadRegistrations(inside.notesId!) : null, notes ? loadFields(inside.notesId!) : null
  ]);
  const areaOf = new Map(fields.map((f) => [f.fieldId, f.areaId]));
  const keys = await partKeys(ring, inside.parts.map((p) => p.areaId));

  const noteField = noteFields?.fields.find((f) => f.kind === 'text')?.fieldId ?? null;
  const noteOf = new Map<string, Submission>();
  for (const r of noteRows?.registrations ?? []) if (r.baseId !== null && r.withdrawnAt === null) noteOf.set(low(r.baseId), r);

  const asked = entries.filter((e) => e.kept === key);
  const names = new Map<string, string>();
  for (const id of new Set(inside.people.flatMap((p) => p.positions))) names.set(id, caller.me.names.get(id) ?? await ring.name(id) ?? '');

  const people = await Promise.all(inside.people.filter((row) => row.letIn).map(async (row): Promise<PartPerson> => {
    const sent = registrations.find((r) => low(r.registrationId) === low(row.registrationId));
    const values = sent === undefined ? new Map<string, string>() : (await readAcross(sent, keys, areaOf, keys)).values;
    const mine = new Map([...values].map(([id, v]) => [low(id), v]));
    const noted = noteOf.get(low(row.registrationId));
    const text = noted === undefined || noteField === null ? undefined : (await readAcross(noted, keys, new Map([[noteField, here.areaId]]), keys)).values.get(noteField);
    return {
      row, name: wordsOf(entries, values).name, missing: owed(entries, row, values), words: positionWords(row.positions, held, names),
      answers: asked.flatMap((e) => { const value = wordsOf([{ ...e, identity: 'none' }], new Map([[e.id, mine.get(low(e.id)) ?? '']])).answers[0]?.value; return value === undefined ? [] : [{ id: e.id, label: e.label, value }]; }),
      note: noted === undefined || text === undefined ? null : { registrationId: noted.registrationId, text }
    };
  }));
  people.sort((a, b) => Number(a.name === null) - Number(b.name === null) || (a.name ?? '').localeCompare(b.name ?? '', undefined, { sensitivity: 'base' }));
  return { people, asked, noteField };
}

/* -- Notes ------------------------------------------------------------------------------------------------------------------ */

/**
 * The first note of a group makes the place for all of them: an addition to the form of the entry, filled in only by whoever leads and kept
 * in their part. Adding to that form takes an administrator; afterwards everybody who reads the part writes.
 */
export async function beginNotes(caller: AccountCaller, inside: Inside): Promise<void> {
  const leaders = inside.parts.find((p) => p.part === 'leaders');
  const row = leaders === undefined ? undefined : caller.areas.find((a) => low(a.areaId) === low(leaders.areaId));
  const key = row === undefined ? undefined : (await myEpochKeys(caller.me.ring, row.areaId)).get(row.currentEpoch);
  if (row === undefined || key === undefined || inside.formId === null) throw new WorkspaceError(t('groupEntry.failed'));
  const formId = newId();
  await createModule(formId, 'form', t('groupEntry.notes.title'), row.areaId, 'person', undefined, { extendsId: inside.formId, audience: 'office' });
  await addField(formId, {
    labelArea: { areaId: row.areaId, key, epoch: row.currentEpoch }, areaId: row.areaId, areaKey: key, epoch: row.currentEpoch, kind: 'text', position: 0,
    label: t('groupEntry.notes.title'), isRequired: false, identityRole: 'none', selfEdit: false
  });
}

export async function writeNote(inside: Inside, view: PartView, person: PartPerson, text: string): Promise<void> {
  const leaders = inside.parts.find((p) => p.part === 'leaders');
  if (leaders === undefined || inside.notesId === null || view.noteField === null) throw new WorkspaceError(t('groupEntry.failed'));
  const intake = fromBase64Url((await loadPublicIntake(leaders.areaId)).publicKey);
  const keys = { intakes: new Map([[leaders.areaId, intake]]), areaOf: new Map([[view.noteField, leaders.areaId]]), seatKey: null };
  const answers = [{ fieldId: view.noteField, value: text }];
  if (person.note === null) await addOfficeEntry(inside.notesId, person.row.registrationId, answers, keys);
  else await reviseAcrossAsOffice(person.note.registrationId, answers, keys);
}

/* -- Not needed any more ------------------------------------------------------------------------------------------------------ */

/** Delete every answer to one question whose day is over. There is no way back. */
export const clearAnswers = (areaId: string, fieldId: string): Promise<{ deleted: number }> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/entry/clear`, { method: 'POST', body: JSON.stringify({ fieldId }) });
