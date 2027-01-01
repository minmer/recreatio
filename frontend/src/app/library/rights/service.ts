/** What the page "Rights" asks the service (`Library.Rights.cs`, 0172), and whether it can be asked at all. */

import { t } from '../../core/i18n';
import { call, WorkspaceError } from '../../core/session';
import type { Held } from './marks';

let served: boolean | null = null;

/** Does this service know the marks? Kept once it said yes; an older service, or one without the migration, is asked again next time. */
export async function rightsServed(): Promise<boolean> {
  if (served === true) return true;
  try { served = (await call<{ readonly rights?: unknown } | null>('/workspace/library/features'))?.rights === true; } catch { return false; }
  return served;
}

export interface Readers { readonly members: boolean; readonly classes: boolean; readonly links: boolean; readonly everybody: boolean }
export interface GuardSaid {
  readonly known: true;
  readonly keeps: boolean;
  readonly changedAt: string | null;
  /** May a library of this kind keep rights at all; and may I switch it (whoever leads the group). */
  readonly may: boolean;
  readonly leads: boolean;
  /** How many things would go out again if it were switched off, earlier versions among them; and whether everybody can open the group. */
  readonly back: number;
  readonly open: boolean;
  readonly readers: Readers;
  readonly things: readonly Held[];
}
export const loadGuard = (libraryId: string): Promise<GuardSaid | { readonly known: false }> => call(`/workspace/library/${encodeURIComponent(libraryId)}/rights`);
/** `seen`: how many things would go further than before, as shown to the person who switches it off. */
export const switchGuard = (libraryId: string, keeps: boolean, seen?: number): Promise<unknown> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/rights`, { method: 'POST', body: JSON.stringify({ keeps, ...(seen === undefined ? {} : { seen }) }) }).catch((e: unknown): never => {
    if (e instanceof WorkspaceError && (e.verdict === 'widens' || e.verdict === 'public' || e.verdict === 'migration')) throw new WorkspaceError(e.verdict === 'public' ? t('rights.guard.public', { count: Number((e.detail as { count?: unknown } | null)?.count ?? 1) }) : t(e.verdict === 'widens' ? 'rights.guard.changed' : 'rights.page.notServed'), e.verdict, e.detail);
    throw e;
  });
