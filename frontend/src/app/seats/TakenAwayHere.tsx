/**
 * 2026-12-31 (0171, DECISIONS.md R36) — on the page a place belongs to: somebody took this account away from it, and it can come back (`ComeBack.tsx`, loaded
 * only then). Once shown it stays while the page stands: the new link is shown in it.
 */

import { lazy, Suspense, useState } from 'react';

import { useGoneAt } from './goneHere';

const ComeBackHere = lazy(() => import('./ComeBack'));

export function TakenAwayHere({ path }: { path: string }) {
  const gone = useGoneAt(path).length > 0, [shown, setShown] = useState(false);
  if (gone && !shown) setShown(true);
  return shown ? <Suspense fallback={null}><ComeBackHere path={path} /></Suspense> : null;
}
