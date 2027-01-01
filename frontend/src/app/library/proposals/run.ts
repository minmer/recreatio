/** PROPOSALS — ONE GROUP AFTER THE OTHER, in short pieces so that the page stays awake, and stopped at once when somebody says so. */
import { openThings } from './exposed';
import { missingFacts } from './gaps';
import { GROUPS, type Going, type GroupId, type Proposal, type Shelf } from './model';
import { shiftedPsalms } from './psalms';
import { sameTexts, type Same } from './same';
import { publishedCopies } from './sermons';
import { whatStays } from './stays';
import { trials } from './tests';

const LOOK: Readonly<Record<Exclude<GroupId, 'same'>, (shelf: Shelf, going: Going) => Promise<Proposal[]>>> = {
  open: openThings, psalms: shiftedPsalms, sermons: publishedCopies, gaps: (shelf, going) => missingFacts(shelf, going), tests: trials, stays: async (shelf) => whatStays(shelf)
};

export interface Found { readonly group: GroupId; readonly list: readonly Proposal[]; /** Somebody stopped it, or something went wrong: this is not all. */ readonly whole: boolean; /** The slow part of it is still to come. */ readonly later?: true }

/**
 * Short pieces with a rest between them. The rest is a message to oneself and not `Pace` (`core/steps.ts`): that one goes on before whatever else waits,
 * and over a minute of work the page would never be drawn. A hidden tab does not slow messages down as it does timers.
 */
const PIECE = 12;
function pieces(): { readonly rest: () => Promise<void>; readonly end: () => void } {
  const line = new MessageChannel();
  let since = performance.now(), go: () => void = () => undefined;
  line.port1.onmessage = () => go();
  return {
    rest: async () => { if (performance.now() - since < PIECE) return; await new Promise<void>((done) => { go = done; line.port2.postMessage(0); }); since = performance.now(); },
    end: () => line.port1.close()
  };
}

export async function lookThrough(shelf: Shelf, stopped: () => boolean, tell: (found: Found) => void, at: (group: GroupId, done: number, of: number) => void = () => undefined): Promise<void> {
  const pace = pieces();
  const on = async (): Promise<boolean> => { if (stopped()) return false; await pace.rest(); return !stopped(); };
  let same: Same | null = null;
  for (const group of GROUPS) {
    if (!(await on())) break;
    at(group, 0, 0);
    const going: Going = { on, stopped, at: (done, of) => at(group, done, of) };
    if (group === 'same') {
      same = await sameTexts(shelf, going).catch(() => null);
      tell({ group, list: same?.found ?? [], whole: same !== null && !stopped(), ...(same === null || stopped() ? {} : { later: true as const }) });
      continue;
    }
    const list = await LOOK[group](shelf, going).catch(() => null);
    tell({ group, list: list ?? [], whole: list !== null && !stopped() });
  }
  /* Sentences that are only similar come last: with thousands of them it takes a while, and nothing else waits for it. */
  if (same !== null) {
    const { found, similar } = same, more = await similar({ on, stopped, at: (done, of) => at('same', done, of) }).catch(() => null);
    tell({ group: 'same', list: [...found, ...(more ?? [])], whole: more !== null && !stopped() });
  }
  pace.end();
}
