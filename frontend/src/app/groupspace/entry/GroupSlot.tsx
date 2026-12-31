/**
 * 0170 — GROUPS IN A GROUP, at the entrance (package E). `EntrancePage.tsx` puts it on the first page of every group, behind
 * everything of the group itself; it asks by itself whether there is anything to show. Nothing stands here yet.
 */

import type { Caller } from '../caller';

/** `lead`: whoever leads the group or lets people in. `again`: load the entrance once more, quietly. */
export interface GroupSlotProps { readonly caller: Caller; readonly lead: boolean; readonly again: () => void }

export function GroupSlot(_: GroupSlotProps) {
  return null;
}
