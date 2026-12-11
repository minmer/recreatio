/**
 * 2026-12-11 — DIE KARTEN EINES ARKUSZ für Druck und Lauf: seine gebundenen Fragen (`lib.contextCards(ws.id)`) und die Basisfragen,
 * die eine Aufgabe nennen darf — einmal je Stand der Baza gerechnet (`worksheetModel.ts` `planSheet`).
 */

import { useMemo } from 'react';
import type { Worksheet } from '../layers/layers';
import { useAsyncKeep, useCtx } from '../ui';
import { cardLookup, planSheet, type SheetPlan } from './worksheetModel';

/** Dieselbe Saat wie die Nauka (`CogitaHome.tsx`): erzeugte Zahlen sind dieselben wie dort. */
const SEED = 'learn';

/** `plan`: nur `phase` (oder alles); `whole`: der ganze Arkusz (für den Stand beim Lernenden). `null`: noch nicht gerechnet. */
export function useSheetPlan(sheet: Worksheet, phase?: string): { readonly plan: SheetPlan | null; readonly whole: SheetPlan | null } {
  const { lib } = useCtx();
  const [cards] = useAsyncKeep(async () => {
    const [bound, set] = await Promise.all([lib.contextCards(sheet.id, SEED), lib.cards(SEED)]);
    return { bound, base: set.cards };
  }, [lib, lib.revision, sheet.id]);
  return useMemo(() => {
    if (cards == null) return { plan: null, whole: null };
    const look = cardLookup(lib, cards.bound, cards.base);
    const whole = planSheet(sheet, look);
    return { plan: phase === undefined ? whole : planSheet(sheet, look, phase), whole };
  }, [cards, lib, sheet, phase]);
}
