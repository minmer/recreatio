/**
 * 2026-12-26 — WAS DIE ANDEREN WELTEN ÜBER EINEN LERNENDEN HIER SAGEN (documentation/COGITA-WORLDS.md, 4c): eine Welt, die geladen ist, holt
 * es sich selbst — die Nachbarn dafür nie. Das Ergebnis steht am Lernenden (`Learner.beside`); die Karte (`useWorldModel`) und wer ohne sie
 * fragt (`learnerTowers`) lesen es dort.
 *
 * <code>
 *   proven     was richtige Antworten in anderen Welten hier beweisen (`proofs.ts`)
 *   outer      WAS ER DORT HAT: outer("@@mathe:@fractions", now, turm) → 'has' | 'lacks' | 'unknown' | 'away' (`types.ts` OuterState). Die
 *              eine Stelle, die es entscheidet; fragt sie nach einer Welt, deren Bild noch nicht hier ist, wird es geholt, und sie sagt
 *              solange 'unknown'. Nie wird dafür gerechnet
 *   nearOf     zum Verweis die Welt, die er meint (`Near`: Name, Höhenkarte) — `null`: nicht lesbar, dann wird NICHTS gezeigt
 *   thereOf    … und wo das Ding JETZT steht, wenn es in eine andere Welt ging (4d, `movedTo`): Welt und Verweis dort — danach entscheidet
 *              auch `outer`
 *   proofs     dasselbe wie `proven`, wie es im Bild steht; `ready`: die Nachbarn sind einmal gefragt
 * </code>
 * <b>Für das, was man sieht</b> (`outerNeeds.ts`, `OuterNeeds.tsx`): `besideOf(learner)?.outer / .thereOf`, die Türme mit `ModelTower.outer`,
 * die Geschichte mit `storyTalk(…).outer`, der Weg dorthin über `towerIn(near.map, ref)`. Mehr braucht es nicht.
 *
 * Die Bilder anderer Welten merkt sich der Tab eine Weile (`pictureThere`), das Gerät für den Anfang und ohne Netz; schreibt dieser Tab eines
 * (`notePicture`), gilt es sofort. Geprüft in `scripts/app-worlds-pictures-check.mjs`.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { dropText, keepText, keptText } from '../../core/copies';
import type { Me } from '../../core/me';
import { onLibrariesForgotten } from '../../library/libraryStore';
import { answeredThere, holderKey, openForHolder, readOwn, type Holder, type Learner } from '../learn';
import type { CogitaLibrary } from '../store';
import type { OuterLook, Proven } from '../worldmap/model';
import type { Beside } from '../worldmap/play/playModel';
import { longId, nameKey, shortId, towerIn } from './heightRead';
import { basesOf, nearAhead, nearKept, nearNow, nearOf, onNear, type Near } from './near';
import { inLoop, outerLoops, type OuterWorld } from './outerChecks';
import { crossOf, crossText, targetWorld } from './outerRefs';
import { askedOf, NOTHING_THERE, readPicture, stateThere } from './picture';
import { readFrom } from './cut/before';
import { collectProofs, provenOf, provingInto, readWithOld } from './proofs';
import { PICTURE_FLOW, type TowerPicture } from './types';

/* -- Die Bilder anderer Welten ------------------------------------------------------------------------------------------------- */

/** So lange gilt ein geholtes Bild im Tab. */
const FRESH_MS = 5 * 60_000;
interface Held { readonly at: number; readonly asking: Promise<TowerPicture | null> | null; readonly picture: TowerPicture | null | undefined }
const pictures = new Map<string, Held>();
const listeners = new Set<(libraryId: string) => void>();
const keyOf = (holder: Holder, libraryId: string): string => `${holderKey(holder)}|${libraryId}`;
const copyName = (holder: Holder, libraryId: string): string => `picture:${libraryId}:${holderKey(holder)}`;

