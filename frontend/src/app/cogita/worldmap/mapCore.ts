/**
 * 2026-11-24 (Eigentümer: „dieselbe Karte in verschiedenen Lagen") — DER KERN DER WELTKARTE: was jede Lage braucht und keine Lage
 * kennt. Das Modell aus der Baza (Eingang → Welt → Linien, auch die Teilwelt `landscape.only`) und Vollbild/Seite. Was die Karte in
 * einer Lage zeigt und was ein Klick tut, sagen die Modi (`mapMode.ts`, `modes/`); gezeichnet wird die Insel (`regions/MapView.tsx`).
 */

import { createContext, useEffect, useMemo, useRef, useState } from 'react';

import type { Card } from '../cardBasics';
import { classWorldInput } from '../classes/subWorld';
import type { CogitaLibrary } from '../store';
import type { LandscapeOnly, ViewDoc } from '../views';
import { flowFitsMode, type PlayMode } from '../modes';
import { placeKindsOf } from './wmExport';
import { readWorld } from './wmGraph';
import { worldInputOf } from './wmInput';
import { linesOf } from './wmLines';
import { worldTags } from './wmTags';
import type { Lines, World, WorldInput } from './wmTypes';
import { step } from '../../core/steps';

/**
 * 2026-12-26 — READ ONCE: the world of an input and its lines, for everybody who asks (the next step outside the map,
 * `learnHere/towerStates.ts`, has read them before the map opens; with 600 towers that is most of the work before the first picture).
 */
const WORLDS = new WeakMap<WorldInput, World>();
export function worldOnce(input: WorldInput): World {
  let world = WORLDS.get(input);
  if (world === undefined) { world = step('world', () => readWorld(input)); WORLDS.set(input, world); }
  return world;
}
const LINES = new WeakMap<World, Map<PlayMode, Lines>>();
/** `input`: the one `world` was read from. The paths of this mode (`flowFitsMode`), each as the mode plays it. */
export function linesOnce(world: World, input: WorldInput, mode: PlayMode): Lines {
  let by = LINES.get(world);
  if (by === undefined) { by = new Map(); LINES.set(world, by); }
  let lines = by.get(mode);
  if (lines === undefined) { lines = step('lines', () => linesOf(world, input.flows.filter((f) => flowFitsMode(f, mode)), { mode })); by.set(mode, lines); }
  return lines;
}

/** The input of the whole world of a base, as its view reads it (kept by `worldInputOf` while the base and its questions stay). */
export const inputOnce = (lib: CogitaLibrary, cards: readonly Card[], placeKinds: readonly string[]): WorldInput => step('world-input', () => worldInputOf(lib, cards, { placeKinds }));

/** Die ganze Welt der Baza (vor jeder Teilwelt) — auch die Wahl einer Klasse braucht sie ganz. */
export function useFullWorld(lib: CogitaLibrary, view: ViewDoc, cards: readonly Card[]): { readonly input: WorldInput; readonly world: World } {
  const placeKinds = useMemo(() => placeKindsOf(view), [view]);
  const input = useMemo(() => inputOnce(lib, cards, placeKinds), [lib, lib.revision, cards, placeKinds]); // eslint-disable-line react-hooks/exhaustive-deps
  const world = useMemo(() => worldOnce(input), [input]);
  return { input, world };
}

/**
 * 2026-12-25 (Cogita package 4) — the input of the world that is shown (`useShownWorld`'s first step), without React: the sub-world
 * (`only`) and the loaded parts (`inside`). The same function for the map and for „Ucz się" outside it (`learnHere/towerStates.ts`).
 */
const SHOWN = new WeakMap<WorldInput, { readonly key: string; readonly inside: ReadonlySet<string> | null; readonly input: WorldInput }>();
export function shownInputOf(full: { readonly input: WorldInput; readonly world: World }, only: LandscapeOnly | null, inside: ReadonlySet<string> | null): WorldInput {
  /* 2026-12-27 — cut once: the same sub-world for the steps before the map (`mapAhead.ts`), the map and the next step outside it. */
  const key = JSON.stringify(only), had = SHOWN.get(full.input);
  if (had !== undefined && had.key === key && had.inside === inside) return had.input;
  const shown = classWorldInput(full.input, full.world, worldTags(full.world), only) ?? full.input;
  const input = inside === null ? shown : loadedWorldInput(shown, shown === full.input ? full.world : worldOnce(shown), inside);
  SHOWN.set(full.input, { key, inside, input });
  return input;
}

/**
 * DIE WELT, DIE GEZEIGT WIRD: die Teilwelt (`landscape.only`, etwa die einer Klasse) aus einem beschnittenen Eingang noch einmal —
 * Türme ausserhalb fehlen im Modell, darum führt kein Weg, Ziel, keine Wiederholung und keine Zahl hinaus (`classes/subWorld.ts`).
 * `only` = null: die ganze Welt.
 */
export function useShownWorld(full: { readonly input: WorldInput; readonly world: World }, only: LandscapeOnly | null, mode: PlayMode = 'self', inside: ReadonlySet<string> | null = null): { readonly input: WorldInput; readonly world: World; readonly lines: Lines } {
  const onlyKey = JSON.stringify(only);
  const input = useMemo(() => shownInputOf(full, only, inside), [full.input, full.world, onlyKey, inside]); // eslint-disable-line react-hooks/exhaustive-deps
  const world = useMemo(() => (input === full.input ? full.world : worldOnce(input)), [full.input, full.world, input]);
  /*
    2026-11-26 — DIE TÜRME SIND GEMEINSAM, DIE PFADE NICHT: dieselbe Welt (dieselben Türme an denselben Orten) — aber die Linien nur
    aus den Erzählungen dieses Modus (`flowFitsMode`), und jede Erzählung so, wie der Modus sie spielt (`linesOf` … mode).
  */
  const lines = useMemo(() => linesOnce(world, input, mode), [world, input, mode]);
  return { input, world, lines };
}

