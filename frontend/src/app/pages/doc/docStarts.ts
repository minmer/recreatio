/**
 * 2026-12-29 — STARTING POINTS THAT BUILD THEMSELVES: what a page for a parish, an event, a group begins with, made of what already exists.
 * Nothing is copied that lives elsewhere: date and place stay in the calendar entry, the card in the group; the page only points at them.
 */

import type { ControllerInfo } from '../../areas/controllers';
import type { ProfileKind } from '../../areas/profile';
import { contactOf } from './docMake';
import { newPart, stack } from './docModel';
import type { DraftPart } from '../page';

export const STARTS = ['parish', 'event', 'group', 'announcement', 'empty'] as const;
export type Start = (typeof STARTS)[number];

/** Which groups a start is about; the others are offered behind "another group". */
export const KINDS_OF: Readonly<Record<Start, readonly ProfileKind[]>> = {
  parish: ['organisation', 'school'], event: ['event'], group: ['group', 'course', 'class'], announcement: [], empty: []
};

/** What exists round the chosen group. */
export interface Around {
  readonly areaId: string;
  readonly title: string;
  readonly lead: string;
  readonly controller: ControllerInfo | null;
  /** Calendars of the group and the groups in it. */
  readonly massCalendars: readonly string[];
  readonly calendars: readonly string[];
  /** Groups in it that are events or groups with a profile. */
  readonly events: number;
  readonly groups: number;
  readonly forms: readonly string[];
  /** The main date of an event, with its calendar, when it has a program. */
  readonly program: { readonly calendar: string; readonly item: string } | null;
}

export interface Words { readonly news: string; readonly dates: string; readonly about: string; readonly newsBody: string }

/** The groups a page is about, nearest first: whose card stands on it, then those of its first list. */
export function aboutGroups(parts: readonly DraftPart[]): readonly string[] {
  const said = (kind: string, key: string) => parts.filter((p) => p.kind === kind).map((p) => (p.config[key] ?? '').trim()).filter((id) => id !== '' && !id.includes(','));
  return [...new Set([...said('event', 'area'), ...said('events', 'areas').slice(0, 1)])];
}
export const bearsName = (title: string, names: readonly (string | null | undefined)[]): boolean =>
  title.trim() !== '' && names.some((n) => n?.trim().toLowerCase() === title.trim().toLowerCase());

/** Pure: the parts of the page, in reading order. An empty text is a place to write, said to the author and hidden from visitors. */
export function partsOf(start: Start, around: Around | null, words: Words, id: () => string): DraftPart[] {
  const text = (title: string, body: string) => newPart(id(), 'text', { title, body });
  if (start === 'announcement' || start === 'empty' || around === null) return stack([text('', words.newsBody)]);

  const a = around;
  const contact = [a.controller?.address, a.controller?.phone, a.controller?.email].some((s) => s != null && s !== '') ? [newPart(id(), 'contact', contactOf(a.controller))] : [];
  const list = (type: string, limit: string) => newPart(id(), 'events', { title: '', type, areas: a.areaId, deep: 'yes', kind: '', when: 'coming', limit });
  const dates = (title: string) => a.calendars.length === 0 ? [] : [newPart(id(), 'calendar', { title, calendars: a.calendars.join(',') })];
  const forms = a.forms.map((f) => newPart(id(), 'form', {}, f));
  switch (start) {
    case 'parish': return stack([
      ...a.massCalendars.slice(0, 3).map((c) => newPart(id(), 'masses', { title: '', calendar: c, days: '7' })),
      text(words.news, words.newsBody),
      ...(a.events > 0 ? [list('event', '12'), ...dates(words.dates)] : dates('')),
      ...(a.groups > 0 ? [list('group', '24')] : []),
      ...(contact.length > 0 ? contact : [newPart(id(), 'contact', contactOf(null))]),
      newPart(id(), 'hours', { title: '', body: '' })
    ]);
    case 'event': return stack([
      newPart(id(), 'event', { title: '', area: a.areaId }),
      text(words.about, words.newsBody),
      ...(a.program === null ? [] : [newPart(id(), 'program', { title: '', ...a.program, hide: '' })]),
      ...forms, ...contact
    ]);
    case 'group': return stack([
      newPart(id(), 'event', { title: '', area: a.areaId }),
      text(words.about, words.newsBody),
      ...dates(''),
      ...(a.events > 0 ? [list('event', '12')] : []),
      ...forms, ...contact
    ]);
  }
}
