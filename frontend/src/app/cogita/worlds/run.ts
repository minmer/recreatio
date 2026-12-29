/**
 * 2026-12-26 — DER RUHIGE LAUF ÜBER EINE GRUPPE VON WELTEN (documentation/COGITA-WORLDS.md, 4c; nur mit Konto): die Bilder der Türme in den
 * Welten, die gerade nicht offen sind. Er sieht zuerst überall nach (kleine Fragen), und öffnet dann nur die Welten, in denen sich etwas
 * geändert hat — eine nach der anderen, neben dem Tab (`worlds.ts` openAside), und lässt jede wieder los.
 *
 * <code>
 *   1 nachsehen    die Welten der Gruppen dieser Welt und alle, die eine davon nennt: ihre Höhenkarte (nur wo keine liegt, wird die Welt dafür
 *                  einmal geöffnet, `smallHeightMap`), das eigene Bild, ob seither etwas geantwortet wurde, was die anderen hier beweisen
 *   2 rechnen      nur wenn das Bild fehlt, die Welt jünger ist als es, dort Neues geantwortet wurde, oder andere Beweise oder Fragen dazukamen
 *   wann           liegt der letzte ganze Lauf dieses Geräts zwei Tage zurück (oder gab es keinen): gleich; fünf Minuten nach einer Antwort, die
 *                  anderswo etwas beweist; sonst jede Stunde. Und nur, wenn es still ist (`calm`): die Seite sichtbar, seit 60 s nichts berührt,
 *                  nichts über der Karte, kein sparsames Netz, der Akku nicht fast leer. Im Mobilfunk nur Welten, die auf dem Gerät liegen
 *   abgebrochen    bei der ersten Berührung: nichts ist verloren, jedes fertige Bild steht, das alte gilt bis dahin
 *   geschnitten    (4d, `cut/`) eine Welt, die aus einer anderen kam: was dort beantwortet wurde, zählt mit. Welche Antwort der Nachbarn hier
 *                  nichts beweist, weil sie hier schon gilt, weiss erst die offene Welt: ob sie zu öffnen ist, sagt vorher das Zeichen aller Beweise
 * </code>
 * Er schreibt nur Bilder — nie einen Wert des Lernenden (`~rules.*`, Ränge, Serie), nie eine Antwort — und in den eigenen Bereich, nie in den
 * einer Klasse (`learn.ts` keepPictureIn). Was er braucht, gibt `RunEnv`: so läuft dieselbe Regel in der Prüfung
 * (`scripts/app-worlds-pictures-check.mjs`) ohne Browser.
 */

import { forgetOnLeaving } from '../../core/leaving';
import { thrifty } from '../../core/ahead';
import { keepText, keptText } from '../../core/copies';
import type { Me } from '../../core/me';
import { reachable } from '../../core/reach';
import { asideStore, onLibrariesForgotten, wholeStore } from '../../library/libraryStore';
import { stageEntries } from '../../ui/stage/stageStore';
import { personalArea } from '../holders';
import { holderKey, keepPictureIn, learnFeatures, Learner, newerThere, readOwn, sealForHolder, targetOf, type Holder } from '../learn';
import type { CogitaLibrary } from '../store';
import { learnerModel } from '../worldmap/learnerTowers';
import { MEASURE_SINCE_KEY } from '../worldmap/model';
import { linesOf } from '../worldmap/wmLines';
import { fnv1a } from '../worldmap/wmLayout';
import { effectiveWorldFor } from '../worldmap/wmReview';
import { openAside } from '../worlds';
import { notePicture, pictureThere, questionNamed } from './beside';
import { membersOf } from './groups';
import { baseWorldOf, heightMapOf } from './heightMap';
import { shortId, towerIn } from './heightRead';
import { basesOf, heightHere, nearKept, nearNow, nearOf, type Near } from './near';
import { crossOf, targetWorld } from './outerRefs';
import { askedOf, knownUntilIn, NOTHING_THERE, pictureOf, proofsDiffer, textOf } from './picture';
import { backHere, bringAlong } from './cut/fromLearner';
import { collectProofs, provenOf, provingInto, readWithOld, type Collected } from './proofs';
import type { HeightMap, TowerPicture } from './types';

/** DER EINE SCHALTER: `false` — kein Lauf. Eine geladene Welt sammelt dann weiter selbst, was die Nachbarn hier beweisen (`beside.ts`). */
export const RUN_ON: boolean = true;

