/**
 * 2026-12-22 — THE HAND (order §6.3, ledger T4–T6): which tool is in the hand, pure. At any moment one tool or none.
 *
 *   take       a tool into the hand (from a category's tray, from "recently used", from the search). The category remembers it as
 *              its LAST tool, however deep it lies; the tool held before becomes the PREVIOUS one.
 *   swap       ⇄ (key X): the last two tools change places.
 *   drop       × (or Esc): nothing in the hand; the dropped tool stays the previous one, so ⇄ brings it back.
 *   used       after a tool ran: it stands first in "recently used".
 *   pending    an action that is running (a choice is asked, the second end of a connection is awaited).
 *   escape     Esc works outwards ONE step at a time: running action → tool → selection → panel.
 *
 * A tool is named by its lasting name (`"@kit#id"`), an entry the bench fills in itself (`each`, `new`) by the entry's own name and
 * the value it is bound to (`bound`: the group, the link kind, the stock item). The hand knows no tool and no category: only names.
 */

import type { Address } from './benchTypes';

/** A tool in the hand: its name, the category it was taken from, and the choices it is bound to (an entry of `each`). */
export interface Held {
  readonly tool: string;
  readonly category: string;
  readonly bound: Readonly<Record<string, string>> | null;
}

/** An action that is running: the choices still to make, or the second thing still to touch. */
export interface Pending {
  readonly held: Held;
  /** The touched thing(s): `a` of the tool. */
  readonly a: readonly Address[];
  /** `ask`: a choice is open (the index of the ask); `second`: the second thing is awaited (`with`). */
  readonly wait: 'ask' | 'second';
  readonly ask: number;
  readonly b: readonly Address[];
  readonly choices: Readonly<Record<string, string | number | boolean | readonly Address[]>>;
}

export interface HandState {
  readonly held: Held | null;
  /** The last tool per category. */
  readonly last: Readonly<Record<string, Held>>;
  readonly previous: Held | null;
  /** Recently used, the newest first. */
  readonly recent: readonly Held[];
  readonly pending: Pending | null;
}

/** How many tools "recently used" keeps. */
export const RECENT = 6;

export const EMPTY_HAND: HandState = { held: null, last: {}, previous: null, recent: [], pending: null };

const boundKey = (b: Held['bound']): string => (b === null ? '' : Object.keys(b).sort().map((k) => `${k}=${b[k]}`).join('&'));

/** The identity of a tool in the hand (the same tool bound to another group is another tool). */
export const heldKey = (h: Held): string => `${h.tool}|${boundKey(h.bound)}`;
export const sameHeld = (a: Held | null, b: Held | null): boolean => (a === null || b === null ? a === b : heldKey(a) === heldKey(b));

export type HandAction =
  | { readonly type: 'take'; readonly held: Held }
  | { readonly type: 'swap' }
  | { readonly type: 'drop' }
  | { readonly type: 'used'; readonly held: Held }
  | { readonly type: 'begin'; readonly pending: Pending }
  | { readonly type: 'advance'; readonly pending: Pending }
  | { readonly type: 'end' }
  /** A name the hand points to is gone (a group was removed): out of the hand, the memory and the list. */
  | { readonly type: 'forget'; readonly gone: (h: Held) => boolean };

export function handReducer(s: HandState, a: HandAction): HandState {
  switch (a.type) {
    case 'take': {
      if (sameHeld(s.held, a.held)) return { ...s, last: { ...s.last, [a.held.category]: a.held }, pending: null };
      return { ...s, held: a.held, previous: s.held ?? s.previous, last: { ...s.last, [a.held.category]: a.held }, pending: null };
    }
    case 'swap': {
      if (s.previous === null) return s;
      const next = s.previous;
      return { ...s, held: next, previous: s.held, last: { ...s.last, [next.category]: next }, pending: null };
    }
    case 'drop':
      return s.held === null ? { ...s, pending: null } : { ...s, held: null, previous: s.held, pending: null };
    case 'used':
      return { ...s, recent: [a.held, ...s.recent.filter((h) => !sameHeld(h, a.held))].slice(0, RECENT) };
    case 'begin':
    case 'advance':
      return { ...s, pending: a.pending };
    case 'end':
      return s.pending === null ? s : { ...s, pending: null };
    case 'forget': {
      const keep = (h: Held | null): Held | null => (h !== null && a.gone(h) ? null : h);
      const last: Record<string, Held> = {};
      for (const [k, h] of Object.entries(s.last)) if (!a.gone(h)) last[k] = h;
      return { held: keep(s.held), previous: keep(s.previous), last, recent: s.recent.filter((h) => !a.gone(h)), pending: s.pending !== null && a.gone(s.pending.held) ? null : s.pending };
    }
    default:
      return s;
  }
}

/** What a tap on a category brings at once: its last tool (null: none yet). */
export const lastOf = (s: HandState, category: string): Held | null => s.last[category] ?? null;

/** What Esc takes away next — outwards, one step at a time (order §6.3). */
export type EscapeLevel = 'pending' | 'tool' | 'selection' | 'panel' | null;
export function escapeLevel(s: HandState, hasSelection: boolean, hasPanel: boolean): EscapeLevel {
  if (s.pending !== null) return 'pending';
  if (s.held !== null) return 'tool';
  if (hasSelection) return 'selection';
  if (hasPanel) return 'panel';
  return null;
}

/** What is kept per device: the last tool per category and "recently used" (never the tool in the hand: that is view). */
export interface HandMemory {
  readonly last: Readonly<Record<string, Held>>;
  readonly recent: readonly Held[];
}

const isHeld = (x: unknown): x is Held => {
  if (typeof x !== 'object' || x === null) return false;
  const h = x as Record<string, unknown>;
  if (typeof h.tool !== 'string' || typeof h.category !== 'string' || h.tool.length > 200 || h.category.length > 120) return false;
  if (h.bound === null) return true;
  return typeof h.bound === 'object' && h.bound !== null && Object.values(h.bound).every((v) => typeof v === 'string');
};

export function readHandMemory(raw: unknown): HandMemory {
  if (typeof raw !== 'object' || raw === null) return { last: {}, recent: [] };
  const r = raw as Record<string, unknown>;
  const last: Record<string, Held> = {};
  if (typeof r.last === 'object' && r.last !== null) for (const [k, v] of Object.entries(r.last).slice(0, 12)) if (isHeld(v)) last[k] = v;
  const recent = Array.isArray(r.recent) ? r.recent.filter(isHeld).slice(0, RECENT) : [];
  return { last, recent };
}

export const handMemory = (s: HandState): HandMemory => ({ last: s.last, recent: s.recent });
export const withMemory = (s: HandState, m: HandMemory): HandState => ({ ...s, last: { ...m.last, ...s.last }, recent: s.recent.length > 0 ? s.recent : m.recent });
