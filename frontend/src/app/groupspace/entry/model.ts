/**
 * HOW ONE ENTERS A GROUP (0170, documentation/recreatio/GROUP-RULES.md): what the service says about it, and the sentences made of that.
 *
 * Nothing here claims anything of its own. Who sees an answer is counted by the service at this moment (`Entry.Overview.cs`); this file only
 * chooses the sentence. `scripts/app-group-entry-check.mjs` checks each of them.
 */

import type { FieldKind, IdentityRole } from '../../forms/form';
import type { Controller } from '../../forms/intake';
import { call, LINKS_HEADER } from '../../core/session';
import { heldProofs } from '../../links/linkAccess';

/* -- What this service can do ------------------------------------------------------------------------------------ */

export interface EntryFeatures { readonly describe: boolean; readonly enter: boolean }

const NONE: EntryFeatures = { describe: false, enter: false };
let asked: Promise<EntryFeatures> | null = null;

/** Asked once. A service that does not know the question can do nothing of it; without the network it is asked again the next time. */
export function entryFeatures(): Promise<EntryFeatures> {
  asked ??= call<Partial<EntryFeatures>>('/workspace/entry/features')
    .then((f) => ({ describe: f.describe === true, enter: f.enter === true }))
    .catch(() => { asked = null; return NONE; });
  return asked;
}

/** Describing a group is offered only where people can also enter through the description. */
export const offersEntry = (f: EntryFeatures): boolean => f.describe && f.enter;

/** Whether a new group of this kind gets protected parts and a description. A class asks what it asks today. */
export const mayDescribe = (kind: string | null | undefined): boolean => kind !== 'class';

/* -- The description ---------------------------------------------------------------------------------------------- */

export type PartKind = 'person' | 'leaders' | 'extra';

export type Until = string | { readonly after: string };

export interface Asked {
  readonly id: string;
  readonly kind: FieldKind;
  readonly identity: IdentityRole;
  readonly label: string;
  readonly help: string | null;
  readonly options: readonly string[] | null;
  readonly purpose: string;
  readonly required: boolean;
  readonly when: 'minor' | null;
  /** Where the answer lies: the key of a part, `group`, or `elsewhere`. */
  readonly kept: string;
  /** May the others in the group see it too, if the person agrees? */
  readonly shown: boolean;
  readonly until: Until | null;
  readonly replaces: string | null;
  /** About a whole group that enters: its name, who leads it, something else about it. Absent: about one person. */
  readonly about?: 'name' | 'lead' | 'group' | null;
}

/** Who can open the group (`group`) or one part. Somebody who has no way in yet is only told `key` and `more`. */
export interface Place {
  readonly key: string;
  /** Somebody more can read it than the sentence says: people, a link, everybody or an assistant. */
  readonly more: boolean;
  readonly administrators?: number;
  readonly leaders?: number;
  readonly members?: number;
  readonly others?: number;
  readonly links?: number;
  /** Somebody who does not belong to the group can read it. */
  readonly outside?: boolean;
  /** People of the group read it for whom the part is not meant. */
  readonly wide?: boolean;
  readonly everybody?: boolean;
  readonly ai?: boolean;
  /** People of a class that learns with a world of this group: they see that world and nothing else. `null`: there is no such class. */
  readonly classes?: number | null;
  /** A live lesson is open, and whoever has its code or link joins it without being asked. They see that lesson only. */
  readonly live?: boolean;
}

export interface Description {
  readonly areaId: string;
  readonly name: string | null;
  readonly version: number;
  readonly asking: 'no' | 'ask' | 'open';
  readonly who: 'persons' | 'groups' | 'both';
  readonly roles: readonly string[] | null;
  readonly entries: readonly Asked[];
  readonly members: readonly string[] | null;
  readonly parts: readonly { readonly key: string; readonly part: PartKind }[];
  readonly places: readonly Place[];
  readonly controller: Controller | null;
}

/** A question somebody allowed the others to see, under the words it had then. */
export interface Allowed { readonly id: string; readonly label: string }

/** One's own entry, as the overview gives it back to the person themselves. */
export interface OwnEntry {
  readonly registrationId: string;
  readonly seatId: string;
  /** The person of the account; `null`: a personal link. */
  readonly roleId: string | null;
  /** `false`: still waiting to be let in. */
  readonly letIn: boolean;
  readonly version: number;
  /** For which version this person was asked whether the others may see them; 0: never, somebody else filled it in. */
  readonly askedVersion: number;
  readonly agreed: boolean;
  /** What this person lets the others see, in the words they said yes to. */
  readonly allowed: readonly Allowed[];
  /** The name is written down for the others. */
  readonly named: boolean;
  /** A whole group entered with it (`GroupEnters.tsx`). */
  readonly group?: boolean;
}

/** The description with what entering takes (`Entry.Enter.cs`). */
export interface Entrance extends Description {
  /** Is anybody taken right now? */
  readonly open: boolean;
  /** What this overview promised. Sent back when entering: if anything of it is not true any more, nobody enters. */
  readonly stamp: string;
  /** Under the key of each part: the public key its answers are sealed for. */
  readonly keys: Readonly<Record<string, string>> | null;
  readonly mine: readonly OwnEntry[];
}

/** The description of a group, for whoever may read it: a member, somebody with a link of this browser, or anybody if the group takes requests. */
export async function loadDescription(areaId: string): Promise<Entrance> {
  const links = await heldProofs();
  return call(`/area/${encodeURIComponent(areaId)}/entry`, {}, links.length === 0 ? {} : { [LINKS_HEADER]: links.join(',') });
}

/** Who comes: one person, a whole group, or a member of a group that is in already. Each is asked something else. */
export type Comes = 'person' | 'group' | 'member';