const MINUTE = 60_000;
/** So lange muss es still sein. */
const STILL_MS = MINUTE;
const HOUR = 60 * MINUTE;
const OLD_MS = 48 * HOUR;
/** Nach einer Antwort, die anderswo etwas beweist. */
const PROVED_MS = 5 * MINUTE;
/** Höchstens so viele Welten sieht ein Lauf an. */
const WORLDS = 40;
/** Eine Welt ohne Türme wird erst nach so langer Zeit wieder für eine Höhenkarte geöffnet. */
const NO_MAP_MS = 7 * 24 * HOUR;

/** Was der Lauf von aussen braucht. */
export interface RunEnv {
  /** Ist es (noch) still? Zwischen allen Schritten gefragt; `false`: der Lauf hört hier auf. */
  readonly calm: () => boolean;
  /** Mobilfunk: nur Welten, die schon auf dem Gerät liegen. */
  readonly cellular: () => boolean;
  /** Die anderen kommen dran (ein Bild, eine Eingabe). */
  readonly breath: () => Promise<void>;
  /** Eine Welt neben dem Tab öffnen (`worlds.ts` openAside) — die Prüfung zählt mit. */
  readonly open?: typeof openAside;
}

export interface RunDone {
  /** Alles nachgesehen und gerechnet, was nötig war. */
  readonly whole: boolean;
  readonly looked: number;
  /** Welche Welten geöffnet wurden, in dieser Reihenfolge, und welche Bilder geschrieben. */
  readonly opened: readonly string[];
  readonly wrote: readonly string[];
}

class Stopped extends Error {}

/** So viele Türme hat eine Welt höchstens, deren Insel nebenher gerechnet wird. */
const ISLAND_TOWERS = 150;
/**
 * DIE HÖHENKARTE EINER WELT, DIE NIEMAND ABGELEGT HAT — nur wenn sie klein ist: ihre Insel entsteht in einem Stück, und so lange steht die
 * Seite (600 Türme: fünf Sekunden auf einem Rechner, ein Vielfaches am Telefon). Eine grosse bekommt sie von einer Schreibenden
 * (`worldIndexKeeper.ts`) oder von ihrer eigenen Karte, die die Insel schon hat (`useWorlds.ts`); bis dahin hält sie niemanden auf.
 */
export async function smallHeightMap(lib: CogitaLibrary): Promise<HeightMap | null> {
  const base = await baseWorldOf(lib);
  return base.world.places.size > ISLAND_TOWERS ? null : heightMapOf(lib, base);
}

/** Was der Tab je Welt schon weiss, damit derselbe Lauf eine Stunde später nichts doppelt liest: gesammelte Beweise, die kein neues Bild brauchten. */
const gathered = new Map<string, Pick<TowerPicture, 'from' | 'in'>>();
export const forgetRun = (): void => { gathered.clear(); };
onLibrariesForgotten(forgetRun);

/** Die Welten eines Laufs: die der Gruppen dieser Welt, und was eine davon nennt (Voraussetzungen, Beweise, Fragen). */
export function worldsOfRun(here: string, nears: ReadonlyMap<string, Near>): string[] {
  const out = new Set<string>([here]);
  for (const g of nears.get(here)?.groups ?? []) for (const w of membersOf(g.id, [...nears.values()])) out.add(w.libraryId);
  for (const id of out) {
    const near = nears.get(id);
    if (near?.map == null) continue;
    for (const text of [...near.map.outer.map(([, r]) => r), ...near.map.asks, ...near.map.proves.flatMap(([, refs]) => refs)]) {
      const ref = crossOf(text);
      const to = ref === null ? null : targetWorld(near, ref.handle);
      if (to !== null && nears.has(to)) out.add(to);
    }
    if (out.size >= WORLDS) break;
  }
  return [...out].slice(0, WORLDS);
}

/** Ist die Welt jünger als das Bild? (Nicht bloss anders: die Höhenkarte einer Schreibenden kann älter sein als das, was die Karte sah.) */
const olderThan = (picture: TowerPicture, map: HeightMap): boolean => map.at > picture.map[0] || (map.at === picture.map[0] && map.count > picture.map[1]);

