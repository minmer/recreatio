import { useEffect } from 'react';
import { keepPage } from './missingPart';

/** While `on` (files are chosen, an import runs) the page is never loaded anew by itself: both would be gone. */
export function useKeepPage(on: boolean): void {
  useEffect(() => (on ? keepPage() : undefined), [on]);
}
