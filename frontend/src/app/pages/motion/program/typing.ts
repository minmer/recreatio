/**
 * 2026-12-23 — TYPING INTO A PYTHON OBJECT ON THE BENCH: every key stands in the editor at once (`type`); what was typed becomes the
 * object's code through the bench (`onDirect`: ONE entry of undo, which the bench saves) after a pause in typing, and at once by
 * `flush` — when the field is left, a tap lands elsewhere (a tool, undo, run come after what was typed), the page is hidden and the
 * view goes. A learner who types and leaves keeps the code. Without a bench (`direct()` gives nothing: the editor on its own) the
 * object commits by itself.
 */

import type { ObjectViewProps } from '../bench/benchTypes';
import type { PythonBenchObject } from '../bench/objects/pythonObject';

/** How long a pause in typing is before what was typed becomes the code: one entry of undo per pause. */
export const TYPING_PAUSE_MS = 800;

/** Typing into a Python object, as its view does it. */
export interface Typing {
  /** A key: the editor shows it at once; the commit waits for a pause. */
  type(code: string): void;
  /** Commit what was typed now. */
  flush(): void;
}

export function typingOn(object: PythonBenchObject, direct: () => ObjectViewProps['onDirect'], pause = TYPING_PAUSE_MS): Typing {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = (): void => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    if (!object.pending()) return;
    const via = direct();
    if (via === undefined) object.commit(); else via(() => object.commit());
  };
  return {
    type(code) {
      object.type(code);
      if (timer !== null) clearTimeout(timer);
      timer = object.pending() ? setTimeout(flush, pause) : null;
    },
    flush
  };
}