/** EIN LAUF. `shown`: die Welt auf dem Bildschirm — ihr Bild schreibt die Karte selbst. */
export async function runOnce(me: Pick<Me, 'ring'>, holder: Exclude<Holder, { kind: 'local' }>, shown: string, env: RunEnv): Promise<RunDone> {
  const opened: string[] = [], wrote: string[] = [];
  let whole = true, looked = 0;
  const step = async () => { await env.breath(); if (!env.calm()) throw new Stopped(); };
  const open = env.open ?? openAside;
  try {
    await learnFeatures().catch(() => undefined);
    /* -- 1: nachsehen ---------------------------------------------------------------------------------------------------------- */
    const nears = new Map<string, Near>();
    const rows = await basesOf(me);
    for (const { libraryId: id } of rows) {
      if (!env.calm()) throw new Stopped();
      const near = nearNow(id) ?? await nearKept(me, id).catch(() => null) ?? await nearOf({ me }, id).catch(() => null);
      if (near !== null) nears.set(id, near);
    }
    let scope: string[] = [];
    const fresh = new Set<string>();
    /* Eine Welt, die eine neue Höhenkarte hat, kann weitere nennen: so oft, bis keine mehr dazukommt. */
    for (let before = -1; before !== scope.length;) {
      before = scope.length;
      scope = worldsOfRun(shown, nears);
      for (const id of scope) {
        if (fresh.has(id)) continue;
        await step();
        fresh.add(id);
        let near = await nearOf({ me }, id).catch(() => null);
        if (near === null) { nears.delete(id); continue; }
        if (near.map === null && near.known && id !== shown && await mayOpen(me, id, env) && !await seenEmpty(id)) {
          const world = await open(me, id);
          if (world === null) whole = false;
          else {
            opened.push(id);
            await world.lib.cards('learn', { quiet: true });
            await step();
            const map = await heightHere(world.lib, () => smallHeightMap(world.lib));
            if (map === null) await keepText(emptyName(id), String(Date.now())).catch(() => undefined);
            near = map === null ? near : { ...near, map };
          }
        }
        nears.set(id, near);
      }
    }

    /* -- 2: rechnen, wo es nötig ist ------------------------------------------------------------------------------------------- */
    const all = [...nears.values()];
    const byShort = new Map(all.map((n) => [shortId(n.libraryId), n] as const));
    const silent = (short: string): boolean => { const n = byShort.get(short); return n !== undefined && n.known && n.map !== null; };
    for (const id of scope) {
      const near = nears.get(id);
      if (near === undefined || id === shown) continue;
      await step();
      looked += 1;
      const had = await pictureThere(holder, id, true);
      if (!env.calm()) throw new Stopped();
      const key = `${holderKey(holder)}|${id}`;
      const cut = near.from.length > 0 || near.movedTo.length > 0;
      const joined = new Set(near.from.filter((f) => f.whole === true).map((f) => f.id)), gone = new Set([...joined].map(shortId));
      const collect = (before: Pick<TowerPicture, 'from' | 'in'> | null, back?: Awaited<ReturnType<typeof backHere>>): Promise<Collected> =>
        collectProofs(provingInto(id, all.filter((n) => !joined.has(n.libraryId))), (short) => gone.has(short) || silent(short), before,
          (lib, since) => readWithOld(nears.get(lib), lib, since, (one, at) => readOwn(holder, one, ['answers'], at, env.calm)), back);
      const { proofs, whole: read } = await collect(gathered.get(key) ?? (cut ? null : had));
      if (!env.calm()) throw new Stopped();
      if (!read) { whole = false; continue; }
      gathered.set(key, proofs);
      const names = askedOf(id, (name) => near.map !== null && (towerIn(near.map, `@${name}`) >= 0 || towerIn(near.map, name) >= 0), all);
      const all0 = cut ? askedSign(proofs.in.map(([q, at, i]) => `${q} ${at} ${proofs.from[i]?.[0] ?? ''}`)) : '';
      if (!await needed(holder, near, had, proofs, names, cut && await keptText(provedName(holder, id)).catch(() => null) === all0)) continue;
      if (!await mayOpen(me, id, env)) { whole = false; continue; }
      await step();
      const world = await open(me, id);
      if (world === null) { whole = false; continue; }
      opened.push(id);
      const picture = await workOut(world.lib, holder, had, cut ? (back) => collect(had, back) : proofs, names, step);
      if (picture === null) { whole = false; continue; }
      const own = await personalArea();
      const went = own !== null && await keepPictureIn(holder, id, { ...await targetOf(own), own: true }, await sealForHolder(holder, id, textOf(picture)));
      if (!went) { whole = false; continue; }
      notePicture(holder, id, picture);
      await keepText(askedName(holder, id), askedSign(names)).catch(() => undefined);
      if (cut) await keepText(provedName(holder, id), all0).catch(() => undefined);
      wrote.push(id);
    }
  } catch (e) {
    if (!(e instanceof Stopped)) throw e;
    whole = false;
  }
  return { whole, looked, opened, wrote };
}

