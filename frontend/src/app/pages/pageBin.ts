/**
 * 2026-12-30 — THE BIN FOR PAGES (0169, documentation/recreatio/DECISIONS.md R20): what happens to a page is said before it goes, it lies in
 * the bin for thirty days, and it comes back as it was. The service hides it (`Pages/PageBin.cs`); only the menu of an encrypted page, which
 * the service cannot read, is cleared here.
 *
 * Every page is a request of its own, signed by the role that leads its address and written into the history of the page.
 */

import { fmtDate, t } from '../core/i18n';
import { call, WorkspaceError } from '../core/session';
import { addressAct } from '../roles/actRing';
import { changeCall, changeThing } from '../roles/change';
import type { BinCard } from '../workspace/desk';
import { registryPath } from './menuPath';
import type { MenuItem } from './page';
import type { PageSealInfo } from './pageSeal';

/** Pages by their addresses, as far as this account leads them, and how many there are besides. */
export interface PageNames { readonly pages: readonly string[]; readonly others: number }

/** What changes when one page goes, as the service knows it; every list names pages, so those that go as well can be left out (`outcome`). */
export interface BinThen {
  readonly addresses: readonly string[];
  readonly menus: PageNames;
  readonly links: PageNames;
  /** Where somebody else shows a file of the page: it will be missing there once the page is removed for good. */
  readonly files: PageNames;
  readonly fileGroups: number;
  /** `on`: where the form can be opened besides. `entrance`: the one for asking to be let into a group, which needs no page. */
  readonly forms: readonly { readonly id: string; readonly answers: number; readonly entrance: boolean; readonly on: PageNames }[];
  /** Forms that send people to this page after they have signed up. */
  readonly portals: readonly { readonly id: string | null; readonly on: PageNames }[];
  readonly groups: readonly { readonly areaId: string; readonly name: string | null; readonly after: boolean }[];
  /** People with a link that leads to this page. */
  readonly people: number;
}

export interface BinBelow {
  readonly path: string;
  readonly title: string | null;
  readonly seal: PageSealInfo | null;
  /** May this account put it aside as well? */
  readonly may: boolean;
  readonly then: BinThen | null;
}

/** What the service says before (`GET /workspace/bin/look`). */
export interface BinLook {
  readonly path: string;
  readonly days: number;
  readonly until: string;
  readonly roleId: string | null;
  readonly refused: { readonly code: string; readonly error: string } | null;
  /** An address that is given out with a code: after the thirty days it takes a new one. */
  readonly top: boolean;
  readonly then: BinThen;
  readonly below: readonly BinBelow[];
  /** Encrypted pages: whether they lead here or show a file of this page, the service cannot know. */
  readonly encrypted: readonly string[];
}

/** What is left to be said when all these pages go together: nothing about pages that go as well, and only the forms that really close. Pure. */
export function outcome(then: BinThen, gone: ReadonlySet<string>): BinThen {
  const left = (names: PageNames): PageNames => ({ ...names, pages: names.pages.filter((path) => !gone.has(path)) });
  const stands = (names: PageNames): boolean => names.others > 0 || left(names).pages.length > 0;
  return {
    ...then,
    menus: left(then.menus), links: left(then.links), files: left(then.files),
    forms: then.forms.filter((form) => !form.entrance && !stands(form.on)),
    portals: then.portals.filter((form) => stands(form.on))
  };
}

export const binDay = (when: string): string => fmtDate(new Date(when), { day: 'numeric', month: 'long', year: 'numeric' });

export async function lookBin(path: string): Promise<BinLook> {
  const look = await call<BinLook>(`/workspace/bin/look?path=${encodeURIComponent(path)}`, { method: 'GET' });
  if (!look.below.some((one) => one.seal !== null)) return look;
  const { openSealedTitle } = await import('./pageSeal');
  return {
    ...look,
    below: await Promise.all(look.below.map(async (one) => (one.seal === null ? one : { ...one, title: await openSealedTitle(one.title, one.seal).catch(() => null) })))
  };
}

const move = async (path: string, back: boolean): Promise<void> => {
  const act = await addressAct(path, 'address-bin', (l) => `${back ? 'back' : 'bin'}:${l.path}`);
  await changeCall(changeThing.page(path), back ? 'page-back' : 'page-bin', back ? '/workspace/bin/back' : '/workspace/bin', { method: 'POST', body: JSON.stringify({ path, act }) });
};

/** The page itself goes last: stops something on the way, it is still there and says so. Pure. */
export const asideOrder = (page: string, below: readonly string[]): readonly string[] =>
  [...new Set(below)].filter((one) => one !== page).sort((a, b) => b.split('/').length - a.split('/').length || a.localeCompare(b)).concat(page);

export class HalfWay extends WorkspaceError {
  constructor(message: string, readonly done: readonly string[]) { super(message); }
}

async function each(paths: readonly string[], back: boolean): Promise<void> {
  const done: string[] = [];
  for (const path of paths) {
    try { await move(path, back); done.push(path); }
    catch (e) {
      const said = e instanceof WorkspaceError ? e.message : t('core.session.failed');
      throw new HalfWay(done.length === 0 ? said : `${said} ${t(back ? 'pageBin.halfBack' : 'pageBin.half', { count: done.length })}`, done);
    }
  }
}

export const putAside = (paths: readonly string[]): Promise<void> => each(paths, false);

/** The upper ones first: nobody should see a page whose way to it is still missing. */
export const bringBack = (paths: readonly string[]): Promise<void> => each([...paths].reverse(), true);

/**
 * The menu as a visitor sees it: without what leads to a page in the bin. An entry with others below it stays as a heading, a heading with
 * nothing left below it goes. The stored menu is not touched. The same as `PageBin.Without` of the service. Pure.
 */
export function withoutGone(items: readonly MenuItem[], from: string, gone: readonly string[] | null | undefined): readonly MenuItem[] {
  if (gone == null || gone.length === 0) return items;
  const away = new Set(gone);
  const walk = (list: readonly MenuItem[]): MenuItem[] => list.flatMap((one) => {
    const children = walk(one.children);
    const path = registryPath(one, from);
    if (path !== null && away.has(path.toLowerCase())) return children.length === 0 ? [] : [{ ...one, kind: 'none' as const, target: '', children }];
    if (one.kind === 'none' && one.children.length > 0 && children.length === 0) return [];
    return [{ ...one, children }];
  });
  return walk(items);
}

/** The thirty days are over and it is still there: the daily job has not come yet, or something about it is still to be decided. */
export const isLate = (until: string): boolean => new Date(until).getTime() < Date.now();

/** The list „Bin": what goes first stands first. Pure. */
export const binOrder = (bin: readonly BinCard[]): readonly BinCard[] =>
  [...bin].sort((a, b) => a.until.localeCompare(b.until) || a.path.localeCompare(b.path));
