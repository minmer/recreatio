/**
 * 2026-12-22 — THE ONE STAGE IN THE BROWSER (documentation/cogita-workspaces/WORKBENCH-ORDER.md C.3–C.5; the pure rules in
 * `stageModel.ts`). There is exactly one stage in a document: one node at the end of `<body>` with one header, one Back and the
 * places in layers, the outermost at the bottom. Whoever shows a place (the world, a page module, a full-screen layer of today)
 * opens an ENTRY and puts its content into the entry's body — as a portal of its own React tree (its contexts stay), or by moving
 * its own node there (`FullFrame`, page modules: the same state, nothing is drawn anew).
 *
 * <code>
 *   layers    every open place keeps its layer (the map stays mounted under a tower, the bench under a detour); the shown one on
 *             top; those below rest invisible once the top one has fully come in — during a change the old picture stays under it
 *   ready     a new layer comes in only when it has a picture (content with a height, or `ready()`); until then the old picture
 *             stays: never an empty screen, never a spinner page
 *   motion    grows out of the touched thing (an element, a point, else the last touch) and shrinks back into it when left;
 *             `stageModel.changeOf` decides how long and how (reduced: a soft change; off: none); a tap skips it
 *   Back      one step in the history per place (`chat/backStep.ts`): ‹, Esc and the browser's Back are the same step — what
 *             was opened over the place (a panel, a level of the map) first, then the place, and only from the map out of the world
 *   header    one row for all: ‹, the place's name, below it small where it lies; the place's own slot (the bench's object
 *             header on a phone); what belongs to the learner (`own`: calculator, notebook, sound, how far) always at the same spot;
 *             the browser's own full screen (it is only allowed after a touch, C.7)
 * </code>
 * Without a DOM (checks in node) nothing opens; `entries()` stays empty.
 */

import { createElement } from 'react';
import './stage.css';
import { createRoot, type Root } from 'react-dom/client';

import { backOne, holdBackStep, stepsAbove } from '../../chat/backStep';
import { holdFullPage } from '../fullPage';
import { motionLevel } from '../motion';
import { keepPageStill, pageBack } from '../pageZoom';
import type { PlaceKind } from './placeTypes';
import { backStepOf, changeOf, growFrom, insetOf, READY_WAIT_MS, type ChangeStyle, type Rect, type TrailPlace } from './stageModel';

/** What an owner says about the place it opens. */
export interface StageSpec {
  readonly kind: PlaceKind;
  readonly name: string;
  /** Lasting, can be shared (a hash address of the app). */
  readonly address: string;
  /** The address of the place it lies in (null: the world itself). */
  readonly inside: string | null;
  /** The name of the place it lies in, when that place is not under it on the stage (opened by its own address). */
  readonly insideName?: string | null;
  /** The owner closes the place (after it has gone out): set its state so that it is no longer shown. */
  readonly onLeave: () => void;
  /** How the body is laid out: `page` scrolls with a margin (a part of a page, a dialog-like whole); `fill` gives the content the whole stage. */
  readonly look?: 'page' | 'fill';
  /** Extra classes of the layer (today's full-screen layers keep their own: `wk-fullframe`, …). */
  readonly cls?: string;
  /** The place says itself when its first picture is there (`ready()`), else the stage waits for content with a height. */
  readonly waitReady?: boolean;
  /** How far the learner is in this place, 0–1 (shown at the learner's own spot); null: nothing to show. */
  readonly progress?: number | null;
  /** Calm approach before growing (a laboratory, C.8 / L6; 2026-12-23 a story or lesson entered by touching its person) — the owner moves the camera meanwhile. */
  readonly approach?: boolean;
  /** Extra classes of the body (today's layers keep their CSS: `wk-fullframe-body`, …). */
  readonly bodyCls?: string;
  /** 2026-12-25 (owner: "we have a fade out, fade in to get to the story") — the place only fades in over what is under it and fades
   *  out again: it never grows out of the touched thing, no camera goes there first (a story's episode). */
  readonly fade?: boolean;
  /** 2026-12-25 (Cogita package 4) — out of this place is back to the page it was opened from (the way back in its address, `?z=`). */
  readonly leavesBack?: boolean;
  /**
   * 2026-12-27 (owner: a page with only one module has no "back to the page") — the place IS the page: nothing lies under it. No ‹, Esc does
   * nothing at its bottom, and the browser's Back goes on to where one was before the page.
   */
  readonly stays?: boolean;
  /** 2026-12-26 — opened from inside what the class is shown (`InClassOver`, `usePlace.tsx` says it): it lies over the lesson, the other places under it. */
  readonly inLesson?: boolean;
}

