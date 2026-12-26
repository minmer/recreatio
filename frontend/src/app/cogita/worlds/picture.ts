/**
 * 2026-12-26 — DAS BILD DER TÜRME EINES LERNENDEN (`TowerPicture`, documentation/COGITA-WORLDS.md, 4c): welche Türme er in einer Welt hat und
 * wann jeder fiele, wenn er nichts mehr antwortet. Damit weiss jede andere Welt, was er dort hat, ohne diese zu laden — und wochenlang
 * richtig: die Zeit steht darin, gerechnet wird nichts.
 *
 * <code>
 *   pictureOf      aus dem Stand der Türme (die Karte oder `learnerTowers`) — nie zweimal gerechnet, nie ein Wert des Lernenden geschrieben
 *   stateThere     WAS ER DORT HAT: 'has' | 'lacks' | 'unknown', aus Höhenkarte und Bild (`away` sagt, wer weiss, was lesbar ist: `beside.ts`)
 *   askedOf        wonach andere Welten hier fragen und was kein Turm ist (eine Frage, die eine Geschichte dort braucht)
 *   textOf         der Text zum Versiegeln (`learn.ts` sealForHolder), kurz genug: von den Beweisen gehen die ältesten zuerst
 * </code>
 * `has` nur für den Halter versiegelt: es sagt, was jemand kann. Rein; geprüft in `scripts/app-worlds-pictures-check.mjs`.
 */

import type { ModelState } from '../worldmap/model';
import { nameKey, shortId, towerIn } from './heightRead';
import { crossOf, targetWorld } from './outerRefs';
import { PICTURE_MAX, type HeightMap, type OuterState, type TowerPicture } from './types';

/** Der weiteste Augenblick, der in ein Bild geht (s; das Jahr 9999). */
const FAR = 253_402_300_799;
/** Ein Augenblick in Sekunden, abgerundet: ein Turm gilt nie länger, als er steht. 0 bliebe „fällt nie" vorbehalten. */
const seconds = (ms: number): number => Math.max(1, Math.min(FAR, Math.floor(ms / 1000)));

/** WER DORT NIE ETWAS GEANTWORTET HAT: ein leeres Bild, ohne die Welt zu öffnen und ohne etwas abzulegen — die Voraussetzung gilt vom ersten Tag an. */
export const NOTHING_THERE: TowerPicture = { v: 1, at: 0, map: ['', 0], seen: '', has: [], asked: [], from: [], in: [] };

export interface PictureIn {
  /** Der Stand der Türme, die hier geladen sind. */
  readonly towers: ModelState['towers'];
  /** Bis wann er die Frage dieses Namens weiss (ms; 0: nicht) — `undefined`: es gibt sie hier nicht. */
  readonly knownUntil: (name: string) => number | undefined;
  /** Wonach andere fragen (`askedOf`). */
  readonly asked: readonly string[];
  /** Der Stand der Baza, aus dem gerechnet ist (`HeightMap.at`, `.count`). */
  readonly map: readonly [string, number];
  /** Bis hierher ist sein Fortschritt gelesen (`Learner.seen`). */
  readonly seen: string;
  /** Nur ein Teil der Welt ist geladen: was fehlt, bleibt, wie es im alten Bild steht. */
  readonly partial: boolean;
  /**
   * Der Tag des Wechsels zur Kenntnis steht fest (`~rules.measure`), oder es gibt hier nichts Älteres. Sonst (eine Welt, die seither nicht
   * offen war): was die alten Regeln gewonnen hatten, beginnt erst zu fallen, wenn er sie öffnet — bis dahin fällt nichts.
   */
  readonly settled: boolean;
  /** Was andere Welten hier beweisen (`proofs.ts`). */
  readonly proofs: Pick<TowerPicture, 'from' | 'in'>;
  readonly had: TowerPicture | null;
  readonly now: number;
}

