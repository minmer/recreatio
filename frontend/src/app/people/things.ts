/**
 * §9 Gruppenfenster, Abschnitt 3 — DIE DINGE EINER GRUPPE kommen aus den Modulen, wie die Abschnitte des
 * Personenfensters (`sections.ts`): jedes Modul meldet, was es in einem Bereich hat (`chat/groupThings.ts`,
 * `forms/groupThings.ts`, `calendar/groupThings.ts`, `cogita/groupThings.ts`, `communities/groupThings.ts`); wer sie zeigt, kennt keines.
 *
 * 2026-12-29 — two readers now: the window of a group (account only, the lines) and the entrance of a group (`groupspace/`, whoever
 * stands there). So a source asks the CALLER (`groupspace/caller.ts`) and not the account: an account, an access link or a seat. What
 * the service refuses is absent; a missing network is an error (`Unreachable`).
 */

import type { Caller } from '../groupspace/caller';
import { WorkspaceError } from '../core/session';
import { isNo } from '../orbis/store/faults';
import type { IconName } from '../ui/icons';

export type ThingKind = 'chat' | 'date' | 'calendar' | 'task' | 'form' | 'base' | 'world' | 'text' | 'books' | 'page';

export interface ThingLine {
  key: string;
  kind: ThingKind;
  icon: IconName;
  label: string;
  /** Wohin der Klick führt — `null`: nur eine Zeile. */
  href: string | null;
  /** Leise daneben: die Art, das nächste Datum. */
  note?: string | null;

  /** What the entrance shows besides, each kind its own. */
  chat?: ChatThing;
  date?: DateThing;
  task?: TaskThing;
  learn?: LearnThing;
}

export interface ChatThing {
  readonly chatId: string;
  readonly kind: 'area' | 'channel' | 'seat' | 'group';
  readonly unread: number;
  readonly last: { readonly who: string; readonly text: string; readonly at: string } | null;
  /** Something has been written, whether or not this caller can open it already. */
  readonly said: boolean;
  /** May this caller write here as they are? `false`: they read along (`introduce`: after saying who they are, they may). */
  readonly speaks: boolean;
  readonly introduce?: boolean;
}
export interface DateThing {
  readonly itemId: string;
  readonly start: string;
  readonly end: string;
  readonly allDay: boolean;
  readonly place: string | null;
  readonly cancelled: boolean;
  readonly partOf: string | null;
}
export interface TaskThing {
  readonly done: boolean;
  /** Until when — `null`: no day is set. */
  readonly due: string | null;
  readonly late: boolean;
  /** Tick it, or take the tick back. `null`: this caller only sees how it stands. */
  readonly set: ((done: boolean) => Promise<unknown>) | null;
}
export interface LearnThing {
  /** Questions that wait for a repetition — `null`: not known here. */
  readonly due: number | null;
}

export interface ThingAsk {
  readonly signal: AbortSignal;
  readonly caller: Caller;
  /** The entrance: more dates, the last message, ticks. The window only wants its few lines. */
  readonly whole: boolean;
}

export interface ThingSource {
  /** Fest und eindeutig: `chats`, `forms`, `calendar`, `cogita`. */
  id: string;
  order: number;
  load(areaId: string, ask: ThingAsk): Promise<ThingLine[]>;
}

/** Die Reihenfolge der Dinge — ein Modul nimmt seine Zahl von hier. */
export const THING_ORDER = { chats: 10, meetings: 20, tasks: 25, forms: 30, calendar: 40, cogita: 50, pages: 60 } as const;

const sources = new Map<string, ThingSource>();

export function registerGroupThings(source: ThingSource): void {
  if (sources.has(source.id) && sources.get(source.id) !== source) throw new Error(`things ${source.id} registered twice`);
  sources.set(source.id, source);
}

export const thingSources = (): ThingSource[] => [...sources.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

/** Without an account "sign in first" (401) is a no as well: this question is not for links or seats, or an older service does not know them. */
const refused = (e: unknown, caller: Caller): boolean => isNo(e) || (caller.kind !== 'account' && e instanceof WorkspaceError && (e as { status?: number }).status === 401);

/** One source: its lines, none where the service says no, `null` when it could not be asked. */
export const linesOf = (source: ThingSource, areaId: string, ask: ThingAsk): Promise<ThingLine[] | null> =>
  source.load(areaId, ask).catch((e: unknown) => (refused(e, ask.caller) ? [] : null));

/** Alle Quellen zugleich; eine, die scheitert, fehlt — die anderen stehen trotzdem da. */
export async function thingsOf(areaId: string, ask: ThingAsk): Promise<{ lines: ThingLine[]; failed: boolean }> {
  const all = await Promise.all(thingSources().map((s) => linesOf(s, areaId, ask)));
  return { lines: all.flatMap((a) => a ?? []), failed: all.some((a) => a === null) };
}