export interface StageEntry {
  readonly key: string;
  readonly spec: StageSpec;
  /** Where the owner puts its content. */
  readonly body: HTMLDivElement;
  /** The place's own slot in the header. */
  readonly slot: HTMLDivElement;
  readonly layer: HTMLDivElement;
  readonly ready: boolean;
  readonly leaving: boolean;
}

export interface EntryHandle {
  readonly key: string;
  readonly body: HTMLDivElement | null;
  readonly slot: HTMLDivElement | null;
  /** New words or settings for the same place (the name of the next question, the progress). */
  update(spec: Partial<StageSpec>): void;
  /** The first picture is there (with `waitReady`). */
  ready(): void;
  /** The owner closes it itself (it unmounts, it was left): gone at once — after a stage-led leave it has already gone out. */
  close(): void;
  /**
   * 2026-12-23 (STORY, C.3/C.6: "a slide fills the screen and gives way again") — THE PLACE GIVES WAY: it shrinks into `at` (the
   * person, a tower) and the place under it (the map) is seen and stays mounted, while the place itself stays mounted too (its state,
   * its Back step); `give(false, at)` grows it out of `at` again. In and out like any place (`changeOf`: STEP_MS, reduced soft, off
   * none); a tap ends the change. `done` when it has moved.
   */
  give?(away: boolean, at?: FromLike, done?: () => void): void;
}

type FromLike = Element | { readonly x: number; readonly y: number } | null | undefined;

interface Live {
  key: string;
  spec: StageSpec;
  body: HTMLDivElement;
  slot: HTMLDivElement;
  layer: HTMLDivElement;
  ready: boolean;
  leaving: boolean;
  gone: boolean;
  step: { readonly step: number; readonly release: () => void } | null;
  fromEl: Element | null;
  fromPt: { readonly x: number; readonly y: number } | null;
  anim: Animation | null;
  shownAt: number;
  /** 2026-12-23 (STORY) — the place has given way (`give`): the place under it shows. */
  away: boolean;
  /** 2026-12-24 (SCREEN §2) — so many holders ask for no header row while this place is on top (`holdBare`). */
  bare: number;
}

interface Frame {
  readonly host: HTMLDivElement;
  readonly root: HTMLDivElement;
  readonly head: HTMLDivElement;
  readonly chrome: HTMLDivElement;
  readonly slots: HTMLDivElement;
  readonly own: HTMLDivElement;
  readonly tools: HTMLDivElement;
  readonly places: HTMLDivElement;
  readonly dock: HTMLDivElement;
  readonly react: Root | null;
  release: (() => void) | null;
}

const S: { entries: Live[]; frame: Frame | null; version: number; touch: { x: number; y: number; at: number } | null; listening: boolean } = {
  entries: [], frame: null, version: 0, touch: null, listening: false
};
const listeners = new Set<() => void>();
/** How many frames the first place waits for the header's ‹ to take the focus (about two seconds). */
const FOCUS_TRIES = 120;
let made = 0;
let snapshot: readonly StageEntry[] = [];

/** Places with a zoom of their own: two fingers belong to their picture, never to the page (`ui/pageZoom.ts`; the fingers: stage.css). */
const OWN_ZOOM: ReadonlySet<string> = new Set<PlaceKind>(['map', 'tower', 'lab']);

