/**
 * THE WORDS OF A STEP (2027-01-02): `show`, `hide`, `back`, `highlight` — one vocabulary for the scenes (`../steps.ts`) and the boards
 * (`standing.ts`, where the whole rule stands).
 */

/** A step of a list. Everything is optional; an unknown name is passed over. */
export interface ShowStep {
  readonly show?: readonly string[];
  readonly hide?: readonly string[];
  readonly back?: readonly string[];
  readonly highlight?: readonly string[];
}

/** A thing in a step that says everything at once (a scene): listed, or a connection between two that are; `hide` counts more. */
export function inStep(step: { readonly show: readonly string[] | null; readonly hide: readonly string[] }, id: string, ends: readonly string[] | null): boolean {
  if (step.hide.includes(id)) return false;
  if (step.show === null || step.show.includes(id)) return true;
  return ends !== null && ends.every((e) => step.show!.includes(e) && !step.hide.includes(e));
}
