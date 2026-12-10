/**
 * 2026-12-10 — EINE WELT IN TEILEN AUF DER KARTE (`wmParts.ts`): die Umrisse der geladenen Teile (über die Türme der Szene) und die
 * grauen Türme ausserhalb (an der gespeicherten Lage der ganzen Welt, `worldmap`). Ohne geladenen Teil: nichts, nur ob man Teile
 * wählen kann (die Welt hat ein Verzeichnis mit mehreren Teilen).
 */

import { useMemo } from 'react';

import type { T } from '../../core/i18n';
import type { CogitaLibrary } from '../store';
import { INDEX_KIND, readWorldIndex, wantsPicker } from '../worldIndex';
import type { ScopeInfo } from '../worldScope';
import { ghostsOf, outlinesOf, type Ghost, type Outline } from './wmParts';
import type { Scene } from './wmScene';
import { storedLayout } from './wmStore';

export interface LoadedParts {
  readonly ghosts: readonly Ghost[];
  readonly outlines: readonly Outline[];
  /** Kann man hier Teile wählen (ein Teil ist geladen, oder die ganze Welt hat mehrere)? */
  readonly canPick: boolean;
  /** Was geladen ist, für das Menü. */
  readonly label: string;
}

const NONE: LoadedParts = { ghosts: [], outlines: [], canPick: false, label: '' };

export function useLoadedParts(lib: CogitaLibrary, scope: ScopeInfo | null, scene: Pick<Scene, 'places'> | null, t: T): LoadedParts {
  const nameOf = (key: string) => (key === '' ? t('cogitaParts.noPart') : key);
  const whole = useMemo(() => {
    if (scope !== null) return false;
    const doc = lib.docs(INDEX_KIND)[0];
    const index = doc === undefined ? null : readWorldIndex(doc.data);
    return index !== null && wantsPicker(index);
  }, [lib, lib.revision, scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const ghosts = useMemo(() => {
    if (scope === null || scope.outside.size === 0) return [];
    const positions = storedLayout(lib)?.positions ?? {};
    const byLow = new Map(lib.entities().map((e) => [e.id.toLowerCase(), e] as const));
    return ghostsOf(scope.outside, positions, (id) => { const e = byLow.get(id.toLowerCase()); return e === undefined ? '' : lib.label(e); }, (id) => scope.partOf.get(id) ?? '');
  }, [lib, lib.revision, scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const outlines = useMemo(() => {
    if (scope === null || scene === null) return [];
    const places = scene.places.filter((p) => scope.inside.has(p.id.toLowerCase()));
    /* Bei einer Klasse ein Umriss um alles, was sie hat; bei Teilen je Teil einer. */
    const partOf = scope.via === 'class' ? () => '~class' : (id: string) => scope.partOf.get(id.toLowerCase());
    return outlinesOf(places, partOf, (key) => (key === '~class' ? t('cogitaParts.map.classOutline') : nameOf(key)));
  }, [scope, scene, t]); // eslint-disable-line react-hooks/exhaustive-deps
  if (scope === null) return whole ? { ...NONE, canPick: true, label: t('cogitaParts.map.allLoaded') } : NONE;
  return { ghosts, outlines, canPick: scope.via === 'parts', label: scope.parts.map(nameOf).join(', ') };
}