/** DAS BILD. `null`: nur ein Teil der Welt, und noch kein ganzes Bild — ein halbes sagte „hat er nicht" über Türme, die nur nicht geladen sind. */
export function pictureOf(i: PictureIn): TowerPicture | null {
  if (i.partial && i.had === null) return null;
  const has: [string, number][] = [];
  const here = new Set<string>();
  for (const [id, t] of i.towers) {
    const short = shortId(id);
    here.add(short);
    if (t.conquered) has.push([short, !i.settled || t.fallsAt === null || !Number.isFinite(t.fallsAt) ? 0 : seconds(t.fallsAt)]);
  }
  if (i.partial) for (const [id, falls] of i.had?.has ?? []) if (!here.has(id)) has.push([id, falls]);
  const asked: [string, number][] = [];
  for (const name of [...new Set(i.asked)].sort()) {
    const until = i.knownUntil(name);
    if (until !== undefined) asked.push([name, until > i.now ? seconds(until) : 0]);
    else if (i.partial) { const old = i.had?.asked.find(([n]) => n === name); if (old !== undefined) asked.push([old[0], old[1]]); }
  }
  return { v: 1, at: i.now, map: i.partial ? i.had!.map : i.map, seen: i.seen, has, asked, from: i.proofs.from, in: i.proofs.in };
}

/** Bis wann eine Frage gewusst wird: alle ihre Gruppen (ms; 0: eine nicht) — `undefined`: sie steht auf keinem Turm dieser Welt. */
export function knownUntilIn(state: Pick<ModelState, 'groups' | 'now'>, groups: readonly string[] | undefined): number | undefined {
  if (groups === undefined || groups.length === 0) return undefined;
  let until = Infinity;
  for (const g of groups) until = Math.min(until, state.groups.get(g)?.held?.knownUntil ?? 0);
  return until > state.now ? until : 0;
}

/* -- Lesen --------------------------------------------------------------------------------------------------------------------- */

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const rows = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const count = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Ein geöffnetes Bild — `null`: keines (dann gilt „noch nicht nachgesehen", nie „hat er nicht"). */
export function readPicture(text: string | null): TowerPicture | null {
  if (text === null) return null;
  let d: unknown;
  try { d = JSON.parse(text); } catch { return null; }
  if (!isObject(d) || d.v !== 1 || !count(d.at) || !Array.isArray(d.has) || !Array.isArray(d.map)) return null;
  const pairs = (v: unknown): [string, number][] => rows(v).filter((x): x is [string, number] => Array.isArray(x) && typeof x[0] === 'string' && count(x[1])).map((x) => [x[0], x[1]]);
  const from = rows(d.from).filter((x): x is [string, string, string] => Array.isArray(x) && x.length === 3 && x.every((s) => typeof s === 'string'));
  /* Ein Beweis zeigt auf eine Zeile von `from`: passt da eine nicht, gelten beide Listen nicht — sie werden neu gelesen. */
  const whole = from.length === rows(d.from).length;
  return {
    v: 1, at: d.at, map: [typeof d.map[0] === 'string' ? d.map[0] : '', count(d.map[1]) ? d.map[1] : 0], seen: typeof d.seen === 'string' ? d.seen : '',
    has: pairs(d.has), asked: pairs(d.asked), from: whole ? from : [],
    in: whole ? rows(d.in).filter((x): x is [string, number, number] => Array.isArray(x) && typeof x[0] === 'string' && count(x[1]) && count(x[2]) && x[2] < from.length).map((x) => [x[0], x[1], x[2]]) : []
  };
}

/** Versiegelt wird Base64, dazu Kennung und verpackter Schlüssel: so viele Bytes darf der Text davor haben (volle 4 kB). */
const JSON_MAX = Math.floor(((PICTURE_MAX - 1000) * 3) / 4 / 4096) * 4096;

/** DER TEXT EINES BILDES. Wird er zu lang, gehen Beweise, die ältesten zuerst — nie ein Turm. */
export function textOf(p: TowerPicture): string {
  const size = (x: TowerPicture): number => new TextEncoder().encode(JSON.stringify(x)).length;
  let list = [...p.in];
  let over = size(p) - JSON_MAX;
  while (over > 0 && list.length > 0) {
    const drop = Math.min(list.length, Math.ceil(over / 30));
    list = list.sort((a, b) => b[1] - a[1]).slice(0, list.length - drop);
    over = size({ ...p, in: list }) - JSON_MAX;
  }
  return JSON.stringify(list.length === p.in.length ? p : { ...p, in: list });
}

/* -- Vergleichen --------------------------------------------------------------------------------------------------------------- */

