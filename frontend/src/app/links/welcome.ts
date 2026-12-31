/** Pure — what the first page of a link shows (`JoinLink.tsx`): the groups it opens, where else it leads, and when the page is not needed. */

import { splitPath } from '../ui/pathName';
import type { LinkInfo } from './linkAccess';

export interface WelcomeGroup { readonly areaId: string; readonly name: string; readonly before: string; readonly level: 'read' | 'write' | 'admin' }
export type AimKind = 'calendar' | 'chat' | 'class' | 'learn' | 'library' | 'workspace' | 'page';
export interface WelcomeAim { readonly href: string; readonly kind: AimKind; /** Only somebody signed in gets there. */ readonly account: boolean }
export interface Welcome {
  readonly groups: readonly WelcomeGroup[];
  readonly aim: WelcomeAim | null;
  /** Where to go at once when nothing has to be said or asked any more — `null`: there is something to choose. */
  readonly straight: string | null;
}

/** More than this are a list of their own (`#/moje`). */
export const GROUPS_SHOWN = 6;

const KINDS: Readonly<Record<string, AimKind>> = { calendar: 'calendar', chat: 'chat', klasa: 'class', learn: 'learn', orbis: 'learn', library: 'library', scriptorium: 'library' };

/** Where a link leads besides the entrance of its groups — `null`: nowhere else (none, `moje`, `moje/<group>`). */
export function aimOfLink(aim: string | null): WelcomeAim | null {
  if (aim === null || aim === '' || /^moje(?:[/?]|$)/.test(aim)) return null;
  const [part, view] = aim.split('?')[0]!.split('/');
  if (part !== 'workspace') return { href: `#/${aim}`, kind: 'page', account: false };
  const kind = KINDS[view ?? ''] ?? 'workspace';
  return { href: `#/${aim}`, kind, account: kind !== 'calendar' && kind !== 'class' && view !== 'orbis' };
}

const levelOf = (word: string): WelcomeGroup['level'] => (word === 'admin' || word === 'write' ? word : 'read');

export function welcomeOf(info: Pick<LinkInfo, 'areas' | 'aim'>): Welcome {
  const groups = info.areas.map((a): WelcomeGroup => {
    const { last, before } = splitPath(a.name);
    return { areaId: a.areaId, name: last, before, level: levelOf(a.capability) };
  });
  const aim = aimOfLink(info.aim);
  return { groups, aim, straight: aim === null && groups.length === 1 ? `#/moje/${encodeURIComponent(groups[0]!.areaId)}` : null };
}

/** For whom a link is, from its label: "Parents · Confirmation 2027" says the group once more, which stands above already. */
export function labelWords(label: string | null, groups: readonly Pick<WelcomeGroup, 'name'>[]): string {
  let words = (label ?? '').trim();
  for (const g of groups) {
    const tail = ` · ${g.name}`;
    if (g.name !== '' && words.endsWith(tail)) words = words.slice(0, -tail.length).trim();
  }
  return groups.some((g) => g.name === words) ? '' : words;
}