/** The description as one of them reads it. What members of a group send is shown to nobody but those it is kept for. */
export function sideOf<D extends Pick<Description, 'entries' | 'members'>>(d: D, comes: Comes): D {
  const members = new Set((d.members ?? []).map((id) => id.toLowerCase()));
  const about = (e: Asked) => (e.about ?? null) !== null;
  const entries = comes === 'member' ? d.entries.filter((e) => members.has(e.id.toLowerCase())).map((e) => ({ ...e, shown: false })) : d.entries.filter((e) => about(e) === (comes === 'group'));
  return entries.length === d.entries.length && comes !== 'member' ? d : { ...d, entries };
}

/** The same with a personal link. */
export const loadSeatDescription = (token: string, areaId: string): Promise<Entrance> =>
  call(`/seat/${encodeURIComponent(token)}/entry/${encodeURIComponent(areaId)}`);

/* -- The sentences ------------------------------------------------------------------------------------------------- */

/** One sentence: a text of `groupEntry.sees.*` with the questions it speaks of, and what has to be said under it. */
export interface Sentence {
  readonly key: string;
  readonly text: string;
  readonly entries: readonly Asked[];
  /** Everybody who can read this now; `null`: not told. */
  readonly count: number | null;
  readonly notes: readonly { readonly text: string; readonly count?: number }[];
}

const total = (p: Place): number | null => (p.administrators === undefined ? null : p.administrators + (p.leaders ?? 0) + (p.members ?? 0) + (p.others ?? 0));

/** What is true of a place besides the sentence itself: the ones nobody would expect there. `named`: the sentence says "others" already. */
function notesOf(p: Place | undefined, meant: PartKind | 'group', named: boolean): Sentence['notes'] {
  if (p === undefined) return [];
  if (p.administrators === undefined) return p.more && !named ? [{ text: 'sees.more' }] : [];
  const out: { text: string; count?: number }[] = [];
  if (p.everybody) out.push({ text: 'sees.everybody' });
  if (p.wide && meant !== 'group' && meant !== 'extra') {
    out.push({ text: 'sees.moreInside', count: meant === 'person' ? (p.leaders ?? 0) + (p.members ?? 0) : p.members ?? 0 });
  }
  if (p.outside) out.push({ text: 'sees.moreOutside', count: p.others ?? 0 });
  if ((p.links ?? 0) > 0) out.push({ text: 'sees.links', count: p.links! });
  if (p.ai) out.push({ text: 'sees.ai' });
  if (p.classes != null) out.push({ text: 'sees.classes', count: p.classes });
  return out;
}

/**
 * WHO SEES WHAT, in order: first what the others in the group see, then what only the administrators see, then what the leaders see. "Only"
 * is said only where it is true: somebody more, inside or outside, makes another sentence and is named under it.
 */
export function sentencesOf(d: Pick<Description, 'entries' | 'parts' | 'places'>): Sentence[] {
  const place = (key: string) => d.places.find((p) => p.key === key);
  const out: Sentence[] = [];
  const add = (key: string, text: string, entries: readonly Asked[], meant: PartKind | 'group', extra: Sentence['notes'] = []) => {
    if (entries.length === 0) return;
    const at = place(key);
    out.push({ key: `${key}:${text}`, text, entries, count: at === undefined ? null : total(at), notes: [...extra, ...notesOf(at, meant, text === 'sees.personMore')] });
  };

  const shown = d.entries.filter((e) => e.shown && e.kept !== 'group');
  add('group', 'sees.group', shown, 'group', [{ text: 'sees.ifYouAgree' }]);
  /* Not possible to publish; if the question was moved all the same, that is what is true. */
  add('group', 'sees.group', d.entries.filter((e) => e.kept === 'group'), 'group');

  for (const { key, part } of [...d.parts].sort((a, b) => ORDER[a.part] - ORDER[b.part])) {
    const here = d.entries.filter((e) => e.kept === key);
    if (part === 'person') {
      add(key, place(key)?.more === true ? 'sees.personMore' : 'sees.person', here.filter((e) => !e.shown), part);
      add(key, 'sees.personAnyway', here.filter((e) => e.shown), part);
    } else if (part === 'leaders' && shown.length > 0 && shown.every((e) => e.kept === key)) {
      /* The same names stood in the first sentence: here only what comes on top of them. */
      const more = here.filter((e) => !e.shown);
      add(key, more.length === 0 ? 'sees.leadersAnyway' : 'sees.leaders', more.length === 0 ? shown : more, part, more.length === 0 ? [] : [{ text: 'sees.leadersToo' }]);
    } else {
      add(key, part === 'leaders' ? 'sees.leaders' : 'sees.extra', here, part);
    }
  }
  const elsewhere = d.entries.filter((e) => e.kept === 'elsewhere');
  if (elsewhere.length > 0) out.push({ key: 'elsewhere', text: 'sees.elsewhere', entries: elsewhere, count: null, notes: [] });
  return out;
}

const ORDER: Readonly<Record<PartKind, number>> = { person: 0, leaders: 1, extra: 2 };

/** An answer that is a day, as one says it. Any other answer stays as it was written. */
export function saidDay(value: string, locale: string): string {
  const day = /^\d{4}-\d\d-\d\d$/.test(value) ? new Date(`${value}T12:00:00`) : null;
  return day === null || Number.isNaN(day.getTime()) ? value : day.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
}

/** "First name, Surname and Birthday" in the language of the reader. A question that is asked as one stands in a sentence without its mark. */
export const listed = (words: readonly string[], locale: string): string =>
  new (Intl as unknown as { ListFormat: new (l: string, o: { type: string }) => { format(x: readonly string[]): string } }).ListFormat(locale, { type: 'conjunction' }).format(words.map((w) => w.replace(/\s*[?:]+$/, '')));