/**
 * 2026-12-10 — EINE WELT IN TEILEN (`worldScope.ts`): nur die Türme der geladenen Teile stehen im Modell (`inside`, klein geschrieben);
 * die geladenen Türme anderer Teile, die sie voraussetzen, fallen wie bei einer Teilwelt heraus — Abschnitte zu ihnen enden davor
 * (`classWorldInput`), kein Weg, Ziel und keine Zahl führt hinaus. Gezeichnet werden sie grau daneben (`wmParts.ts`).
 */
export function loadedWorldInput(input: WorldInput, world: World, inside: ReadonlySet<string>): WorldInput {
  const places = [...world.places.keys()].filter((id) => inside.has(id.toLowerCase()));
  if (places.length === world.places.size) return input;
  return classWorldInput(input, world, worldTags(world), { tags: [], places, withBase: false, hidePlaces: [...world.places.keys()].filter((id) => !inside.has(id.toLowerCase())) }) ?? input;
}

/** Die zwei Arten: der ganze Bildschirm oder die ganze Seite im Browser. */
type FullMode = 'screen' | 'page';

/**
 * VOLLBILD UND SEITE (2026-11-10, Eigentümer): 'screen' — der ganze Bildschirm (Fullscreen-Schnittstelle), 'page' — die ganze Seite im
 * Fenster des Browsers. Esc tritt eine Stufe zurück: Bildschirm → Seite → aus. Das ganze Dokument geht ins Vollbild, die Karte liegt
 * darüber (fest, über der Seite, unter Dialogen): so bleiben Erzählungen, Fragen und Dialoge sichtbar.
 */
export function useFullScreen(): { readonly full: FullMode | null; readonly enter: (m: FullMode) => void; readonly exit: () => void } {
  const [full, setFull] = useState<FullMode | null>(null);
  const askedFull = useRef(false);
  useEffect(() => {
    /* Der Browser verliess das Vollbild (Esc): eine Stufe zurück — die ganze Seite bleibt. */
    const sync = () => { if (document.fullscreenElement === null && askedFull.current) { askedFull.current = false; setFull((m) => (m === 'screen' ? 'page' : m)); } };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const enter = (m: FullMode) => {
    if (m === 'page') {
      askedFull.current = false;
      if (document.fullscreenElement !== null) void document.exitFullscreen().catch(() => undefined);
      setFull('page');
      return;
    }
    setFull('screen');
    const root = document.documentElement;
    /* Ohne die Schnittstelle (iPhone-Safari, manche Telefone) oder wenn sie abgelehnt wird: die ganze Seite — gleich aussehend, gleich bedienbar (2026-12-18, r8). */
    if (typeof root.requestFullscreen !== 'function') { setFull('page'); return; }
    void root.requestFullscreen().then(() => { askedFull.current = true; }, () => { setFull((x) => (x === 'screen' ? 'page' : x)); });
  };
  const exit = () => {
    askedFull.current = false;
    setFull(null);
    if (document.fullscreenElement !== null) void document.exitFullscreen().catch(() => undefined);
  };
  /* Die ganze Seite: Esc schliesst sie (nicht in einem Feld oder Dialog); die Seite darunter rollt nicht mit. */
  useEffect(() => {
    if (full === null) return undefined;
    const html = document.documentElement;
    html.classList.add('cg-wm-locked');
    const onKey = (e: KeyboardEvent) => {
      if (full !== 'page' || e.key !== 'Escape' || e.defaultPrevented) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el !== null && el.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]') !== null) return;
      askedFull.current = false;
      setFull(null);
    };
    window.addEventListener('keydown', onKey);
    return () => { html.classList.remove('cg-wm-locked'); window.removeEventListener('keydown', onKey); };
  }, [full]);
  return { full, enter, exit };
}

/**
 * 2026-12-07 (Eigentümer: „für den Schüler ist die Karte zum Erkunden normal in voller Grösse“) — unter diesem Kontext öffnet sich
 * die Karte gleich als ganze Seite (die Seite der Klasse); „Zurück“ der Karte führt zur Seite darunter.
 * 2026-12-25 — `'now'`: a tap asked for it (the start card of a page module, `WorldStart.tsx`): on the stage before the first frame,
 * with the loading there — the module never shows the map running. `true` waits until the map's data is there (it loads in place).
 */
export const MapStartsFull = createContext<boolean | 'now'>(false);

/**
 * 2026-12-13 (Wybór nauki, `pages/parts/chooseViews.tsx`) — wer die Karte gleich als Spiel öffnet (`MapStartsFull`), erfährt hier,
 * dass sie verlassen wurde (×, Esc): dann geht es zur Seite zurück statt zur Karte im Baustein.
 */
export const MapFullLeave = createContext<(() => void) | null>(null);

/**
 * 2026-12-26 (owner: "if the world map is a part of something greater … there should be a button to return") — the words of the × that
 * always stands on the open map: where it leads ("Back to the workspace", "Back to the page"). `null`: only "Back".
 */
export const MapPartOf = createContext<string | null>(null);

/** 2026-12-27 — the map is the page itself (`pages/mapStart.ts` MapIsPage): no × on it, no "Leave the world", no "close"; Back leaves the page. */
export const MapStays = createContext(false);