/** Was in einem Bild zu einem Augenblick noch steht (fiel ein Turm nur durch die Zeit, sagte es das Bild schon). */
const standing = (p: TowerPicture, now: number): (readonly [string, number])[] => p.has.filter(([, falls]) => falls === 0 || falls * 1000 > now);
/** Ein Turm kam dazu oder ging (vor seiner Zeit): das Bild geht gleich hinaus. */
export function towersChanged(a: TowerPicture | null, b: TowerPicture): boolean {
  const had = new Set((a === null ? [] : standing(a, b.at)).map(([id]) => id));
  return had.size !== b.has.length || b.has.some(([id]) => !had.has(id));
}
/** Sagt `b` anderen Welten etwas anderes als `a`? (Wann es gerechnet und wie weit gelesen wurde, zählt nicht.) */
export function saysNew(a: TowerPicture | null, b: TowerPicture): boolean {
  if (a === null || towersChanged(a, b)) return true;
  const sorted = (l: readonly (readonly [string, number])[]) => JSON.stringify([...l].sort((x, y) => (x[0] < y[0] ? -1 : 1)));
  return sorted(standing(a, b.at)) !== sorted(b.has) || sorted(a.asked) !== sorted(b.asked) || JSON.stringify(a.map) !== JSON.stringify(b.map) || proofsDiffer(a, b);
}
/** … und beweist es hier etwas anderes? */
export const proofsDiffer = (a: Pick<TowerPicture, 'from' | 'in'>, b: Pick<TowerPicture, 'from' | 'in'>): boolean => {
  const flat = (p: Pick<TowerPicture, 'from' | 'in'>) => JSON.stringify([p.from.map(([id, , sign]) => `${id}|${sign}`).sort(), p.in.map(([q, at, i]) => `${q}|${at}|${p.from[i]?.[0] ?? ''}`).sort()]);
  return flat(a) !== flat(b);
};

/* -- Was er dort hat --------------------------------------------------------------------------------------------------------------- */

const HAS = new WeakMap<TowerPicture, { readonly has: ReadonlyMap<string, number>; readonly asked: ReadonlyMap<string, number> }>();
function lookOf(p: TowerPicture) {
  let l = HAS.get(p);
  if (l === undefined) { l = { has: new Map(p.has), asked: new Map(p.asked) }; HAS.set(p, l); }
  return l;
}

/**
 * HAT ER DORT, WAS DER VERWEIS NENNT? (`ref`: der Teil nach dem Doppelpunkt, „@name" oder eine Kennung.) Nur Höhenkarte und Bild: kein Laden,
 * kein Rechnen; ein Turm, dessen Zeit um ist, ist gefallen. 'unknown': noch nicht nachgesehen, oder der Name steht (noch) nicht darin.
 */
export function stateThere(map: HeightMap | null, picture: TowerPicture | null | undefined, ref: string, now: number): OuterState {
  if (map === null || picture === null || picture === undefined) return 'unknown';
  const at = towerIn(map, ref);
  if (at >= 0) {
    const falls = lookOf(picture).has.get(map.ids[at]!);
    return falls !== undefined && (falls === 0 || falls * 1000 > now) ? 'has' : 'lacks';
  }
  const until = lookOf(picture).asked.get(nameKey(ref));
  return until === undefined ? 'unknown' : until * 1000 > now ? 'has' : 'lacks';
}

/** Was von einer Welt hier zählt (`Near`). */
export interface Asking { readonly libraryId: string; readonly handle?: string; readonly worlds: readonly { readonly id: string; readonly handle: string }[]; readonly map: HeightMap | null }

/** WONACH ANDERE WELTEN IN DIESER FRAGEN und was hier kein Turm ist (`TowerPicture.asked`), wie es verglichen wird (`nameKey`). */
export function askedOf(target: string, isTower: (name: string) => boolean, nears: Iterable<Asking>): string[] {
  const out = new Set<string>();
  for (const w of nears) {
    if (w.map === null || w.libraryId === target) continue;
    for (const text of [...w.map.asks, ...w.map.outer.map(([, r]) => r)]) {
      const ref = crossOf(text);
      if (ref === null || targetWorld(w, ref.handle) !== target) continue;
      const name = nameKey(ref.ref);
      if (!isTower(name)) out.add(name);
    }
  }
  return [...out].sort();
}
