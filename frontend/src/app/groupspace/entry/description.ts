/**
 * THE DESCRIPTION OF AN ENTRY, WHILE IT IS BEING WRITTEN (0170): the questions of the form, what each is for, and what the service gets when
 * it is published. Pure; `EditEntry.tsx` draws it, `scripts/app-group-entry-check.mjs` checks it.
 *
 * The description is readable text at the service, so that somebody can read it before belonging to anything. The words of a question are
 * therefore written into it a second time: in the form they are sealed for the administrators.
 */

import type { FieldKind, IdentityRole, OpenField } from '../../forms/form';
import type { Controller } from '../../forms/intake';
import { call } from '../../core/session';
import type { Asked, Description, PartKind, Place, Until } from './model';

/** The same measures as the service (`Entry.Version.cs`). */
export const MOST_LABEL = 200;
export const MOST_PURPOSE = 400;

/* -- What the service knows ---------------------------------------------------------------------------------------- */

export interface SettingsPart {
  readonly part: PartKind;
  readonly key: string;
  /** `null`: this account does not open it. */
  readonly areaId: string | null;
  readonly readers: readonly string[] | null;
}

/** A published version as it is stored. */
export interface StoredDoc {
  readonly who: 'persons' | 'groups' | 'both';
  readonly roles: readonly string[];
  readonly entries: readonly {
    readonly id: string; readonly label: string; readonly purpose: string; readonly shown: boolean; readonly kept: string;
    readonly when?: string; readonly until?: Until; readonly replaces?: string; readonly about?: 'name' | 'lead' | 'group'; readonly help?: string | null;
  }[];
  readonly members?: readonly string[];
}

/**
 * What leads into the group without asking: forms that give a role of it, small groups the form makes, links from before; and forms that open
 * its conversation, or that of a part, to whoever fills them in (`ties`).
 */
export interface Past {
  readonly forms: readonly { readonly formId: string; readonly asks: boolean; readonly mayChange: boolean; readonly keeps: readonly string[] }[];
  readonly small: readonly { readonly areaId: string; readonly used: boolean }[];
  /** `mayAsk` `false`: it leads into several groups with questions, and a link can lead through those of one only. */
  readonly links: readonly { readonly invitationId: string; readonly label: string | null; readonly mayAsk?: boolean }[];
  readonly ties: readonly { readonly chatId: string; readonly formId: string; readonly mayEnd: boolean }[];
}

export interface EntrySettings {
  readonly areaId: string;
  readonly described: boolean;
  readonly isClass: boolean;
  readonly version: number;
  readonly asking: 'no' | 'ask' | 'open';
  readonly formId: string | null;
  readonly controller: Controller | null;
  readonly parts: readonly SettingsPart[];
  readonly fields: readonly { readonly id: string; readonly areaId: string | null; readonly kind: FieldKind; readonly identity: IdentityRole; readonly required: boolean }[] | null;
  readonly doc: StoredDoc | null;
  readonly versions: readonly { readonly version: number; readonly madeAt: string }[];
  readonly places: readonly Place[];
  /** The own person who leads here and has not written down the name the others see. */
  readonly nameFor: string | null;
  readonly past: Past;
}

const path = (areaId: string) => `/workspace/area/${encodeURIComponent(areaId)}/entry`;

export const loadEntrySettings = (areaId: string): Promise<EntrySettings> => call(path(areaId));

/** Which form asks the questions, and may somebody without a link ask to be let in. */
export const setEntry = (areaId: string, what: { readonly formId?: string; readonly asking?: 'no' | 'ask' }): Promise<{ version: number }> =>
  call(path(areaId), { method: 'POST', body: JSON.stringify(what) });

/** `base`: the version this one was made from. Somebody else published meanwhile: code `changed`. `reworded`: only their spelling was corrected. */
export const publishEntry = (areaId: string, base: number, doc: unknown, reworded: readonly string[] = []): Promise<{ version: number; changed: boolean }> =>
  call(`${path(areaId)}/version`, { method: 'POST', body: JSON.stringify({ base, doc, reworded }) });