function changed(): void {
  S.version += 1;
  snapshot = S.entries.filter((e) => !e.gone).map((e) => ({ key: e.key, spec: e.spec, body: e.body, slot: e.slot, layer: e.layer, ready: e.ready, leaving: e.leaving }));
  const f = S.frame;
  if (f !== null) {
    const shown = S.entries.filter((e) => !e.gone && e.ready);
    f.root.dataset.stageDepth = String(shown.length);
    const place = shown[shown.length - 1]?.spec.kind ?? '';
    /* A page zoomed before (or in a story) comes back to its size: else the buttons at the margins would lie outside the window. */
    if (place !== f.root.dataset.stagePlace && OWN_ZOOM.has(place)) pageBack();
    f.root.dataset.stagePlace = place;
    /* Laid out (invisible) while the first place prepares its picture: it can be measured; the page stays visible meanwhile. */
    f.root.toggleAttribute('hidden', !S.entries.some((e) => !e.gone));
    f.root.dataset.stageShown = shown.length === 0 ? '0' : '1';
    const top = topLive();
    for (const e of S.entries) e.slot.hidden = e !== top;
    /* 2026-12-24 (SCREEN §2) — a place on top that asked for no header row: the row is hidden, its name stays for screen readers */
    f.root.toggleAttribute('data-stage-bare', (top?.bare ?? 0) > 0);
  }
  for (const l of listeners) l();
}

export function subscribeStage(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** The open places, outermost first (for React: a stable array per change). */
export function stageEntries(): readonly StageEntry[] {
  return snapshot;
}

export function stageVersion(): number {
  return S.version;
}

/** Is there a stage (a place shown full screen) now? */
export function stageOpen(): boolean {
  return S.entries.some((e) => !e.gone && e.ready);
}

/** How many stages there are in the document (the proof that there is never more than one). */
export function stagesInDocument(): number {
  return typeof document === 'undefined' ? 0 : document.querySelectorAll('[data-stage-root]').length;
}

/** The learner's own spot in the header (W15: calculator, notebook, sound, progress — always at the same place); null without a stage. */
export function stageOwnSlot(): HTMLDivElement | null {
  return S.frame?.own ?? null;
}

/** W15 — what belongs to the learner and needs room (the calculator's strip): the same spot below every place, the places shrink above it; null without a stage. */
export function stageDockSlot(): HTMLDivElement | null {
  return S.frame?.dock ?? null;
}

/** The trail for the header and the checks. */
export function stageTrail(): TrailPlace[] {
  return S.entries.filter((e) => !e.gone).map((e) => ({ key: e.key, kind: e.spec.kind, name: e.spec.name, address: e.spec.address, inside: e.spec.inside, panels: e.step === null ? [] : Array.from({ length: stepsAbove(e.step.step) }, (_, i) => `h${i}`) }));
}

function topLive(): Live | undefined {
  for (let i = S.entries.length - 1; i >= 0; i -= 1) { const e = S.entries[i]!; if (!e.gone) return e; }
  return undefined;
}

const canDom = (): boolean => typeof document !== 'undefined' && typeof window !== 'undefined';

/* -- The frame ---------------------------------------------------------------------------------------------------------------- */

function makeFrame(): Frame {
  const host = document.createElement('div');
  host.className = 'wk-root wk-portal wk-stage-host';
  const root = document.createElement('div');
  root.className = 'wk-full wk-stage';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'wk-stage-name');
  root.dataset.stageRoot = '';
  root.hidden = true;
  const head = document.createElement('div');
  head.className = 'wk-full-head wk-stage-head';
  head.dataset.stageHead = '';
  const chrome = document.createElement('div');
  chrome.className = 'wk-stage-chrome';
  const slots = document.createElement('div');
  slots.className = 'wk-stage-slots';
  slots.dataset.stageSlots = '';
  const own = document.createElement('div');
  own.className = 'wk-stage-own';
  own.dataset.stageOwn = '';
  const tools = document.createElement('div');
  tools.className = 'wk-stage-tools';
  head.append(chrome, slots, own, tools);
  const places = document.createElement('div');
  places.className = 'wk-stage-places';
  places.dataset.stagePlaces = '';
  const dock = document.createElement('div');
  dock.className = 'wk-stage-dock';
  dock.dataset.stageDock = '';
  root.append(head, places, dock);
  host.append(root);
  document.body.appendChild(host);
  /* A tap skips a change that is moving (C.5.4: every tap skips it). */
  root.addEventListener('pointerdown', () => { for (const e of S.entries) if (e.anim !== null && e.anim.playState === 'running') e.anim.finish(); }, true);
  keepPageStill(root, () => OWN_ZOOM.has(root.dataset.stagePlace ?? ''));
  let react: Root | null = null;
  try {
    react = createRoot(chrome);
    void import('./StageChrome').then((m) => { /* Closed again before this part arrived. */ if (S.frame?.root === root) react?.render(createElement(m.StageChrome, { tools })); }, () => undefined);
  } catch { react = null; }
  return { host, root, head, chrome, slots, own, tools, places, dock, react, release: null };
}

