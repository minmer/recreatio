/**
 * 2026-12-25 — WHAT KEEPS A PUBLISHING HOME, read from the originals (an edition carries no open points): an open point with
 * "hold" on the text or on one of its deliveries (named in the refusal), and a draft of a new version (`revises`), which is never
 * published — „Gotowe" first writes it over the original. Pure.
 */

import { t } from '../../core/i18n';
import { isRevisionDraft } from '../../library/finished';
import type { LibEntry } from '../../library/libraryKinds';
import { heldPoint } from '../openPoints';
import type { PublishPlan } from './publish';

export function publishBlock(plan: Pick<PublishPlan, 'drafts'>, original: (id: string) => LibEntry | undefined): string | null {
  for (const draft of plan.drafts) {
    const pieces = 'text' in draft.content ? [draft.content.text, ...draft.content.deliveries] : [draft.content.project, ...draft.content.nodes];
    for (const piece of pieces) {
      const entry = original(piece.id);
      if (entry === undefined) continue;
      if (isRevisionDraft(entry)) return t('sermonArchive.publish.draftOfVersion', { title: draft.title });
      const point = heldPoint(entry.data);
      if (point !== null) return t(entry.kind === 'delivery' ? 'sermonArchive.publish.heldDelivery' : 'sermonArchive.publish.held', { title: draft.title, point });
    }
  }
  return null;
}
