/** "Boards on this" at a tower and on the page of an entry (2026-12-28) — only where the base has boards; the list is loaded with them. */

import { lazy, Suspense } from 'react';

import { useCtx } from '../ui';

const List = lazy(() => import('../boards/ui/BoardsHereList'));

export function BoardsHere({ target, className }: { readonly target: string; readonly className?: string }) {
  const { lib } = useCtx();
  return lib.docs('board').length === 0 ? null : <Suspense fallback={null}><List target={target} className={className} /></Suspense>;
}