/* -- The draft ------------------------------------------------------------------------------------------------------- */

/** What the description adds to a question of the form. */
export interface Extra {
  readonly purpose: string;
  readonly shown: boolean;
  readonly when: 'minor' | null;
  readonly until: Until | null;
  readonly replaces: string | null;
  /** Asked about a whole group, not about a person. */
  readonly about?: Asked['about'];
}

export interface Draft {
  readonly roles: readonly string[];
  /** Who enters: single people, whole groups, or both. Absent in what was kept before groups could enter: people. */
  readonly who?: Description['who'];
  /** The questions that each member of a group is asked as well. */
  readonly members?: readonly string[];
  readonly extras: Readonly<Record<string, Extra>>;
}

const NAMES: readonly IdentityRole[] = ['given_name', 'surname'];

/** Asked for a first time: only first name and surname are offered to be shown to the others, and only if they do not lie with the administrators alone. */
export const freshExtra = (f: { readonly identity: IdentityRole }, part: PartKind | null): Extra =>
  ({ purpose: '', shown: NAMES.includes(f.identity) && part === 'leaders', when: null, until: null, replaces: null });

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

export const partOf = (s: Pick<EntrySettings, 'parts'>, areaId: string): SettingsPart | null =>
  s.parts.find((p) => p.areaId !== null && same(p.areaId, areaId)) ?? null;

/** What to go on with: what was kept while writing, else what is published, else the first proposal. */
export function draftOf(s: EntrySettings, kept: Draft | null, roles: readonly string[]): Draft {
  const extras: Record<string, Extra> = {};
  for (const f of s.fields ?? []) {
    const was = s.doc?.entries.find((e) => same(e.id, f.id));
    extras[f.id] = kept?.extras[f.id] ?? (was === undefined
      ? freshExtra(f, (f.areaId === null ? null : partOf(s, f.areaId))?.part ?? null)
      : { purpose: was.purpose, shown: was.shown, when: was.when === 'minor' ? 'minor' : null, until: was.until ?? null, replaces: was.replaces ?? null, about: was.about ?? null });
  }
  return { roles: kept?.roles ?? s.doc?.roles ?? roles, extras, who: kept?.who ?? s.doc?.who ?? 'persons', members: kept?.members ?? s.doc?.members ?? [] };
}

const whoIn = (draft: Draft): Description['who'] => draft.who ?? 'persons';

/** What each member of a group is asked: what was chosen, and where only groups enter everything about a person, for nobody else would be asked it. */
export function membersOf(draft: Draft, lines: readonly Line[]): readonly string[] | null {
  if (whoIn(draft) === 'persons') return null;
  return lines.filter((l) => (l.extra.about ?? null) === null && (whoIn(draft) === 'groups' || draft.members?.some((id) => same(id, l.field.fieldId)) === true)).map((l) => l.field.fieldId);
}

/** A question together with what the description says of it. */
export interface Line {
  readonly field: OpenField;
  readonly extra: Extra;
  readonly part: SettingsPart | null;
  /** It was asked in a published version: then its answers stay where they are. */
  readonly published: boolean;
}

export const linesOf = (s: EntrySettings, fields: readonly OpenField[], draft: Draft): Line[] =>
  fields.map((field) => {
    const part = partOf(s, field.areaId);
    return {
      field, part, extra: draft.extras[field.fieldId] ?? freshExtra({ identity: field.identityRole }, part?.part ?? null),
      published: s.doc?.entries.some((e) => same(e.id, field.fieldId)) === true
    };
  });

/* -- A published question keeps its meaning -------------------------------------------------------------------------- */

/** Words that turn a sentence round or limit it. The same list as the service (`Entry.Turning`): matched against, never shown. */
const TURNING = new Set(( // i18n-ignore
  'nicht nichts nie niemals niemand nirgends nein ohne nur weder noch außer ausser höchstens mindestens allein alleine bloß bloss kaum immer nimmer juni juli ' + // i18n-ignore
  'not no never none nobody nothing neither nor cannot without only except unless alone most least hardly june july ' + // i18n-ignore
  'dont doesnt didnt cant couldnt wont wouldnt isnt arent wasnt werent hasnt havent hadnt mustnt shouldnt neednt ' + // i18n-ignore
  'nigdy nikt nic niczego żaden żadna żadne żadnych żadnego żadnej ani bez brak tylko jedynie wyłącznie oprócz poza chyba sam sama samo sami same samodzielnie najwyżej najmniej' // i18n-ignore
).split(' '));
const turns = (word: string): boolean => TURNING.has(word) || word.startsWith('kein');

