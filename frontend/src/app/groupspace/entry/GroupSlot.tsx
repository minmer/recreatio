/**
 * 0170 — GROUPS IN A GROUP, at the entrance (package E). `EntrancePage.tsx` loads this only for a group that says how one enters it, and
 * puts it on the first page behind everything of the group itself. Nothing stands here yet.
 */

import type { Caller } from '../caller';

/** `lead`: whoever leads the group or lets people in. `again`: load the entrance once more, quietly. */
export interface GroupSlotProps { readonly caller: Caller; readonly lead: boolean; readonly again: () => void }

export function GroupSlot(_: GroupSlotProps) {
  return null;
}
