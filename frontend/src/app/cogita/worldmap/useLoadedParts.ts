/**
 * 2026-12-10 — EINE WELT IN TEILEN (`worldScope.ts`): ob man hier Teile wählen kann und was geladen ist (für das Menü). Die grauen Türme
 * ausserhalb und die Umrisse der Teile gab es nur auf der alten Karte; die Insel trägt nur die geladenen Türme.
 */

import { useMemo } from 'react';

import type { T } from '../../core/i18n';
import type { CogitaLibrary } from '../store';
import { INDEX_KIND, readWorldIndex, wantsPicker } from '../worldIndex';
import type { ScopeInfo } from '../worldScope';

export interface LoadedParts {
  /** Kann man hier Teile wählen (ein Teil ist geladen, oder die ganze Welt hat mehrere)? */
  readonly canPick: boolean;
  /** Was geladen ist, für das Menü. */
  readonly label: string;
}

const NONE: LoadedParts = { canPick: false, label: '' };

export function useLoadedParts(lib: CogitaLibrary, scope: ScopeInfo | null, t: T): LoadedParts {
  const nameOf = (key: string) => (key === '' ? t('cogitaParts.noPart') : key);
  const whole = useMemo(() => {
    if (scope !== null) return false;
    const doc = lib.docs(INDEX_KIND)[0];
    const index = doc === undefined ? null : readWorldIndex(doc.data);
    return index !== null && wantsPicker(index);
  }, [lib, lib.revision, scope]); // eslint-disable-line react-hooks/exhaustive-deps
  if (scope === null) return whole ? { ...NONE, canPick: true, label: t('cogitaParts.map.allLoaded') } : NONE;
  return { canPick: scope.via === 'parts', label: scope.parts.map(nameOf).join(', ') };
}
