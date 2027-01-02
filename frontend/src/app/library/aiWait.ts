/**
 * 2027-01-02 — THE COPIES FOR THE ASSISTANT WAIT UNTIL AN IMPORT IS THROUGH. A copy used to be made after every part that was saved, and the
 * import waited for it: whole languages were fetched while the recording went up (`aiSnapshot.ts`). Now what was written in the meantime is
 * noted once per collection, and copied one after another when the last import that runs has ended, also when it broke off.
 */

let running = 0;
const noted = new Map<string, () => Promise<unknown> | void>();

export const importRuns = (): boolean => running > 0;

/** Keep the copy of this collection for afterwards; false: nothing runs, make it now. */
export function copyLater(libraryId: string, make: () => Promise<unknown> | void): boolean {
  if (running === 0) return false;
  noted.set(libraryId, make);
  return true;
}

/** Run an import; the copies come after it, and nobody waits for them. */
export async function beforeCopies<R>(run: () => Promise<R>): Promise<R> {
  running += 1;
  try { return await run(); } finally {
    running -= 1;
    if (running === 0 && noted.size > 0) {
      const all = [...noted.values()];
      noted.clear();
      void (async () => { for (const make of all) { try { await make(); } catch { /* made anew at the next opening (`aiCatchUp`) */ } } })();
    }
  }
}
