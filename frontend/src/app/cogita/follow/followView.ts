/**
 * 2026-11-24 (Tryb prowadzony) — GEFÜHRT: eine Karte unter diesem Kontext folgt der Lehrerin (Kamera, Gewähltes, Modus, Tag-Ausschnitt)
 * und lässt sich nicht bedienen (`WorldLandscape`). `null`: nicht geführt (die eigene Karte).
 */

import { createContext, useContext } from 'react';

import type { FollowMapState, FollowRun } from './followModel';

/**
 * `explore` (2026-12-07, „selbst erkunden"): die Karte wird nur dorthin GESTELLT (Kamera, Gewähltes, Modus — bei jeder neuen Meldung
 * der Lehrerin), bleibt aber die eigene: bedienbar, mit dem eigenen Fortschritt.
 * `loose` (2026-12-26, COGITA-ORDER F4): the teacher's map, but this pupil moves and enlarges it on the own device — still no buttons.
 */
interface FollowView { readonly map: FollowMapState | null; readonly explore?: boolean; readonly loose?: boolean; readonly run?: FollowRun | null }

export const FollowViewContext = createContext<FollowView | null>(null);
export const useFollowView = (): FollowView | null => useContext(FollowViewContext);
