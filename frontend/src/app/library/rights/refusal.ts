/** THE SERVICE SAYS NO BECAUSE OF RIGHTS (0172) — in the language of the app. Light: everything that saves, moves, uploads or opens a group asks here. */

import { t } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';

export function rightsRefusal(e: unknown): unknown {
  if (!(e instanceof WorkspaceError)) return e;
  if (e.verdict === 'rightsLead' || e.verdict === 'rightsLive') return new WorkspaceError(t(`libraryData.store.${e.verdict}`), e.verdict, e.detail);
  if (e.verdict !== 'rights') return e;
  const count = Number((e.detail as { count?: unknown } | null)?.count ?? 1);
  return new WorkspaceError(t('libraryData.store.rightsHeld', { count: Number.isFinite(count) ? count : 1 }), 'rights', e.detail);
}
