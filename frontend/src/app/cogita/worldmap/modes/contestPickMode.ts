/**
 * 2026-12-02 — MODUS „TÜRME FÜR ZAWODY WÄHLEN" (`contest/ContestSetup.tsx`): ein Klick auf einen Turm nimmt ihn auf oder heraus;
 * gewählte Türme leuchten, die anderen stehen grau. Solange er läuft, ist er ausschliessend (kein Ziel, keine Knöpfe, kein Rundgang,
 * kein Abspielen). Auch ohne zu wählen trägt er „Zawody…" ins Menü ein — für jede und jeden, die die
 * Welt mit einem Konto sehen.
 */

import type { ContestPick } from '../../contest/ContestSetup';
import type { MapMode } from '../mapMode';

export function contestPickMode(pick: ContestPick): MapMode {
  const menu = { contest: pick.enabled ? { key: 'contest', label: '', onPick: pick.begin } : null };
  if (!pick.active) return { id: 'contestPick', active: true, menu };
  return {
    id: 'contestPick',
    active: true,
    exclusive: true,
    draw: {
      lit: pick.lit, goal: null, tasks: null, under: null
    },
    pick: { place: pick.toggle },
    bar: pick.bar,
    menu: { classes: [], live: null, contest: null },
    menuLocked: true,
    suppress: { tour: true, invite: true, playback: true }
  };
}
