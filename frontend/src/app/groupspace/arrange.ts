/** Pure — from the things of a group to its first screen: one next date, what to do, one conversation, where one learns. */

import type { ThingLine } from '../people/things';
import type { IconName } from '../ui/icons';

const DAY = 86_400_000;
/** Longer than this it is a time of the year (holidays, a course), not something to go to: it never takes the signpost. */
const LONG = 3 * DAY;

export interface Arranged {
  readonly next: ThingLine | null;
  readonly dates: readonly ThingLine[];
  /** What this caller can do: tick it, or open the page where it is done. */
  readonly todo: readonly ThingLine[];
  /** Tasks of the group that others settle: this caller only sees how they stand. */
  readonly groupTasks: readonly ThingLine[];
  readonly chat: ThingLine | null;
  readonly chats: readonly ThingLine[];
  readonly learn: readonly ThingLine[];
  readonly calendars: readonly ThingLine[];
  readonly rest: readonly ThingLine[];
}

const CHAT_ORDER = ['area', 'channel', 'group', 'seat'];
/** A world is where one learns; a base is often only the store behind it; texts are for reading. */
const LEARN_ORDER: readonly ThingLine['kind'][] = ['world', 'base', 'text', 'books'];

export function arrange(lines: readonly ThingLine[]): Arranged {
  const dates = lines.filter((l) => l.date !== undefined).sort((a, b) => a.date!.start.localeCompare(b.date!.start));
  const next = dates.find((d) => !d.date!.cancelled && Date.parse(d.date!.end) - Date.parse(d.date!.start) <= LONG) ?? null;
  const chats = lines.filter((l) => l.chat !== undefined).sort((a, b) => CHAT_ORDER.indexOf(a.chat!.kind) - CHAT_ORDER.indexOf(b.chat!.kind));
  const tasks = lines.filter((l) => l.task !== undefined);
  const mine = (l: ThingLine): boolean => l.task!.set !== null || l.href !== null;
  return {
    next, dates, chats, chat: chats[0] ?? null,
    todo: tasks.filter(mine),
    groupTasks: tasks.filter((l) => !mine(l) && !l.task!.done),
    learn: lines.filter((l) => LEARN_ORDER.includes(l.kind)).sort((a, b) => LEARN_ORDER.indexOf(a.kind) - LEARN_ORDER.indexOf(b.kind)),
    calendars: lines.filter((l) => l.kind === 'calendar'),
    rest: lines.filter((l) => l.kind === 'form' || l.kind === 'page')
  };
}

/* -- The pages inside ------------------------------------------------------------------------------------ */

export type Spot = 'start' | 'terminy' | 'rozmowa' | 'nauka' | 'osoby';
export const SPOTS: readonly { readonly spot: Spot; readonly icon: IconName; readonly label: string }[] = [
  { spot: 'start', icon: 'home', label: 'groupHome.bar.start' },
  { spot: 'terminy', icon: 'calendar', label: 'groupHome.bar.dates' },
  { spot: 'rozmowa', icon: 'chat', label: 'groupHome.bar.talk' },
  { spot: 'nauka', icon: 'cap', label: 'groupHome.bar.learn' },
  { spot: 'osoby', icon: 'users', label: 'groupHome.bar.people' }
];

export const spotOf = (word: string | undefined): Spot => SPOTS.find((s) => s.spot === word)?.spot ?? 'start';

/** Which pages carry something here. The start alone needs no bar. */
export function spotsFor(a: Arranged, people: number): Spot[] {
  const out: Spot[] = ['start'];
  if (a.dates.length > 1) out.push('terminy');
  if (a.chats.length > 0) out.push('rozmowa');
  if (a.learn.length > 1) out.push('nauka');
  if (people > 1) out.push('osoby');
  return out;
}

export const entrancePath = (areaId: string, spot: Spot = 'start', item?: string): string =>
  `#/moje/${encodeURIComponent(areaId)}${spot === 'start' ? '' : `/${spot}${item === undefined ? '' : `/${encodeURIComponent(item)}`}`}`;

export const isAreaId = (word: string | undefined): word is string => word !== undefined && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(word);