function dropFrame(): void {
  const f = S.frame;
  if (f === null) return;
  S.frame = null;
  f.release?.();
  document.documentElement.classList.remove('wk-fullframe-locked', 'wk-stage-open');
  const react = f.react;
  /* Unmount after this task (React does not like an unmount inside a render of another root). */
  window.setTimeout(() => { react?.unmount(); f.host.remove(); }, 0);
}

function listen(): void {
  if (S.listening || !canDom()) return;
  S.listening = true;
  /* The last touch: a place opened without an element grows out of the point that was touched just before (the button, the tower). */
  window.addEventListener('pointerdown', (e) => { S.touch = { x: e.clientX, y: e.clientY, at: Date.now() }; }, true);
  /* Esc: one step outwards — only when nothing inside used it (a panel, a field, a dialog over the stage). */
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !stageOpen() || document.fullscreenElement != null) return;
    const el = e.target instanceof Element ? e.target : null;
    if (el !== null && el.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]:not([data-stage-root])') !== null) return;
    if (document.querySelector('.wk-modal-back') !== null) return;
    window.setTimeout(() => { if (!e.defaultPrevented) stageBack(); }, 0);
  });
}

/* -- Opening and leaving ------------------------------------------------------------------------------------------------------ */

const rectOf = (el: Element | null): Rect | null => {
  if (el === null || !el.isConnected) return null;
  const r = el.getBoundingClientRect();
  return r.width === 0 && r.height === 0 ? null : { x: r.left, y: r.top, w: r.width, h: r.height };
};

function stageRect(): Rect {
  const r = S.frame?.places.getBoundingClientRect();
  return r === undefined || r.width === 0 ? { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight } : { x: r.left, y: r.top, w: r.width, h: r.height };
}

function fromBox(e: Live): Rect | null {
  const r = rectOf(e.fromEl) ?? (e.fromPt === null ? null : { x: e.fromPt.x - 22, y: e.fromPt.y - 22, w: 44, h: 44 });
  return growFrom(r, stageRect());
}

function clipOf(box: Rect | null): string {
  if (box === null) return 'inset(0px)';
  const [t, r, b, l] = insetOf(box, stageRect());
  return `inset(${t}px ${r}px ${b}px ${l}px round 12px)`;
}

function play(e: Live, dir: 'in' | 'out', style: ChangeStyle, ms: number, delay: number, done: () => void): void {
  e.anim?.cancel();
  e.anim = null;
  const layer = e.layer;
  if (style === 'none' || ms <= 0 || typeof layer.animate !== 'function') { done(); return; }
  const box = style === 'grow' || style === 'approach' ? fromBox(e) : null;
  const frames: Keyframe[] = box !== null
    ? [{ clipPath: clipOf(box), opacity: 0.4 }, { clipPath: 'inset(0px round 0px)', opacity: 1 }]
    : [{ opacity: 0 }, { opacity: 1 }];
  layer.dataset.stageMoving = dir;
  const anim = layer.animate(dir === 'in' ? frames : [...frames].reverse(), { duration: style === 'approach' ? ms - delay : ms, delay, easing: dir === 'in' ? 'cubic-bezier(0.2, 0.8, 0.2, 1)' : 'cubic-bezier(0.4, 0, 0.8, 0.4)', fill: 'both' });
  e.anim = anim;
  const end = () => { if (e.anim === anim) e.anim = null; delete layer.dataset.stageMoving; done(); };
  anim.onfinish = () => { end(); if (dir === 'in') anim.cancel(); };
  anim.oncancel = () => { if (e.anim === anim) end(); };
}

