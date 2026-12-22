/**
 * 2026-12-22 — THE CALCULATOR OF A KNOWLEDGE BASE (WORKBENCH-ORDER.md §10.1): what its settings say (`"calculator"` of the settings,
 * the outermost level), the key sets it brings (kits of kind `calculator`, by lasting name or name), the strip of its session. Every
 * card of a base is drawn inside it (`CardFace`); a laboratory or a worksheet puts its own `CalcScope` inside.
 */

import { useMemo, type ReactNode } from 'react';

import { kitLookup } from '../../pages/motion/scene/kitRefs';
import type { CogitaLibrary } from '../store';
import { CalcScope } from './calcHost';
import type { KeySetLookup } from './calcRule';

/** The key sets of a base: its kits of kind `calculator` (by id, lasting name or name). */
export function baseKeySets(lib: CogitaLibrary): KeySetLookup {
  const look = kitLookup(lib.docs('kit').filter((k) => k.data.kind === 'calculator'));
  return (name) => look(name);
}

export function BaseCalcScope({ lib, children }: { lib: CogitaLibrary | undefined; children: ReactNode }) {
  const settings = lib?.settingsEntry()?.data.calculator;
  const id = lib?.libraryId ?? '';
  const keySets = useMemo(() => (lib === undefined ? undefined : baseKeySets(lib)), [lib]);
  return <CalcScope level="base" calculator={settings} strip={`session:${id}`} {...(keySets === undefined ? {} : { keySets })}>{children}</CalcScope>;
}