/** Ein neues Bild irgendeiner Welt in diesem Tab. */
export const onPicture = (listener: (libraryId: string) => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Dieses Bild gilt jetzt (geholt, oder eben hier gerechnet). */
export function notePicture(holder: Holder, libraryId: string, picture: TowerPicture | null): void {
  pictures.set(keyOf(holder, libraryId), { at: Date.now(), asking: null, picture });
  if (holder.kind === 'role') void (picture === null ? dropText(copyName(holder, libraryId)) : keepText(copyName(holder, libraryId), JSON.stringify(picture))).catch(() => undefined);
  for (const l of [...listeners]) l(libraryId);
}
/** Alles vergessen (Abmeldung, ein anderes Konto). */
export const forgetPictures = (): void => { pictures.clear(); };
onLibrariesForgotten(forgetPictures);
/** Ist noch ein Bild unterwegs? (die Prüfung wartet darauf, nicht auf die Uhr) */
export const picturesComing = (): boolean => [...pictures.values()].some((p) => p.asking !== null);

/** Was der Tab weiss, ohne zu warten — `undefined`: noch nicht gefragt; `null`: es gibt keines. */
export const pictureNow = (holder: Holder, libraryId: string): TowerPicture | null | undefined => pictures.get(keyOf(holder, libraryId))?.picture;

/**
 * DAS BILD DIESES HALTERS IN EINER ANDEREN WELT. Wer dort nie etwas tat, hat ein leeres (`NOTHING_THERE`): die Voraussetzung gilt vom ersten
 * Tag an, und abgelegt wird dafür nichts. `null`: er hat dort gelernt, aber es gibt noch keines (oder es ist nicht zu erfahren) — dann hält es
 * niemanden auf.
 */
export function pictureThere(holder: Holder, libraryId: string, fresh = false): Promise<TowerPicture | null> {
  const key = keyOf(holder, libraryId);
  const had = pictures.get(key);
  if (had?.asking != null) return had.asking;
  if (had !== undefined && !fresh && Date.now() - had.at < FRESH_MS) return Promise.resolve(had.picture ?? null);
  const asking: Promise<TowerPicture | null> = (async () => {
    /* Was dieses Gerät zuletzt sah, gilt, bis der Dienst antwortet (und ohne Netz weiter). */
    const kept = had?.picture ?? (holder.kind === 'role' ? readPicture(await keptText(copyName(holder, libraryId)).catch(() => null)) : null);
    const now = pictures.get(key);
    if (had?.picture === undefined && kept !== null && now !== undefined) { pictures.set(key, { ...now, at: 0, picture: kept }); for (const l of [...listeners]) l(libraryId); }
    const read = await readOwn(holder, libraryId, ['position'], null);
    if (read === null) return { picture: kept, sure: false };
    const text = read.places.get(PICTURE_FLOW)?.picture;
    if (text !== undefined) {
      const picture = readPicture(await openForHolder(holder, libraryId, text));
      return picture === null ? { picture: kept, sure: false } : { picture, sure: true };
    }
    let any = read.any ? true : await answeredThere(holder, libraryId);
    /* 4d — a world cut out of another one: who has done nothing here yet may have won all of it there. Its picture comes with the next run. */
    for (const { id } of any === false ? nearNow(libraryId)?.from ?? [] : []) if (any === false && id !== libraryId) any = await answeredThere(holder, id);
    return any === null ? { picture: kept, sure: false } : { picture: any ? null : NOTHING_THERE, sure: true };
  })().then(({ picture, sure }): TowerPicture | null => {
    const now = pictures.get(key);
    /* Inzwischen schrieb dieser Tab selbst eines: das gilt. */
    if (now === undefined || now.asking !== asking) return now?.picture ?? picture;
    if (sure && JSON.stringify(now.picture) !== JSON.stringify(picture)) notePicture(holder, libraryId, picture);
    else pictures.set(key, { at: sure ? Date.now() : 0, asking: null, picture });
    return picture;
  });
  pictures.set(key, { at: had?.at ?? 0, asking, picture: had?.picture });
  asking.catch(() => { if (pictures.get(key)?.asking === asking) pictures.set(key, { at: 0, asking: null, picture: had?.picture }); });
  return asking;
}

/* -- Wo ein Ding jetzt steht ----------------------------------------------------------------------------------------------------- */

/** Ein Ding in einer Welt: der Verweis dort (`@name` oder Kennung). */
export interface There { readonly near: Near; readonly ref: string }

const isTowerOf = (near: Near, ref: string): boolean => near.map !== null && towerIn(near.map, ref) >= 0;
/**
 * WO DAS DING JETZT STEHT: kennt die Welt es nicht mehr, sagt sie selbst, wohin Teile von ihr gingen (`movedTo`), und die neue, wie es dort
 * heisst (`from.was`: neue Kennung → alte). Sonst: wo der Verweis es nennt. `knows`: gibt es das dort? (Türme sagt die Höhenkarte; eine
 * Frage nur das Bild.)
 */
function standsAt(near: Near, ref: string, worldOf: (id: string) => Near | null | undefined, knows: (near: Near, ref: string) => boolean = isTowerOf, seen: readonly string[] = []): There {
  if (near.map === null || knows(near, ref)) return { near, ref };
  const was = longId(nameKey(ref));
  for (const id of near.movedTo) {
    const to = seen.includes(id) ? null : worldOf(id);
    if (to === null || to === undefined) continue;
    const name = ref.startsWith('@') ? ref : Object.entries(to.from.find((f) => f.id === near.libraryId)?.was ?? {}).find(([, old]) => longId(nameKey(old)) === was)?.[0];
    if (name === undefined) continue;
    const at = standsAt(to, name, worldOf, knows, [...seen, near.libraryId]);
    if (knows(at.near, at.ref)) return at;
  }
  return { near, ref };
}

/** Die Verweise einer Welt auf das, was inzwischen anderswo steht, dorthin gerichtet: sonst sähe niemand einen Kreis, der darüber geht. */
function settledRefs<W extends OuterWorld>(world: W, worldOf: (id: string) => Near | null | undefined): W {
  if (world.map === null) return world;
  const worlds = [...world.worlds];
  let moved = false;
  const outer = world.map.outer.map(([i, text]): [number, string] => {
    const ref = crossOf(text), id = ref === null ? null : targetWorld(world, ref.handle), to = id === null ? null : worldOf(id);
    if (ref === null || to === null || to === undefined) return [i, text];
    const at = standsAt(to, ref.ref, worldOf);
    if (at.near === to) return [i, text];
    const handle = `m-${shortId(at.near.libraryId)}`.toLowerCase();
    if (!worlds.some((w) => w.handle === handle)) worlds.push({ id: at.near.libraryId, handle, name: '' });
    moved = true;
    return [i, crossText({ handle, ref: at.ref })];
  });
  return moved ? { ...world, worlds, map: { ...world.map, outer } } : world;
}

/* -- Was hier gilt ------------------------------------------------------------------------------------------------------------- */

export interface BesideNow extends Beside {
  readonly proven: Proven;
  readonly outer: OuterLook;
  readonly nearOf: (ref: string) => Near | null;
  /** Wo das Ding jetzt steht (`null`: nicht lesbar — dann wird nichts gezeigt). */
  readonly thereOf: (ref: string) => There | null;
  readonly proofs: Pick<TowerPicture, 'from' | 'in'>;
  /** Wonach andere Welten hier fragen und was kein Turm ist (`TowerPicture.asked`). */
  readonly asked: (isTower: (name: string) => boolean) => readonly string[];
  /** Das eigene Bild dieser Welt, wie es zuletzt abgelegt war. */
  readonly had: TowerPicture | null;
  readonly ready: boolean;
}

type Who = Pick<Me, 'ring'> | null;
const KEEPERS = new WeakMap<Learner, BesideKeeper>();
/** Was am Lernenden steht. */
export const besideOf = (learner: Learner | null | undefined): BesideNow | null => (learner == null ? null : (learner.beside as BesideNow | null));

const NO_PROOFS: Pick<TowerPicture, 'from' | 'in'> = { from: [], in: [] };
/** Eine Frage dieser Baza bei ihrem Namen (`nameKey`): eine Kennung, sonst der bleibende Name. */
export function questionNamed(lib: CogitaLibrary, name: string): string | undefined {
  const id = longId(name);
  return (id !== name && lib.entry(id) !== undefined ? id : undefined) ?? lib.byImportRef(name, 'entity')?.id ?? (lib.entry(name) === undefined ? undefined : name);
}

/** Einer je Lernendem, so lange eine Ansicht ihn braucht. */
class BesideKeeper {
  private readonly nears = new Map<string, Near | null>();
  private proofs = NO_PROOFS;
  private had: TowerPicture | null = null;
  private ready = false;
  private holders = 0;
  private off: (() => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastAt = 0;
  /** Eines nach dem anderen: zwei zugleich läsen dasselbe. */
  private turn: Promise<void> = Promise.resolve();

  constructor(readonly lib: CogitaLibrary, readonly learner: Learner, readonly me: Who) {}

  hold(): () => void {
    this.holders += 1;
    if (this.holders === 1) this.start();
    let gone = false;
    return () => { if (gone) return; gone = true; this.holders -= 1; if (this.holders === 0) this.stop(); };
  }

  private start(): void {
    this.off = [
      onNear(() => this.soon()),
      onPicture((id) => { if (this.wanted.has(id)) this.say(); })
    ];
    if (typeof document !== 'undefined') {
      const back = () => { if (document.visibilityState === 'visible' && Date.now() - this.lastAt > FRESH_MS) this.soon(); };
      document.addEventListener('visibilitychange', back);
      this.off.push(() => document.removeEventListener('visibilitychange', back));
    }
    if (this.me !== null) void nearAhead(this.me).catch(() => undefined);
  }
  private stop(): void { for (const f of this.off) f(); this.off = []; if (this.timer !== null) { clearTimeout(this.timer); this.timer = null; } }

  /** Die Nachbarn antworten einer nach dem anderen: einmal gesammelt, wenn es ruhig ist. */
  private soon(): void {
    if (this.timer !== null) return;
    const timer = setTimeout(() => { this.timer = null; void this.refresh(); }, 1500);
    (timer as unknown as { unref?: () => void }).unref?.();
    this.timer = timer;
  }

  refresh(): Promise<void> {
    this.turn = this.turn.then(() => this.collect()).catch(() => undefined);
    return this.turn;
  }

  private async collect(): Promise<void> {
    const { lib, learner, me } = this;
    this.lastAt = Date.now();
    const here = lib.libraryId;
    const worlds = lib.settings().worlds;
    const first = !this.ready;
    if (first) {
      const text = learner.picture;
      this.had = text === null ? null : readPicture(await openForHolder(learner.holder, here, text));
      if (this.had !== null && this.proofs === NO_PROOFS) { this.proofs = { from: this.had.from, in: this.had.in }; this.say(); }
    }
    /* Die Welten, die diese nennt: gleich gefragt. Alle anderen lesbaren: was der Tab oder das Gerät schon weiss (`nearAhead` fragt sie, wenn niemand wartet). */
    await Promise.all([...worlds.map((w) => w.id), ...(me === null ? [] : [here])].map(async (id) => { this.nears.set(id, await nearOf({ me, worlds }, id).catch(() => nearNow(id) ?? null)); }));
    if (me === null) { await this.gather(); return; }
    if (first && worlds.length > 0) await this.gather();
    /* Wohin eine davon Teile abgab (4d, `movedTo`): gehört zu ihrer Antwort — gleich mitgefragt, nicht erst, wenn niemand wartet. */
    const seen = new Set([here, ...worlds.map((w) => w.id)]);
    for (let from = [...seen], step = 0; step < 3 && from.length > 0; step += 1) {
      from = [...new Set(from.flatMap((id) => this.nears.get(id)?.movedTo ?? []))].filter((id) => !seen.has(id));
      await Promise.all(from.map(async (id) => { seen.add(id); this.nears.set(id, await nearOf({ me }, id).catch(() => nearNow(id) ?? null)); }));
    }
    const rows = await basesOf(me).catch(() => []);
    for (const { libraryId: id } of rows) if (!worlds.some((w) => w.id === id)) this.nears.set(id, nearNow(id) ?? (first ? await nearKept(me, id).catch(() => null) : this.nears.get(id) ?? null));
    for (const id of [...this.nears.keys()]) if (!worlds.some((w) => w.id === id) && !rows.some((r) => r.libraryId === id)) this.nears.delete(id);
    await this.gather();
  }

  /** Was die Welten, die hier bekannt sind, beweisen — und es dem Lernenden sagen. */
  private async gather(): Promise<void> {
    const { lib, learner } = this;
    const here = lib.libraryId;
    /* 4a — an addition to this world proves nothing here: what is won in the home is won in the home alone (a mark of it would be read by its area). */
    /* 4d — a world that was joined into this one proves nothing either: its answers are read here as his own. */
    const cut = lib.settingsEntry()?.data, joined = new Set(readFrom(cut).filter((f) => f.whole === true).map((f) => f.id));
    const others = [...this.nears.values()].filter((n): n is Near => n !== null && n.libraryId !== here && n.home !== here.toLowerCase() && !joined.has(n.libraryId));
    const readable = new Map(others.map((n) => [shortId(n.libraryId), n] as const));
    const proving = provingInto(here, others);
    const back = proving.length === 0 || (cut?.from === undefined && cut?.before === undefined) ? undefined : await (await import('./cut/fromLearner')).backHere(lib, learner, (name) => questionNamed(lib, name));
    const gone = new Set([...joined].map(shortId));
    const { proofs } = await collectProofs(proving, (id) => { const n = readable.get(id); return gone.has(id) || (n !== undefined && n.known && n.map !== null); }, this.proofs,
      (id, since) => readWithOld(this.nears.get(id) ?? undefined, id, since, (one, at) => (one === here ? Promise.resolve({ answers: [...learner.progress.answers.values()], now: learner.seen }) : readOwn(learner.holder, one, ['answers'], at))), back);
    this.proofs = proofs;
    this.ready = true;
    this.say();
  }

  /** Wonach `outer` bisher fragte: nur deren Bilder werden geholt, und nur sie ändern hier etwas. */
  private readonly wanted = new Set<string>();
  private told: { readonly proofs: string; readonly proven: Proven } | null = null;

  /** Es dem Lernenden sagen — neue Beweise nur, wenn es andere sind (sonst rechnete die Karte umsonst). */
  private say(): void {
    const { lib, learner } = this;
    const sig = JSON.stringify([lib.revision, this.proofs.in.map(([q, at, i]) => [q, at, this.proofs.from[i]?.[0]])]);
    if (this.told?.proofs !== sig) this.told = { proofs: sig, proven: provenOf(this.proofs, (name) => questionNamed(lib, name)) };
    const nears = new Map(this.nears);
    const s = lib.settings();
    const mine = this.nears.get(lib.libraryId) ?? nearNow(lib.libraryId) ?? null;
    const here = { libraryId: lib.libraryId, name: '', open: false, worlds: s.worlds, map: mine?.map ?? null, ...(s.handle === undefined ? {} : { handle: s.handle }) };
    const known = [...nears.values()].filter((n): n is Near => n !== null && n.libraryId !== lib.libraryId);
    let loops: ReadonlyMap<string, number> | null = null;
    /* Ohne die eigene Höhenkarte ist ein Kreis nicht zu sehen: verlangt dort jemand etwas von hier, hält vorerst nichts auf. */
    const blind = here.map === null && known.some((n) => (n.map?.outer ?? []).some(([, text]) => { const r = crossOf(text); return r !== null && targetWorld(n, r.handle) === lib.libraryId; }));
    const worldOf = (ref: string): Near | null => { const r = crossOf(ref); const id = r === null ? null : targetWorld(here, r.handle); return id === null || id === lib.libraryId ? null : nears.get(id) ?? null; };
    const byId = (id: string): Near | null | undefined => nears.get(id) ?? nearNow(id);
    const placed = (text: string, now: number): There | null => {
      const ref = crossOf(text), near = worldOf(text);
      return ref === null || near === null ? null : standsAt(near, ref.ref, byId, (n, r) => isTowerOf(n, r) || this.stateIn(n, r, now) !== 'unknown');
    };
    const outer: OuterLook = (text, now, by) => {
      const at = placed(text, now);
      if (at === null) return 'away';
      if (by !== undefined && inLoop(loops ??= outerLoops([here, ...known].map((w) => settledRefs<OuterWorld>(w, byId))), here, by, { handle: '', ref: at.ref }, at.near)) return 'away';
      const state = this.stateIn(at.near, at.ref, now);
      return blind && state === 'lacks' ? 'unknown' : state;
    };
    const target = lib.libraryId;
    learner.sayBeside({
      proven: this.told.proven, outer, nearOf: worldOf, thereOf: (text) => placed(text, Date.now()), proofs: this.proofs, had: this.had, ready: this.ready,
      asked: (isTower) => askedOf(target, isTower, known)
    } as BesideNow);
  }

  private stateIn(near: Near, ref: string, now: number): ReturnType<OuterLook> {
    const { holder } = this.learner;
    if (!this.wanted.has(near.libraryId) || pictureNow(holder, near.libraryId) === undefined) {
      this.wanted.add(near.libraryId);
      void pictureThere(holder, near.libraryId).catch(() => null);
    }
    return stateThere(near.map, pictureNow(holder, near.libraryId), ref, now);
  }
}

/** EINE WELT IST GELADEN: sammeln, was die anderen hier sagen, solange jemand es braucht (die Rückgabe lässt los). */
export function gatherBeside(lib: CogitaLibrary, learner: Learner, me: Who): { readonly ready: Promise<void>; readonly refresh: () => Promise<void>; readonly stop: () => void } {
  let keeper = KEEPERS.get(learner);
  if (keeper === undefined || keeper.lib.store !== lib.store) { keeper = new BesideKeeper(lib, learner, me); KEEPERS.set(learner, keeper); }
  const stop = keeper.hold();
  return { ready: keeper.refresh(), refresh: () => keeper.refresh(), stop };
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  pictures.clear();
});
