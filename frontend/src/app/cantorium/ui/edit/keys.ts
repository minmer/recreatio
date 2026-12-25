/**
 * 2026-12-25 — THE EDITOR'S KEYS (documentation/CANTORIUM.md "Editor"): one table from a key press to an action, and the same table
 * as the help sheet (`ShortcutsSheet.tsx`) shows it. Space plays and stops, B switches A/B, Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y) undo
 * and redo, the arrows nudge the selected notes (1 ct / 1 ms, with Shift 10) or scroll without a selection, S splits, M merges, Delete
 * takes a note's edit away, the number keys choose the tools, Ctrl+A selects every note, Enter accepts the selected notes'
 * suggestions (Shift+Enter rejects them), L loops, + / − zoom the time axis and ] / [ the pitch axis, F fits, Esc clears, ? opens the sheet.
 * Pure.
 */

export type Tool = 'select' | 'center' | 'drift' | 'vibrato' | 'transition' | 'timing' | 'split' | 'level' | 'formant' | 'region';

/** The tools on the number keys 1 … 9, 0. */
export const TOOLS: readonly Tool[] = ['select', 'center', 'drift', 'vibrato', 'transition', 'timing', 'split', 'level', 'formant', 'region'];

/** Tools that change notes (refused without write access and on phones). */
export const EDIT_TOOLS: ReadonlySet<Tool> = new Set<Tool>(['center', 'drift', 'vibrato', 'transition', 'timing', 'split', 'level', 'formant', 'region']);

export type Action =
  | { readonly kind: 'play' }
  | { readonly kind: 'ab' }
  | { readonly kind: 'undo' }
  | { readonly kind: 'redo' }
  | { readonly kind: 'nudge'; readonly axis: 'pitch' | 'time'; readonly step: number }
  | { readonly kind: 'split' }
  | { readonly kind: 'merge' }
  | { readonly kind: 'clear' }
  | { readonly kind: 'tool'; readonly tool: Tool }
  | { readonly kind: 'selectAll' }
  | { readonly kind: 'accept' }
  | { readonly kind: 'reject' }
  | { readonly kind: 'loop' }
  | { readonly kind: 'escape' }
  | { readonly kind: 'help' }
  | { readonly kind: 'zoom'; readonly axis: 'time' | 'pitch'; readonly steps: number }
  | { readonly kind: 'fit' };

export interface KeyLike {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
}

/** What a key press means in the editor (null: not the editor's). */
export function actionOf(e: KeyLike): Action | null {
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (mod) {
    if (k === 'z') return e.shiftKey ? { kind: 'redo' } : { kind: 'undo' };
    if (k === 'y') return { kind: 'redo' };
    if (k === 'a') return { kind: 'selectAll' };
    return null;
  }
  if (e.altKey) return null;
  const big = e.shiftKey ? 10 : 1;
  switch (k) {
    case ' ': return { kind: 'play' };
    case 'b': return { kind: 'ab' };
    case 'ArrowUp': return { kind: 'nudge', axis: 'pitch', step: big };
    case 'ArrowDown': return { kind: 'nudge', axis: 'pitch', step: -big };
    case 'ArrowRight': return { kind: 'nudge', axis: 'time', step: big };
    case 'ArrowLeft': return { kind: 'nudge', axis: 'time', step: -big };
    case 's': return { kind: 'split' };
    case 'm': return { kind: 'merge' };
    case 'Delete': case 'Backspace': return { kind: 'clear' };
    case 'Enter': return e.shiftKey ? { kind: 'reject' } : { kind: 'accept' };
    case 'l': return { kind: 'loop' };
    case 'Escape': return { kind: 'escape' };
    case '?': return { kind: 'help' };
    case '+': case '=': return { kind: 'zoom', axis: 'time', steps: 1 };
    case '-': case '_': return { kind: 'zoom', axis: 'time', steps: -1 };
    case ']': return { kind: 'zoom', axis: 'pitch', steps: 1 };
    case '[': return { kind: 'zoom', axis: 'pitch', steps: -1 };
    case 'f': return { kind: 'fit' };
    default: break;
  }
  if (/^[0-9]$/.test(k)) {
    const i = k === '0' ? 9 : Number(k) - 1;
    const tool = TOOLS[i];
    return tool === undefined ? null : { kind: 'tool', tool };
  }
  return null;
}

/** A key cap of the help sheet: a word of the page's language (`cantoriumEdit.key.<word>`) or a character as it is. */
export type Cap = { readonly word: 'space' | 'ctrl' | 'shift' | 'enter' | 'delete' | 'esc' | 'arrowsUpDown' | 'arrowsLeftRight' | 'wheel' | 'alt' | 'drag' } | { readonly char: string };

interface Shortcut {
  readonly caps: readonly (readonly Cap[])[];
  /** `cantoriumEdit.keys.<what>`. */
  readonly what: string;
}

const w = (word: Extract<Cap, { word: string }>['word']): Cap => ({ word });
const ch = (char: string): Cap => ({ char });

export const SHORTCUTS: readonly Shortcut[] = [
  { caps: [[w('space')]], what: 'play' },
  { caps: [[ch('B')]], what: 'ab' },
  { caps: [[ch('L')]], what: 'loop' },
  { caps: [[w('ctrl'), ch('Z')]], what: 'undo' },
  { caps: [[w('ctrl'), w('shift'), ch('Z')], [w('ctrl'), ch('Y')]], what: 'redo' },
  { caps: [[w('arrowsUpDown')], [w('shift'), w('arrowsUpDown')]], what: 'nudgePitch' },
  { caps: [[w('arrowsLeftRight')], [w('shift'), w('arrowsLeftRight')]], what: 'nudgeTime' },
  { caps: [[ch('S')]], what: 'split' },
  { caps: [[ch('M')]], what: 'merge' },
  { caps: [[w('delete')]], what: 'clear' },
  { caps: [[ch('1')], [ch('…')], [ch('0')]], what: 'tools' },
  { caps: [[w('alt'), w('drag')]], what: 'free' },
  { caps: [[w('ctrl'), ch('A')]], what: 'selectAll' },
  { caps: [[w('enter')]], what: 'accept' },
  { caps: [[w('shift'), w('enter')]], what: 'reject' },
  { caps: [[ch('+')], [ch('−')]], what: 'zoom' },
  { caps: [[ch(']')], [ch('[')]], what: 'zoomPitch' },
  { caps: [[w('wheel')]], what: 'wheel' },
  { caps: [[w('shift'), w('wheel')]], what: 'wheelTime' },
  { caps: [[w('ctrl'), w('wheel')]], what: 'wheelZoom' },
  { caps: [[w('alt'), w('wheel')]], what: 'wheelZoomPitch' },
  { caps: [[ch('F')]], what: 'fit' },
  { caps: [[w('esc')]], what: 'escape' },
  { caps: [[ch('?')]], what: 'help' }
];
