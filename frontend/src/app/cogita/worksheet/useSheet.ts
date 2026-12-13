/**
 * 2026-12-11 — DIE KARTEN EINES ARKUSZ für Druck und Lauf: seine gebundenen Fragen (`lib.contextCards(ws.id)`) und die Basisfragen,
 * die eine Aufgabe nennen darf — einmal je Stand der Baza gerechnet (`worksheetModel.ts` `planSheet`).
 * 2026-12-13 — derselbe Satz Karten für den Arbeitsraum (`useWorkspacePlan`, `workspace/workspacePlan.ts` `planWorkspace`).
 */

import { useMemo } from 'react';
import type { Card } from '../cardBasics';
import type { Worksheet } from '../layers/layers';
import { useAsyncKeep, useCtx } from '../ui';
import type { Workspace } from '../workspace/workspace';
import { planWorkspace, type WorkspacePlan } from '../workspace/workspacePlan';
import { cardLookup, planSheet, type SheetPlan } from './worksheetModel';

/** Dieselbe Saat wie die Nauka (`CogitaHome.tsx`): erzeugte Zahlen sind dieselben wie dort. */
const SEED = 'learn';

function useSheetCards(id: string): { readonly bound: readonly Card[]; readonly base: readonly Card[] } | null | undefined {
  const { lib } = useCtx();
  const [cards] = useAsyncKeep(async () => {
    const [bound, set] = await Promise.all([lib.contextCards(id, SEED), lib.cards(SEED)]);
    return { bound, base: set.cards };
  }, [lib, lib.revision, id]);
  return cards;
}

/** `plan`: nur `phase` (oder alles); `whole`: der ganze Arkusz (für den Stand beim Lernenden). `null`: noch nicht gerechnet. */
export function useSheetPlan(sheet: Worksheet, phase?: string): { readonly plan: SheetPlan | null; readonly whole: SheetPlan | null } {
  const { lib } = useCtx();
  const cards = useSheetCards(sheet.id);
  return useMemo(() => {
    if (cards == null) return { plan: null, whole: null };
    const look = cardLookup(lib, cards.bound, cards.base);
    const whole = planSheet(sheet, look);
    return { plan: phase === undefined ? whole : planSheet(sheet, look, phase), whole };
  }, [cards, lib, sheet, phase]);
}

/**
 * 2026-12-13 — DER ARBEITSRAUM MIT SEINEN KARTEN: `plan` nur `phase` (oder alles), `whole` der ganze Raum (Stelle, Graph, Heft),
 * `cards` alle Karten (gebunden + Basis — für einen Ablauf im Inhalt). `null`: noch nicht gerechnet.
 */
export function useWorkspacePlan(ws: Workspace, phase?: string): { readonly plan: WorkspacePlan | null; readonly whole: WorkspacePlan | null; readonly cards: readonly Card[] } {
  const { lib } = useCtx();
  const cards = useSheetCards(ws.id);
  return useMemo(() => {
    if (cards == null) return { plan: null, whole: null, cards: [] };
    const look = cardLookup(lib, cards.bound, cards.base);
    const whole = planWorkspace(ws, look);
    return { plan: phase === undefined ? whole : planWorkspace(ws, look, phase), whole, cards: [...cards.bound, ...cards.base] };
  }, [cards, lib, ws, phase]);
}
