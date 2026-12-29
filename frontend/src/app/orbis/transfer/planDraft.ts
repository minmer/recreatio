/** TRANSFER INTO ORBIS — what the import says to a draft and what it would write: the one plan of the import page, over a new, empty world. */

import type { Change } from '../content/change';
import type { LayerId } from '../core/types';
import type { ImportError, ImportWarning } from '../import/findings';
import { plan } from '../import/plan';
import { emptyState, type PlanState } from '../import/state';
import type { Draft } from './map';

export interface PlanAsked extends Pick<Draft, 'documents' | 'handle' | 'language'> { readonly library: LayerId; readonly worldId: string }
export interface Planned { readonly change: Change | null; readonly errors: readonly ImportError[]; readonly warnings: readonly ImportWarning[] }

export const stateFor = (draft: Omit<PlanAsked, 'documents'>): PlanState => {
  const state = emptyState(draft.handle, draft.language, draft.library);
  return { ...state, own: { ...state.own, world: { ...state.own.world, id: draft.worldId } } };
};

export async function planDraft(asked: PlanAsked): Promise<Planned> {
  const { change, errors, warnings } = await plan(asked.documents, stateFor(asked));
  return { change, errors, warnings };
}