/** The words without the marks between and in them, in small letters. */
const wordsOf = (text: string): string[] => text.normalize('NFC').toLowerCase().split(/[\s/\-\u2013\u2014]+/).map((w) => w.replace(/[^\p{L}\p{Nd}]/gu, '')).filter((w) => w !== '');
const letters = (word: string): number => word.replace(/\P{L}/gu, '').length;
const digits = (text: string): string => text.replace(/\P{Nd}/gu, '');

/** One letter was put in, left out or changed, or two neighbours changed places: that is a slip. Two letters make Monday of Sunday. */
function slip(before: string, now: string): boolean {
  const least = Math.min(before.length, now.length);
  let from = 0;
  while (from < least && before[from] === now[from]) from += 1;
  let end = 0;
  while (end < least - from && before[before.length - 1 - end] === now[now.length - 1 - end]) end += 1;
  const [old, other] = [before.slice(from, before.length - end), now.slice(from, now.length - end)];
  return (old.length <= 1 && other.length <= 1) || (old.length === 2 && other.length === 2 && old[0] === other[1] && old[1] === other[0]);
}

/**
 * The same question, only spelled better: as many words, each different one long enough and with one slip in it, no number and no word that
 * turns the sentence round. An answer somebody gave stands under the new words. The same rule as the service (`Entry.Correction`).
 */
export function isCorrection(before: string, now: string): boolean {
  const [old, words] = [wordsOf(before), wordsOf(now)];
  if (old.length !== words.length || digits(before) !== digits(now)) return false;
  return old.every((a, i) => {
    const b = words[i]!;
    return a === b || (letters(a) >= 4 && letters(b) >= 4 && !turns(a) && !turns(b) && a !== `un${b}` && b !== `un${a}` && slip(a, b));
  });
}

/** The published questions whose words are different now; `small`: it can be a correction of the spelling. */
export const rewordedIn = (s: Pick<EntrySettings, 'doc'>, lines: readonly Line[]): readonly { readonly id: string; readonly before: string; readonly now: string; readonly small: boolean }[] =>
  lines.flatMap(({ field }) => {
    const was = s.doc?.entries.find((e) => same(e.id, field.fieldId));
    if (was === undefined || field.label === null) return [];
    const words: [string, string][] = [[was.label, field.label.trim()], ...(field.kind === 'consent' ? [[was.help ?? '', (field.help ?? '').trim()] as [string, string]] : [])];
    const other = words.filter(([before, now]) => before !== now);
    return other.length === 0 ? [] : [{ id: field.fieldId, before: other[0]![0], now: other[0]![1], small: other.every(([before, now]) => isCorrection(before, now)) }];
  });

/** What is still missing before it can be published — keys of `groupEntry.missing.*`, each once, with the question where there is one. */
export function missingIn(s: EntrySettings, lines: readonly Line[], draft: Draft): { readonly key: string; readonly label?: string }[] {
  const { roles } = draft;
  const out: { key: string; label?: string }[] = [];
  if (s.controller === null) out.push({ key: 'controller' });
  if (lines.length === 0) out.push({ key: 'questions' });
  if (roles.length === 0) out.push({ key: 'roles' });
  if (s.parts.some((p) => p.areaId === null)) out.push({ key: 'parts' });
  for (const l of lines) {
    const label = l.field.label ?? '';
    if (label === '') { out.push({ key: 'closed' }); continue; }
    if (label.length > MOST_LABEL) out.push({ key: 'long', label: label.slice(0, 40) });
    if (l.part === null) out.push({ key: 'place', label });
    if (l.extra.purpose.trim() === '') out.push({ key: 'purpose', label });
    if (whoIn(draft) === 'persons' && (l.extra.about ?? null) !== null) out.push({ key: 'aboutPersons', label });
  }
  if (whoIn(draft) !== 'persons') {
    const names = lines.filter((l) => l.extra.about === 'name');
    if (names.length === 0) out.push({ key: 'groupName' });
    if (names.length > 1) out.push({ key: 'groupNameOnce' });
    else if (names.some((l) => l.field.kind !== 'line' || !l.field.isRequired)) out.push({ key: 'groupNameForm', label: names[0]!.field.label ?? '' });
  }
  for (const r of rewordedIn(s, lines)) if (!r.small) out.push({ key: 'meaning', label: r.before });
  return out;
}