/** Wait for the first picture of a new layer; the old picture stays meanwhile (never an empty screen). */
function whenReady(e: Live): void {
  const t0 = performance.now();
  const look = () => {
    if (e.gone || e.ready) return;
    const has = e.body.childElementCount > 0 && e.body.scrollHeight > 0 && (e.body.firstElementChild?.getBoundingClientRect().height ?? 0) > 0;
    if ((!e.spec.waitReady && has) || performance.now() - t0 > READY_WAIT_MS) { show(e); return; }
    window.requestAnimationFrame(look);
  };
  window.requestAnimationFrame(look);
}

/** Whether the place grows out of (and shrinks back into) the thing it was opened from; a fading place never does. */
const grows = (e: Live): boolean => e.spec.fade !== true && (e.fromEl !== null || e.fromPt !== null);

function show(e: Live): void {
  if (e.gone || e.ready) return;
  e.ready = true;
  e.shownAt = Date.now();
  e.layer.dataset.ready = '1';
  const f = S.frame;
  if (f !== null && f.release === null) {
    /* The first place: the app behind it steps back (`fullPage.ts`), the page under the stage stops scrolling. */
    f.release = holdFullPage();
    document.documentElement.classList.add('wk-fullframe-locked', 'wk-stage-open');
  }
  const first = S.entries.filter((x) => !x.gone && x.ready).length === 1;
  const ch = changeOf('enter', motionLevel(), e.spec.kind, { from: grows(e), labApproach: e.spec.approach === true ? 'approach' : 'soft', camera: e.spec.approach === true && e.spec.fade !== true });
  const style: ChangeStyle = e.spec.kind === 'lab' && e.spec.approach !== true && ch.style === 'approach' ? 'fade' : ch.style;
  rest(e, false);
  changed();
  if (first && f !== null) focusBack(f, 0);
  play(e, 'in', style, ch.ms, style === 'approach' ? ch.ms - 380 : 0, () => rest(e, true));
}

/**
 * The first place: the focus goes to ‹ (a keyboard leaves at once). The header comes from its own lazily loaded root, so ‹ may stand a
 * few frames later; the focus is taken only while it is still outside the stage (a field the place focused itself keeps it).
 */
function focusBack(f: Frame, tries: number): void {
  if (S.frame !== f) return;
  const at = document.activeElement;
  if (at !== null && at !== document.body && f.root.contains(at)) return;
  /* a place without the header row (`holdBare`) takes the focus itself */
  if (f.root.hasAttribute('data-stage-bare')) return;
  const back = f.root.querySelector<HTMLButtonElement>('[data-stage-back]');
  if (back !== null) { back.focus({ preventScroll: true }); return; }
  if (tries < FOCUS_TRIES) window.requestAnimationFrame(() => focusBack(f, tries + 1));
}

/** The layers under the shown one rest (invisible, inert) once it has fully come in; during a change they stay visible. */
function rest(top: Live, settled: boolean): void {
  const live = S.entries.filter((x) => !x.gone && x.ready);
  const i = live.indexOf(top);
  /* 2026-12-23 (STORY) — a place that has given way lets the one right under it be seen (still inert: a tap skips, it does not act). */
  const seenUnder = live[live.length - 1]?.away === true ? live.length - 2 : -1;
  live.forEach((x, k) => {
    const under = k < live.length - 1;
    x.layer.toggleAttribute('inert', under);
    x.layer.setAttribute('aria-hidden', under && k !== seenUnder ? 'true' : 'false');
    x.layer.dataset.under = under ? (k === seenUnder ? 'show' : settled && k <= i ? 'rest' : 'show') : '';
  });
}