const mayOpen = async (me: Pick<Me, 'ring'>, id: string, env: RunEnv): Promise<boolean> => {
  if (!env.cellular()) return true;
  const row = (await basesOf(me)).find((r) => r.libraryId === id);
  if (row === undefined) return false;
  return wholeStore(id) !== undefined || asideStore(me.ring, row).hasCopy();
};

const emptyName = (id: string): string => `run-empty:${id}`;
const seenEmpty = async (id: string): Promise<boolean> => Date.now() - Number(await keptText(emptyName(id)).catch(() => null) ?? 0) < NO_MAP_MS;

/* Wonach gefragt wird, steht im Bild nur, soweit es das dort gibt — ob schon nach denselben Namen gesehen wurde, merkt sich das Gerät. */
const askedName = (holder: Holder, id: string): string => `run-asked:${holderKey(holder)}:${id}`;
const askedSign = (names: readonly string[]): string => `${names.length}:${fnv1a(JSON.stringify(names))}`;

/** Das Zeichen aller Beweise für eine geschnittene Welt, als ihr Bild entstand. */
const provedName = (holder: Holder, id: string): string => `run-proved:${holderKey(holder)}:${id}`;

/** Muss diese Welt gerechnet werden? `same`: eine geschnittene, und es kamen keine Beweise dazu. */
async function needed(holder: Exclude<Holder, { kind: 'local' }>, near: Near, had: TowerPicture | null, proofs: Pick<TowerPicture, 'from' | 'in'>, names: readonly string[], same: boolean): Promise<boolean> {
  const id = near.libraryId;
  /* Eine Welt ohne Türme hat kein Bild. */
  if (near.map === null) return false;
  if (had === NOTHING_THERE || (had?.at === 0 && had.map[0] === '')) return proofs.in.length > 0;
  if (had === null) return true;
  if (olderThan(had, near.map) || (!same && proofsDiffer(had, proofs))) return true;
  if (names.length > 0 && names.some((n) => !had.asked.some(([x]) => x === n)) && await keptText(askedName(holder, id)).catch(() => null) !== askedSign(names)) return true;
  for (const one of new Set([id, ...near.from.map((f) => f.id)])) if (await newerThere(holder, one, had.seen) === true) return true;
  return false;
}

/** Die Welt ist offen: ihre Türme für diesen Lernenden, wie die Karte sie rechnet, ohne sie zu zeichnen — und das Bild davon. */
async function workOut(lib: CogitaLibrary, holder: Exclude<Holder, { kind: 'local' }>, had: TowerPicture | null, given: Pick<TowerPicture, 'from' | 'in'> | ((back: Awaited<ReturnType<typeof backHere>>) => Promise<Collected>), names: readonly string[], step: () => Promise<void>): Promise<TowerPicture | null> {
  await lib.cards('learn', { quiet: true });
  await step();
  const learner = new Learner(lib.libraryId, holder, null);
  bringAlong(learner, lib);
  /* Nicht bis zum Ende gelesen (kein Netz): ein Bild daraus wüsste weniger als das alte. */
  if (!await learner.loadWhole()) return null;
  learner.areaSpacing = lib.settings().spacing;
  await step();
  let proofs: Pick<TowerPicture, 'from' | 'in'>;
  if (typeof given === 'function') {
    const got = await given(await backHere(lib, learner, (name) => questionNamed(lib, name)));
    if (!got.whole) return null;
    proofs = got.proofs;
    await step();
  } else proofs = given;
  const { world, cards, flows, stamp } = await baseWorldOf(lib);
  await step();
  const lines = linesOf(world, flows);
  await step();
  const now = Date.now();
  const { model, state } = learnerModel(lib, { world, lines }, cards, {
    progress: learner.progress, spacing: learner.spacing, beside: { proven: provenOf(proofs, (name) => questionNamed(lib, name)) }
  }, effectiveWorldFor(lib, learner), now);
  await step();
  const { answers, values, runs } = learner.progress;
  const known = (name: string) => { const q = questionNamed(lib, name); return q === undefined ? undefined : knownUntilIn(state, model.questionGroups.get(q)); };
  return pictureOf({
    towers: state.towers, knownUntil: known, asked: names, map: [stamp.at, stamp.count], seen: learner.seen, partial: false, proofs, had, now,
    settled: (values[MEASURE_SINCE_KEY] ?? 0) > 0 || (answers.size === 0 && runs.size === 0 && !Object.keys(values).some((k) => k.startsWith('~placed.') || k.startsWith('~gave.')))
  });
}

/* -- Wann ----------------------------------------------------------------------------------------------------------------------- */

