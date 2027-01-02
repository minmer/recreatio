/**
 * ORBIS — OPEN A WORLD FOR ONE LEARNER. The session is there as soon as the layers are read: with the values kept on this device, before
 * anything is computed or asked from the service about answers (order 4.7).
 */

import { holderKey, type Holder } from '../../cogita/learn';
import { holderOfMe, localHolder } from '../../cogita/holders';
import { t } from '../../core/i18n';
import type { Ring } from '../../core/keys';
import { loadMe } from '../../core/me';
import { sessionNow, whoIsThere, whoNow } from '../../core/session';
import { trialOn } from '../../core/trials';
import { loadSeatLibrary } from '../../library/library';
import { heldSeats } from '../../seats/seatKeep';
import { Filters } from '../core/filters';
import type { LayerId, Random } from '../core/types';
import type { Access } from '../store/access';
import { nothingOn } from '../store/choice';
import { isNo } from '../store/faults';
import { orbisFeatures } from '../store/features';
import { keptComputed } from '../store/kept';
import { OrbisLearner } from '../store/learner';
import { visitor } from '../store/place';
import { bringAgain } from '../store/placeAlong';
import { restoredIn } from '../store/older';
import { wayOf } from '../transfer/memory';
import { LearnerDoc } from '../store/learnerDoc';
import { layersOf, openStack, type Stack } from '../store/openStack';
import { mergeWorld } from '../world/stack';
import { troubleOf } from './desk';
import { LiveSession } from './live';
import { Later } from './later';
import { inSteps } from './pieces';
import type { Trouble } from './session';
import { linkLearner, type Candidate, type LinkFound } from './whoHere';

export interface SessionOptions {
  /** The way to the opened layer, if known already. */
  readonly access?: Access;
  /** Layers opened already, for instance right after an import. */
  readonly stack?: Stack;
  /** Who learns; left out: this person, else the person of a held link, else a visit in this tab. */
  readonly holder?: Holder;
  readonly now?: () => number;
  readonly random?: Random;
  /** May a part of the world be chosen? Left out: whoever has the trial on (`core/trials.ts`). Without it a stored choice stays, and the whole world is there. */
  readonly choosing?: boolean;
}
/** `whose`: several learned here with a link; the world opens once somebody has said who it is (`whoLearns`). */
export type SessionOpened = { readonly session: LiveSession } | { readonly trouble: Trouble } | { readonly whose: readonly Candidate[] };

/** So long the first picture waits for the goals and the last place written on another device. */
const DOC_WAIT = 400;
/** … and so long for the next answer about the links this browser holds. After that somebody is told, so it may be long for a bad network. */
const LINKS_WAIT = 12_000;

const as = (holder: Holder): LinkFound => ({ one: { holder, name: null } });
/**
 * As everywhere in Cogita: an account learns as its person. Nobody is signed in: the person of a held link, where the link reads the world or where
 * they have learned already, here or in the earlier world (`from`); by whatever way the world opens. Nobody of all these: a visit, kept in this tab only
 * (`store/place.ts`). Somebody signed in whose account cannot be read now learns in this browser, and it is offered to them later.
 * A visit ends with the tab, so it begins only where it is CERTAIN that no held link learns here: what was not answered is said (`unsure`).
 */
export async function learnerHere(ring: Ring | null, access: Pick<Access, 'library' | 'door'>, from: LayerId | null = null, now: number = Date.now()): Promise<LinkFound> {
  const held = heldSeats().length > 0;
  let signedIn = ring !== null;
  if (ring !== null) {
    const who = whoNow() ?? await whoIsThere().catch(() => null);
    const me = who === null ? null : await loadMe(who).catch(() => null);
    if (me !== null) {
      /* Beside it: what a place of theirs has learned on another device since they said that it was them. */
      void bringAgain(me).catch(() => undefined);
      return as(holderOfMe(me));
    }
  } else if (whoNow() !== null) signedIn = true;
  else {
    const said = await sessionNow();
    if (!said.reached && held) return { unsure: true };
    signedIn = said.reached && said.who !== null;
  }
  const HERE = (): LinkFound => as(signedIn ? localHolder() : visitor());
  /* Signed in, only the account cannot be read now: then nobody is guessed from what was learned; as ever, the link that opens the world. */
  if (!held || (ring !== null && access.door !== 'seat')) return HERE();
  const reads = (token: string): Promise<boolean | null> => loadSeatLibrary(token, access.library).then(() => true, (e: unknown) => (isNo(e) ? false : null));
  /* Asked whatever the door is: a class can have a world that everybody reads, and its pupils learn there as themselves. */
  let waits: ReturnType<typeof setTimeout> | undefined, heard = (): void => undefined;
  const late = new Promise<null>((done) => { heard = () => { clearTimeout(waits); waits = setTimeout(() => { done(null); }, LINKS_WAIT); }; heard(); });
  const found = await Promise.race([linkLearner(access.library, from, reads, now, ring === null, () => { heard(); }).catch(() => null), late]);
  clearTimeout(waits);
  /* Not found out in time: never quietly into a visit. */
  if (found === null || 'unsure' in found) return ring === null ? { unsure: true } : HERE();
  if (!('one' in found) || found.one !== null) return found;
  if (signedIn) return HERE();
  /* A service from before the worlds of a class says no to the place of a pupil, although it is theirs: as before it, they learn in this browser. */
  const features = await orbisFeatures();
  if (features.orbis) return features.places ? HERE() : as(localHolder());
  return features.why === 'offline' || features.why === 'refused' ? { unsure: true } : as(localHolder());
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
  const found: LinkFound = options.holder !== undefined ? { one: { holder: options.holder, name: null } } : await learnerHere(ring, top.access, wayOf(top)?.from ?? null, options.now?.());
  if ('ask' in found) return { whose: found.ask };
  if ('unsure' in found) return { trouble: { text: t('orbisCarry.fault.who'), again: true } };
  const { holder, name } = found.one!;
  const now = options.now ?? Date.now, choosing = options.choosing ?? trialOn('orbis-filters');

  let session: LiveSession | null = null;
  const doc = new LearnerDoc(top.library, holder, () => { session?.docHeard(); });
  const here = doc.here().catch(() => undefined);
  const pulled = here.then(() => doc.pull()).catch(() => false);
  const later = new Later(now, { world: top.library, holder });
  const [kept] = await Promise.all([
    keptComputed(top.library, holderKey(holder), null).catch(() => null),
    /* Known here: then nobody waits for the service. */
    here.then(() => (doc.doc.place !== null || doc.doc.goals.at > 0 ? undefined : Promise.race([pulled, new Promise((done) => { setTimeout(done, DOC_WAIT); })]))),
    later.load()
  ]);
  const world = mergeWorld(layersOf(stack));
  const learner = new OrbisLearner(top.library, stack.layers.map((l) => l.library), holder, new Map(stack.layers.map((l) => [l.library, restoredIn(l)])),
    new Set(stack.layers.filter((l) => wayOf(l) !== null).map((l) => l.library)), (choosing && world.filters.length > 0) || doc.doc.choice !== undefined);
  /* A large world with many filters: laid out in small steps, and only for whoever has chosen something. */
  const choice = choosing && world.filters.length > 0 ? doc.doc.choice ?? null : null;
  let filters: Filters | null = null;
  if (choice !== null && !nothingOn(choice)) { filters = await inSteps(Filters.of(world, world.filters)) ?? null; await inSteps(filters!.choosing(choice)); }
  session = new LiveSession({ stack, world, learner, doc, kept, linkName: name, now, later, choosing, filters, random: options.random ?? { next: Math.random } });
  return { session };
}

