/**
 * MODUS „WER DIE BAZA SCHREIBT" (`writes`): unter der Karte die Hinweise zur Karte (`wmAuthors.ts`, AuthorList). Für Lesende ist er aus.
 */

import { useMemo } from 'react';

import type { T } from '../../../core/i18n';
import type { MapMode } from '../mapMode';
import { authorIssues } from '../wmAuthors';
import type { Geometry } from '../wmGeometry';
import type { Lines, World } from '../wmTypes';
import { AuthorList } from '../WorldPanels';

type Tr = T;

export function useAuthorMode(input: {
  readonly writes: boolean;
  readonly world: World;
  readonly lines: Lines;
  readonly geometry: Geometry | null;
  readonly nameOf: (id: string) => string;
  readonly t: Tr;
}): MapMode {
  const { writes, world, lines, geometry, nameOf, t } = input;
  const issues = useMemo(() => (writes ? authorIssues(world, lines, geometry) : []), [writes, world, lines, geometry]);
  if (!writes) return { id: 'author', active: false };
  return {
    id: 'author',
    active: true,
    below: <AuthorList issues={issues} nameOf={nameOf} t={t} />
  };
}