/** The questions this new one can take the place of: asked in a published version, and with answers that lie in another part. */
export const replaceable = (s: Pick<EntrySettings, 'doc'>, line: Line): readonly { readonly id: string; readonly label: string }[] =>
  line.published ? [] : (s.doc?.entries ?? []).filter((e) => !same(e.id, line.field.fieldId)).map((e) => ({ id: e.id, label: e.label }));

/** The questions as somebody will read them. A question about a group knows no age; and where only groups enter, no member is shown to the others. */
export const askedOf = (lines: readonly Line[], who: Description['who'] = 'persons'): Asked[] => lines.map(({ field, extra, part }) => ({
  id: field.fieldId, kind: field.kind, identity: field.identityRole, label: field.label ?? '', help: field.help, options: field.options.length === 0 ? null : field.options,
  purpose: extra.purpose.trim(), required: field.isRequired, when: (extra.about ?? null) === null ? extra.when : null, kept: part?.key ?? 'elsewhere',
  shown: extra.shown && (who !== 'groups' || (extra.about ?? null) !== null), about: extra.about ?? null, until: extra.until, replaces: extra.replaces
}));

/** How it would look now, with the people who are in the group now. */
export const previewOf = (s: EntrySettings, name: string, draft: Draft, lines: readonly Line[]): Description => ({
  areaId: s.areaId, name, version: s.version, asking: s.asking, who: whoIn(draft), roles: draft.roles, entries: askedOf(lines, whoIn(draft)), members: membersOf(draft, lines),
  parts: s.parts.map((p) => ({ key: p.key, part: p.part })), places: s.places, controller: s.controller
});

/** The document for the service. Call it only when nothing is missing. */
export const docOf = (s: EntrySettings, draft: Draft, lines: readonly Line[]) => ({
  v: 1,
  who: whoIn(draft),
  roles: draft.roles,
  parts: s.parts.map((p) => ({ areaId: p.areaId, part: p.part, key: p.key, readers: p.readers })),
  entries: askedOf(lines, whoIn(draft)).map((a, i) => ({
    id: a.id, label: a.label.trim(), help: a.help, options: a.options, purpose: a.purpose, required: a.required, when: a.when,
    kept: lines[i]!.field.areaId, shown: a.shown, until: a.until, replaces: a.replaces,
    ...((a.about ?? null) === null ? {} : { about: a.about })
  })),
  ...((membersOf(draft, lines) ?? []).length === 0 ? {} : { members: membersOf(draft, lines) })
});

/* -- Kept while writing ------------------------------------------------------------------------------------------------ */

/** The document of a protected part, sealed under its key: which part it is, and in the person part what the administrators are writing. */
export interface PartDoc {
  readonly kind: 'part';
  readonly part: PartKind;
  readonly of: string;
  readonly draft?: Draft;
}

export const isPartDoc = (value: unknown): value is PartDoc =>
  value !== null && typeof value === 'object' && (value as { kind?: unknown }).kind === 'part' && typeof (value as { of?: unknown }).of === 'string';

/** Refused by the service: a sentence for each reason it names (`groupEntry.refused.*`); others are said in its own words. */
export const REFUSED: readonly string[] = ['changed', 'readers', 'seats', 'wider', 'controller', 'fields', 'parts', 'role', 'form', 'class', 'gives', 'about', 'tied', 'meaning', 'reworded'];
