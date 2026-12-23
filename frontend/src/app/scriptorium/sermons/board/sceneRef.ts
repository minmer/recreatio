/**
 * A SCENE BY REFERENCE (2026-12-23) — a page module „Animacja", a slide's drawing or a show step of a Cogita flow may name a
 * generated board instead of carrying a drawing; it is made when shown, from the texts as they are now (never stored).
 *
 * <code>
 *   { "scene": { "sermon": "@kazanie-2026-06-07" } }                 a sermon's board (its text id, or "@" + its lasting key)
 *   { "scene": { "structure": "@rekolekcje-2026" } }                 a structure's board (the project)
 *   "library"   the Scriptorium library to read it from (a page names it; inside the Scriptorium the open library is used)
 *   "ways"      ["plan", "d1"] — the ways drawn (at most two: A and B); "plan", "article", "d1" … (deliveries in order), "own_…"
 *   "play"      a way played as steps (◀ ▶ under the board, the camera flies station to station)
 *   "notes"     "open" | "all" — the notes „Do poprawki" beside their points — public notes only (a reference never shows private ones)
 * </code>
 * Readers see what their access to that library lets them read; a text they cannot read shows a short notice, never an error.
 * Pure reading here; `SceneRefView` draws it (written with `createElement`, so this stays one file next to `boardScene.ts`).
 */

import { createContext, createElement, useContext, useMemo, type ReactElement } from 'react';

import { t } from '../../../core/i18n';
import { isObject } from '../../../core/jsonKit';
import { usePageLibrary } from '../../../library/libraryOpen';
import type { LibEntry, Lookup } from '../../../library/libraryKinds';
import { LiveDrawing } from '../../../pages/motion/LiveDrawing';
import { readWork, type WorkLook } from '../../work/workModel';
import { sermonScene, structureScene, type BoardScene } from './boardScene';

export interface SceneRef {
  readonly kind: 'sermon' | 'structure';
  /** A text (or project) id, or `@key`. */
  readonly ref: string;
  readonly library: string | null;
  readonly ways: readonly string[] | null;
  readonly play: string | null;
  readonly notes: 'none' | 'open' | 'all';
}

const word = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const WAY = /^[\p{L}_][\p{L}\p{N}_-]{0,31}$/u;

/** A reference from a document (`{ "scene": {…} }`, or the inner object) — `null`: not one. */
export function readSceneRef(value: unknown): SceneRef | null {
  if (!isObject(value)) return null;
  const s = isObject(value.scene) ? value.scene : value;
  const sermon = word(s.sermon, 200);
  const structure = word(s.structure, 200);
  if (sermon === '' && structure === '') return null;
  const ways = Array.isArray(s.ways) ? s.ways.map((w) => word(w, 32)).filter((w) => WAY.test(w)).slice(0, 2) : null;
  const play = word(s.play, 32);
  return {
    kind: sermon !== '' ? 'sermon' : 'structure', ref: sermon !== '' ? sermon : structure,
    library: word(s.library, 80) || null, ways, play: WAY.test(play) ? play : null,
    notes: s.notes === 'open' || s.notes === 'all' ? s.notes : 'none'
  };
}

/** The reference in a drawing's JSON text — `null`: none (or not JSON). */
export function sceneRefOfText(text: string): SceneRef | null {
  try {
    const value = JSON.parse(text) as unknown;
    return isObject(value) && isObject(value.scene) ? readSceneRef(value) : null;
  } catch {
    return null;
  }
}

/** The entry a reference names: by id, or by its lasting key (`@key`). */
export function entryOfRef(ref: string, look: Lookup): LibEntry | undefined {
  return ref.startsWith('@') ? look.byKey(ref.slice(1)) : look.get(ref) ?? look.byKey(ref);
}

/** The board a reference names, made from what this library holds — `null`: not here (or not readable). */
export function sceneOfRef(spec: SceneRef, look: Lookup & Partial<WorkLook>): BoardScene | null {
  const entry = entryOfRef(spec.ref, look);
  if (entry === undefined) return null;
  if (spec.kind === 'sermon') return entry.kind === 'text' ? sermonScene(entry, look, { notes: spec.notes }) : null;
  if (typeof look.all !== 'function') return null;
  return structureScene(readWork(entry, look as Lookup & WorkLook), look);
}

/** Where a board by reference finds its texts when the reference names no library (the Scriptorium gives its open store). */
export const SceneRefLook = createContext<(Lookup & Partial<WorkLook>) | null>(null);

/**
 * A board by reference, drawn: the generated scene, readers can zoom, pan, tap; a way may be played. `value` is the document
 * (`{ "scene": {…} }` or the inner object). Load it lazily (`later(() => import('…/sceneRef').then((m) => m.SceneRefView))`):
 * it brings the sermon model and the scene engine.
 */
export function SceneRefView({ value, still = false }: { readonly value: unknown; readonly still?: boolean }): ReactElement {
  const spec = useMemo(() => readSceneRef(value) ?? { kind: 'sermon' as const, ref: '', library: null, ways: null, play: null, notes: 'none' as const }, [JSON.stringify(value ?? null)]); // eslint-disable-line react-hooks/exhaustive-deps
  const given = useContext(SceneRefLook);
  const page = usePageLibrary(given !== null ? null : spec.library);
  const look = given ?? page.store;
  const key = JSON.stringify(spec);
  const scene = useMemo(() => (look === null || spec.ref === '' ? null : sceneOfRef(spec, look)), [look, page.revision, key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (scene === null) {
    const waiting = given === null && spec.library !== null && page.state === 'loading';
    return createElement('p', { className: 'wk-note', role: 'status' }, t(waiting ? 'sceneBoard.ref.loading' : spec.library === null && given === null ? 'sceneBoard.ref.noLibrary' : 'sceneBoard.ref.missing'));
  }
  return createElement(LiveDrawing, {
    drawing: scene.drawing, identity: scene.identity, still, locked: true, roam: true, bare: spec.play === null,
    ways: spec.ways, play: spec.play
  });
}
