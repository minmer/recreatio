/**
 * 2026-12-22 — PLACES IN REACT (WORKBENCH-ORDER.md C.4): how a component shows a place on the one stage (`stageStore.ts`).
 *
 * <code>
 *   useStagePlace(spec, from)   open while `spec` is given; the entry's body is where the content goes (a portal of the owner's own
 *                               tree: its contexts stay); closed when `spec` is null or the owner unmounts
 *   <StagePlace>                the same as a component: children on the stage while open, else (with `inline`) in their place
 *   usePlaceHost()              inside a place: the host of C.4 — the size of the CONTAINER (never of the window), enter / leave /
 *                               detour, the trail, the mode (stage or module) and the motion setting
 *   addresses                   whoever can open places by address (the world: towers, paths, stories, laboratories) registers an
 *                               opener; `stageEnter(address)` / `stageDetour(address)` find it — else the address is the app's own
 *                               route (opened by its address, full screen at once)
 * </code>
 */

import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

import { InClassOver, InFullFrame } from './inStage';
import { useMotion } from '../motion';
import type { PlaceHost, PlaceKind, PlaceResult, WorldPoint } from './placeTypes';
import { leaveEntry, openEntry, stageBack, stageDockSlot, stageEntries, stageOwnSlot, subscribeStage, type EntryHandle, type StageSpec } from './stageStore';

type FromLike = Element | WorldPoint | null | undefined;