/** 2026-12-23 (STORY) — the place gives way into `at` (or grows out of it again); see `EntryHandle.give`. */
function giveWay(e: Live, away: boolean, at: FromLike, done?: () => void): void {
  if (e.gone || e.leaving) { done?.(); return; }
  const pt = at instanceof Element ? null : at ?? null;
  e.fromEl = at instanceof Element ? at : e.fromEl;
  e.fromPt = at instanceof Element ? e.fromPt : pt ?? e.fromPt;
  if (away === e.away) { done?.(); return; }
  const ch = changeOf(away ? 'leave' : 'enter', motionLevel(), e.spec.kind, { from: at != null && e.spec.fade !== true });
  const style: ChangeStyle = ch.style === 'approach' ? 'grow' : ch.style;
  if (away) {
    e.away = true;
    play(e, 'out', style, ch.ms, 0, () => { e.layer.dataset.stageAway = ''; rest(e, true); changed(); done?.(); });
    return;
  }
  e.away = false;
  delete e.layer.dataset.stageAway;
  rest(e, false);
  changed();
  if (!e.ready) { done?.(); return; }
  play(e, 'in', style, ch.ms, 0, () => { rest(e, true); done?.(); });
}

/** Open a place on the stage. `from`: the touched thing (an element or a point); without it the last touch, if it was just now. */
export function openEntry(spec: StageSpec, from?: FromLike): EntryHandle {
  if (!canDom()) return { key: '', body: null, slot: null, update: () => undefined, ready: () => undefined, close: () => undefined };
  listen();
  if (S.frame === null) S.frame = makeFrame();
  const f = S.frame;
  const key = `p${++made}`;
  const layer = document.createElement('div');
  layer.className = `wk-stage-layer is-${spec.kind}${spec.look === 'page' ? ' is-page' : ' is-fill'}${spec.cls === undefined ? '' : ` ${spec.cls}`}`;
  layer.dataset.stageLayer = key;
  layer.dataset.placeKind = spec.kind;
  layer.dataset.placeAddress = spec.address;
  layer.dataset.ready = '0';
  const body = document.createElement('div');
  body.className = `${spec.look === 'page' ? 'wk-stage-body wk-full-body' : 'wk-stage-body'}${spec.bodyCls === undefined ? '' : ` ${spec.bodyCls}`}`;
  body.dataset.stageBody = key;
  layer.appendChild(body);
  f.places.appendChild(layer);
  const slot = document.createElement('div');
  slot.className = 'wk-stage-slot';
  slot.dataset.stageSlot = key;
  slot.hidden = true;
  f.slots.appendChild(slot);
  const touch = S.touch !== null && Date.now() - S.touch.at < 1500 ? { x: S.touch.x, y: S.touch.y } : null;
  const e: Live = {
    key, spec, body, slot, layer, ready: false, leaving: false, gone: false, step: null,
    fromEl: from instanceof Element ? from : null, fromPt: from instanceof Element ? null : from ?? touch, anim: null, shownAt: 0, away: false, bare: 0
  };
  S.entries.push(e);
  /* One step in the history per place: the browser's Back leaves it (the same as ‹ and Esc). */
  e.step = holdBackStep(() => { e.step = null; if (e.spec.stays === true) window.history.back(); else leave(e); });
  changed();
  whenReady(e);
  return {
    key, body, slot,
    update: (more) => { e.spec = { ...e.spec, ...more }; layer.dataset.placeAddress = e.spec.address; changed(); },
    ready: () => show(e),
    close: () => remove(e),
    give: (away, at, done) => giveWay(e, away, at, done)
  };
}

/*
  2026-12-23 (STORY) — AFTER THE STAGE'S STEP BACK. A place that its owner closes takes its step out of the history (`release`: the
  history goes back a moment later, `chat/backStep.ts`). What opens a level in that moment (the map's panel where her story ended, a
  level of the map) would lay its own step on top, and the late step back would take THAT one: the panel closes again, the map goes up
  a level and the camera with it. `afterStageBack` runs its function once the history is back (its popstate; at most BACK_WAIT_MS).
*/
const BACK_WAIT_MS = 600;
let backing = 0;
let afterBack: (() => void)[] = [];

/** The step of the history one stands on, when an open place (or a level in it) laid it. */
export const stepNow = (): number | undefined => {
  const s = (window.history.state as { chStep?: unknown } | null)?.chStep;
  return typeof s === 'number' ? s : undefined;
};

