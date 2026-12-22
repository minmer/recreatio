/**
 * 2026-12-22 — THE ONE SETTING OF THE APPROACH TO A LABORATORY (WORKBENCH-ORDER.md C.8 "whether the approach really looks good must be
 * seen: put it behind one setting, so that it can be reduced to the soft change without a rebuild"; ledger L6). On this device:
 * `approach` (default: the camera goes calmly closer to the building, then the bench grows in) or `soft` (only a soft change of
 * picture). The motion setting (`ui/motion.ts`) still goes first: reduced = soft, off = none.
 */

import { useSyncExternalStore } from 'react';

export type LabApproach = 'approach' | 'soft';

const KEY = 'rc-lab-approach';
const listeners = new Set<() => void>();

export function labApproach(): LabApproach {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === 'soft' ? 'soft' : 'approach'; } catch { return 'approach'; }
}

export function setLabApproach(v: LabApproach): void {
  try { if (v === 'approach') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch { /* without storage */ }
  for (const f of listeners) f();
}

export function useLabApproach(): LabApproach {
  return useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, labApproach, () => 'approach' as LabApproach);
}