/** Open a place while `spec` is given. Returns the entry (its body and slot) once it exists. */
export function useStagePlace(spec: StageSpec | null, from?: FromLike): EntryHandle | null {
  const [handle, setHandle] = useState<EntryHandle | null>(null);
  const specRef = useRef(spec);
  specRef.current = spec;
  const fromRef = useRef(from);
  fromRef.current = from;
  const open = spec !== null;
  const inLesson = useContext(InClassOver);
  useLayoutEffect(() => {
    if (!open) return undefined;
    const first = specRef.current!;
    const h = openEntry({ ...first, ...(inLesson ? { inLesson } : {}), onLeave: () => specRef.current?.onLeave() }, fromRef.current);
    setHandle(h);
    return () => { h.close(); setHandle((x) => (x === h ? null : x)); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  /* New words for the same place (the next question's name, the progress) — never a new place. */
  const name = spec?.name, kind = spec?.kind, address = spec?.address, progress = spec?.progress, insideName = spec?.insideName, inside = spec?.inside;
  useEffect(() => {
    if (handle === null || specRef.current === null) return;
    const s = specRef.current;
    handle.update({ name: s.name, kind: s.kind, address: s.address, progress: s.progress ?? null, insideName: s.insideName ?? null, inside: s.inside });
  }, [handle, name, kind, address, progress, insideName, inside]);
  return handle;
}

export interface StagePlaceProps {
  readonly spec: StageSpec | null;
  readonly from?: FromLike;
  readonly children: ReactNode;
  /** While closed, the children stand in their place (a page module that is live); else nothing. */
  readonly inline?: boolean;
}

/** Children on the stage while `spec` is given (with a host of C.4 around them). */
export function StagePlace({ spec, from, children, inline = false }: StagePlaceProps) {
  const handle = useStagePlace(spec, from);
  if (spec === null || handle === null || handle.body === null) return inline ? <>{children}</> : null;
  return createPortal(<PlaceHostFor body={handle.body} entry={handle.key} kind={spec.kind}>{children}</PlaceHostFor>, handle.body);
}

/* -- The host of a place (C.4) -------------------------------------------------------------------------------------------------- */

const HostCtx = createContext<PlaceHost | null>(null);

/** Inside a place: its host. Outside any place: null. */
export function usePlaceHost(): PlaceHost | null {
  return useContext(HostCtx);
}

/** The size of a container (never of the window). */
export function useBoxSize(ref: RefObject<HTMLElement | null> | HTMLElement | null): { readonly width: number; readonly height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });
  /* A ref is filled only after the first render: the element is read after every render (and kept while it stays the same). */
  const [el, setEl] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const now = ref !== null && 'current' in ref ? ref.current : ref;
    if (now !== el) setEl(now);
  });
  useLayoutEffect(() => {
    if (el === null || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => { const r = el.getBoundingClientRect(); setSize((s) => (Math.round(r.width) === s.width && Math.round(r.height) === s.height ? s : { width: Math.round(r.width), height: Math.round(r.height) })); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return size;
}

/** A host for content on the stage: the size of the entry's body, leave = this entry goes out. */
function PlaceHostFor({ body, entry, kind, children }: { body: HTMLElement; entry: string; kind: PlaceKind; children: ReactNode }) {
  const size = useBoxSize(body);
  const motion = useMotion();
  const trail = useStageTrail();
  const host = useMemo((): PlaceHost => ({
    size, mode: 'stage', motion, trail,
    enter: (address, from) => { stageEnter(address, from); },
    leave: (_result?: PlaceResult) => { leaveEntry(entry); },
    detour: (address) => { stageDetour(address); }
  }), [size, motion, trail, entry]);
  void kind;
  return <InFullFrame.Provider value><HostCtx.Provider value={host}>{children}</HostCtx.Provider></InFullFrame.Provider>;
}

/** A host for content shown by its own owner (a page module, the world's map): given explicitly. */
export function PlaceHostScope({ host, children }: { host: PlaceHost; children: ReactNode }) {
  return <HostCtx.Provider value={host}>{children}</HostCtx.Provider>;
}

/** The trail of the stage for React (outermost first). */
export function useStageTrail(): PlaceHost['trail'] {
  const entries = useSyncExternalStore(subscribeStage, stageEntries, stageEntries);
  return useMemo(() => entries.map((e) => ({ kind: e.spec.kind, name: e.spec.name, address: e.spec.address })), [entries]);
}

/** Is a stage open now (for React)? */
export function useStageOpen(): boolean {
  const entries = useSyncExternalStore(subscribeStage, stageEntries, stageEntries);
  return entries.some((e) => e.ready);
}

/**
 * W15 — WHAT BELONGS TO THE LEARNER goes along, always in the same spot: the right end of the stage's header (the calculator, the
 * notebook, the sound). Rendered there while a stage is open; else nothing (the owner shows it in its page as before).
 */
export function StageOwn({ children }: { children: ReactNode }) {
  const entries = useSyncExternalStore(subscribeStage, stageEntries, stageEntries);
  const slot = entries.length > 0 ? stageOwnSlot() : null;
  return slot === null ? null : createPortal(children, slot);
}

/**
 * W15 — what belongs to the learner AND NEEDS ROOM (the calculator's strip) stands below every place of the stage, always there: the
 * places shrink above it, so it covers nothing; at most half of the height. Rendered there while a stage is open; else nothing.
 */
export function StageDock({ children }: { children: ReactNode }) {
  const entries = useSyncExternalStore(subscribeStage, stageEntries, stageEntries);
  const slot = entries.length > 0 ? stageDockSlot() : null;
  return slot === null ? null : createPortal(children, slot);
}

/**
 * 2026-12-23 (STORY, W15, C.5.6) — WHAT BELONGS TO THE LEARNER GOES WITH HIM: inside a place of the stage (`InFullFrame`) its children
 * stand in the stage's own row at the bottom (the same spot in every place: the sound of a story, how far he is); elsewhere where they are.
 */
export function StageDockOr({ children }: { children: ReactNode }) {
  const inPlace = useContext(InFullFrame);
  const entries = useSyncExternalStore(subscribeStage, stageEntries, stageEntries);
  const slot = inPlace && entries.length > 0 ? stageDockSlot() : null;
  return slot === null ? <>{children}</> : createPortal(<div className="wk-stage-far" data-stage-mine="">{children}</div>, slot);
}

/* -- Addresses ------------------------------------------------------------------------------------------------------------------ */

/** Opens the place of an address on the stage (returns false when it is not its address). */
export type PlaceOpener = (address: string, from: FromLike, how: 'enter' | 'detour') => boolean;

const openers: PlaceOpener[] = [];

/** Whoever can show places by address registers here while mounted (the world: its towers, paths, stories, laboratories). */
export function useRegisterPlaces(opener: PlaceOpener | null): void {
  const ref = useRef(opener);
  ref.current = opener;
  const on = opener !== null;
  useEffect(() => {
    if (!on) return undefined;
    const f: PlaceOpener = (a, from, how) => ref.current?.(a, from, how) ?? false;
    openers.unshift(f);
    return () => { const i = openers.indexOf(f); if (i >= 0) openers.splice(i, 1); };
  }, [on]);
}

function openByAddress(address: string, from: FromLike, how: 'enter' | 'detour'): void {
  for (const o of openers) if (o(address, from, how)) return;
  /* Nobody here shows it: the address is the app's own route — opened by its address, it is full screen at once. */
  if (typeof window !== 'undefined' && address.startsWith('#')) window.location.hash = address.slice(1);
}

/** Go into a place by its address, growing from the touched thing. */
export function stageEnter(address: string, from?: FromLike): void {
  openByAddress(address, from, 'enter');
}

/**
 * Go somewhere and come back exactly here (C.5.7): the place shown now stays mounted under the detour (the bench as it was, the
 * tool still in the hand); ‹ brings it back.
 */
export function stageDetour(address: string, from?: FromLike): void {
  openByAddress(address, from, 'detour');
}

/** What everything inside the stage can do (`useStage()`). */
export function useStage(): { readonly open: boolean; readonly trail: PlaceHost['trail']; readonly back: () => void; readonly enter: (address: string, from?: FromLike) => void; readonly detour: (address: string, from?: FromLike) => void } {
  const open = useStageOpen();
  const trail = useStageTrail();
  return { open, trail, back: stageBack, enter: stageEnter, detour: stageDetour };
}