/** Take the place's step out of the history; when that goes back in the history (it stood on it), wait for it. */
function releaseStep(e: Live): void {
  const s = e.step;
  if (s === null) return;
  e.step = null;
  const here = typeof window === 'undefined' ? undefined : stepNow();
  s.release();
  if (here === undefined || here < s.step) return;
  backing += 1;
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    window.removeEventListener('popstate', end);
    window.clearTimeout(id);
    backing = Math.max(0, backing - 1);
    if (backing > 0) return;
    const list = afterBack;
    afterBack = [];
    for (const f of list) f();
  };
  const id = window.setTimeout(end, BACK_WAIT_MS);
  window.addEventListener('popstate', end);
}

/** Run `f` once the history is back from the places that just closed (at once when none is on its way). */
export function afterStageBack(f: () => void): void {
  if (backing === 0) { f(); return; }
  afterBack.push(f);
}

/** Gone at once (the owner closed it, or it has gone out). */
function remove(e: Live): void {
  if (e.gone) return;
  e.gone = true;
  e.anim?.cancel();
  releaseStep(e);
  e.layer.remove();
  e.slot.remove();
  S.entries = S.entries.filter((x) => x !== e);
  const top = topLive();
  if (top !== undefined) {
    if (!top.ready) whenReady(top);
    rest(top, true);
    changed();
    return;
  }
  changed();
  dropFrame();
}

/** Go out of a place: it shrinks back into the thing it grew out of (the place under it shows itself again), then its owner closes it. */
function leave(e: Live): void {
  if (e.gone || e.leaving) return;
  e.leaving = true;
  releaseStep(e);
  /* The place under it shows itself again, under the one going out. */
  const live = S.entries.filter((x) => !x.gone && x.ready && x !== e);
  for (const x of live) { if (x === live[live.length - 1]) { x.layer.removeAttribute('inert'); x.layer.setAttribute('aria-hidden', 'false'); x.layer.dataset.under = ''; } }
  changed();
  const ch = changeOf('leave', motionLevel(), e.spec.kind, { from: grows(e) });
  const finish = () => { const close = e.spec.onLeave; remove(e); close(); };
  if (!e.ready) { finish(); return; }
  play(e, 'out', ch.style === 'approach' ? 'grow' : ch.style, ch.ms, 0, finish);
}

/** ‹, Esc, the browser's Back: one step outwards in the world (`stageModel.backStepOf`). */
export function stageBack(): void {
  const trail = stageTrail();
  const step = backStepOf(trail);
  if (step.do === 'none') return;
  if (step.do === 'panel') { backOne(); return; }
  const e = S.entries.find((x) => x.key === step.key);
  if (e !== undefined && e.spec.stays !== true) leave(e);
}

/** Leave a given place (its owner ended it: the questions are done, the story is over). */
export function leaveEntry(key: string): void {
  const e = S.entries.find((x) => x.key === key);
  if (e !== undefined) leave(e);
}

/** The browser's own full screen (C.7: only after a touch, so it stays a button). */
/**
 * 2026-12-24 (SCREEN §2) — A PLACE WITHOUT THE HEADER ROW: what lies inside a place (`el`, e.g. the laboratory's bench, which has its
 * own way out and its own full screen in its task panel) asks the stage to hide the row while that place is on top. The name stays for
 * screen readers (`wk-stage-name`), the device's Back and Esc still step out. The returned function gives the row back. Nothing happens
 * outside a stage.
 */
export function holdBare(el: Element | null): () => void {
  const layer = el?.closest('[data-stage-layer]') ?? null;
  const e = layer === null ? undefined : S.entries.find((x) => x.layer === layer && !x.gone);
  if (e === undefined) return () => undefined;
  e.bare += 1;
  changed();
  let done = false;
  return () => { if (done) return; done = true; e.bare = Math.max(0, e.bare - 1); changed(); };
}

export function canBrowserFull(): boolean {
  return canDom() && typeof document.documentElement.requestFullscreen === 'function';
}

export function toggleBrowserFull(): void {
  if (!canBrowserFull()) return;
  if (document.fullscreenElement != null) void document.exitFullscreen().catch(() => undefined);
  else void document.documentElement.requestFullscreen().catch(() => undefined);
}

/* The last touch is known from the start (the first place grows out of it too). */
if (canDom()) listen();