/** Wann der nächste Lauf dran ist (ms) — rein. `last`: der letzte ganze auf diesem Gerät (0: keiner); `tried`: der letzte Versuch in diesem Tab. */
export function nextRunAt(o: { readonly last: number; readonly tried: number; readonly proved: number | null; readonly now: number }): number {
  if (o.proved !== null && o.proved + PROVED_MS > o.tried) return o.proved + PROVED_MS;
  if (o.now - o.last > OLD_MS) return o.tried === 0 ? o.now : o.tried + 10 * MINUTE;
  return Math.max(o.last, o.tried) + HOUR;
}

let touchedAt = Date.now();
/** Die Hand ist da (oder etwas legte sich über die Karte): es wird wieder 60 s gewartet, ein laufender hört auf. */
export const touchedMap = (): void => { touchedAt = Date.now(); };

interface Power { readonly level: number; readonly charging: boolean }
let battery: Promise<Power | null> | null = null;
let power: Power | null = null;
function watchBattery(): void {
  const ask = (navigator as Navigator & { getBattery?: () => Promise<Power> }).getBattery;
  battery ??= typeof ask === 'function' ? ask.call(navigator).then((b) => { power = b; return b; }, () => null) : Promise.resolve(null);
}
const connection = (): string | undefined => (navigator as Navigator & { connection?: { readonly type?: string } }).connection?.type;

export interface RunHost {
  readonly lib: CogitaLibrary;
  readonly learner: Learner;
  readonly me: Me;
  /** Die Karte ist da, und nichts liegt über ihr. */
  readonly calm: () => boolean;
}

/** DIE KARTE IST DA: von Zeit zu Zeit nachsehen, ob ein Lauf dran und ob es still ist. Die Rückgabe hört auf. */
export function hostRun(h: RunHost): () => void {
  if (!RUN_ON || h.learner.holder.kind !== 'role') return () => undefined;
  const { holder } = h.learner;
  const here = h.lib.libraryId;
  let gone = false, busy = false, tried = 0, last: number | null = null, proved: number | null = null;
  watchBattery();
  touchedMap();
  const events = ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'] as const;
  for (const e of events) window.addEventListener(e, touchedMap, { passive: true, capture: true });
  const groups = (h.lib.settings().groups ?? []).map((g) => g.id).sort();
  const name = `run:${holderKey(holder)}:${groups.length === 0 ? here : groups.join('+')}`;
  void keptText(name).catch(() => null).then((t) => { last = Number(t ?? 0) || 0; });
  const calm = () => !gone && RUN_ON && document.visibilityState === 'visible' && Date.now() - touchedAt >= STILL_MS && h.calm()
    && stageEntries().every((e) => e.spec.kind === 'map') && !thrifty() && reachable() && (power === null || power.charging || power.level > 0.2);
  /* Eine Antwort, die anderswo etwas beweist: der Lauf kommt bald. */
  let count = h.learner.progress.answers.size;
  const off = h.learner.subscribe(() => {
    const { answers } = h.learner.progress;
    if (answers.size <= count) return;
    const proves = nearNow(here)?.map?.proves ?? [];
    if (proves.length > 0) { const ids = new Set(proves.map(([q]) => q)); if ([...answers.values()].slice(count).some((a) => ids.has(shortId(a.question)))) proved = Date.now(); }
    count = answers.size;
  });
  const look = async () => {
    if (busy || last === null || !calm() || Date.now() < nextRunAt({ last, tried, proved, now: Date.now() })) return;
    busy = true;
    try {
      const run = async () => {
        tried = Date.now();
        proved = null;
        const done = await runOnce(h.me, holder, here, { calm, cellular: () => connection() === 'cellular', breath: () => new Promise((go) => setTimeout(go, 0)) });
        if (done.whole) { last = Date.now(); await keepText(name, String(last)).catch(() => undefined); }
        /* Unterbrochen: es geht weiter, sobald es wieder still ist. */
        else if (!calm()) tried = 0;
      };
      /* Nie zwei zugleich, auch nicht in zwei Tabs. */
      if (navigator.locks === undefined) await run();
      else await navigator.locks.request('cogita-worlds-run', { ifAvailable: true }, async (lock) => { if (lock !== null) await run(); });
    } catch { /* das nächste Mal */ } finally { busy = false; }
  };
  const timer = window.setInterval(() => { void look(); }, 15_000);
  return () => { gone = true; off(); window.clearInterval(timer); for (const e of events) window.removeEventListener(e, touchedMap, { capture: true }); };
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  gathered.clear();
});
