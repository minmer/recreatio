/**
 * ORBIS — OPEN A WORLD FOR ONE LEARNER. The session is there as soon as the layers are read: with the values kept on this device, before
 * anything is computed or asked from the service about answers (order 4.7).
 */

import { holderKey, type Holder } from '../../cogita/learn';
import { holderOfKeptSeat, holderOfMe, localHolder } from '../../cogita/holders';
import type { Ring } from '../../core/keys';
import { loadMe } from '../../core/me';
import { whoIsThere, whoNow } from '../../core/session';
import { loadSeatLibrary } from '../../library/library';
import { seatsToTry, unlockSeat } from '../../seats/seatUnlock';
import type { LayerId, Random } from '../core/types';
import type { Access } from '../store/access';
import { keptComputed } from '../store/kept';
import { OrbisLearner } from '../store/learner';
import { restoredIn } from '../store/older';
import { LearnerDoc } from '../store/learnerDoc';
import { layersOf, openStack, type Stack } from '../store/openStack';
import { mergeWorld } from '../world/stack';
import { troubleOf } from './desk';
import { LiveSession } from './live';
import type { Trouble } from './session';

export interface SessionOptions {
  /** The way to the opened layer, if known already. */
  readonly access?: Access;
  /** Layers opened already, for instance right after an import. */
  readonly stack?: Stack;
  /** Who learns; left out: this person, else the seat that reads the world, else this device. */
  readonly holder?: Holder;
  /** For checks. */
  readonly now?: () => number;
  readonly random?: Random;
}
export type SessionOpened = { readonly session: LiveSession } | { readonly trouble: Trouble };

/** So long the first picture waits for the goals and the last place written on another device. */
const DOC_WAIT = 400;

/** As everywhere in Cogita: an account learns as its person; a kept seat only where it is the one that reads the world. */
export async function learnerHere(ring: Ring | null, access: Pick<Access, 'library' | 'door'>): Promise<Holder> {
  if (ring !== null) {
    const who = whoNow() ?? await whoIsThere().catch(() => null);
    const me = who === null ? null : await loadMe(who).catch(() => null);
    if (me !== null) return holderOfMe(me);
  }
  if (access.door === 'seat') {
    for (const token of seatsToTry().slice(0, 6)) {
      if (!await unlockSeat(token) || await loadSeatLibrary(token, access.library).catch(() => null) === null) continue;
      const seat = await holderOfKeptSeat(token).catch(() => null);
      if (seat !== null) return seat;
    }
  }
  return localHolder();
}

export async function openSession(ring: Ring | null, layerId: LayerId, options: SessionOptions = {}): Promise<SessionOpened> {
  const { access } = options;
  let stack = options.stack;
  if (stack === undefined) {
    const opened = await openStack(ring, layerId, access === undefined ? {} : { access });
    if ('fault' in opened) return { trouble: troubleOf([opened.fault])! };
    stack = opened.stack;
  }
  const { top } = stack;
  const holder = options.holder ?? await learnerHere(ring, top.access);
  const now = options.now ?? Date.now;

  let session: LiveSession | null = null;
  const doc = new LearnerDoc(top.library, holder, () => { session?.docHeard(); });
  const here = doc.here().catch(() => undefined);
  const pulled = here.then(() => doc.pull()).catch(() => false);
  const [kept] = await Promise.all([
    keptComputed(top.library, holderKey(holder), null).catch(() => null),
    /* Known here: then nobody waits for the service. */
    here.then(() => (doc.doc.place !== null || doc.doc.goals.at > 0 ? undefined : Promise.race([pulled, new Promise((done) => { setTimeout(done, DOC_WAIT); })])))
  ]);
  const world = mergeWorld(layersOf(stack));
  const learner = new OrbisLearner(top.library, stack.layers.map((l) => l.library), holder, new Map(stack.layers.map((l) => [l.library, restoredIn(l)])));
  session = new LiveSession({ stack, world, learner, doc, kept, now, random: options.random ?? { next: Math.random } });
  return { session };
}

