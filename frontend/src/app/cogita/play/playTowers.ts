/**
 * 2026-12-21 — DIE TÜRME EINER BAZA ALS QUELLE EINER SITZUNG (Eigentümer: „nicht nur eine einzelne Frage wählen, sondern auch einen
 * Turm oder mehrere"): welche es gibt, wie sie heissen, in welcher Region sie stehen und welche Fragen zu ihnen gehören — so, wie die
 * Weltkarte der Baza es sieht (`worldmap/wmInput.ts`, `wmGraph.ts`). Rein, ohne Bildschirm.
 *
 * Ein Name, der kein Turm ist, aber über Türmen steht (eine Region, ein Bereich), steht für alle Türme darunter.
 */

import type { Card } from '../cardBasics';
import { contestable } from '../contest/contestModel';
import { catalogOf, findItem } from '../choose/chooseModel';
import type { CogitaLibrary } from '../store';
import { readView } from '../views';
import { readWorld } from '../worldmap/wmGraph';
import { placeKindsOf, worldInputOf } from '../worldmap/wmInput';
import type { World } from '../worldmap/wmTypes';
import { chosenCards, type PlayPool } from './playModel';

export interface PlayTower {
  readonly id: string;
  /** Wie der Editor ihn speichert: `@name`, sonst die Kennung. */
  readonly ref: string;
  readonly name: string;
  /** Was über ihm steht (Region) — '' ohne. */
  readonly region: string;
  /** Seine Fragen, die der Computer beurteilen kann. */
  readonly cards: readonly Card[];
}

const refIn = (lib: CogitaLibrary, id: string): string => {
  const ref = lib.entry(id)?.data._ref;
  return typeof ref === 'string' && ref !== '' ? `@${ref.replace(/^@/, '')}` : id;
};

/** Wie eine Frage gespeichert wird: `@name`, sonst die Kennung ihres Eintrags. */
export const questionRef = (lib: CogitaLibrary, card: Card): string => refIn(lib, card.entity !== undefined && lib.entity(card.question) === undefined ? card.entity : card.question);

function worldOf(lib: CogitaLibrary, cards: readonly Card[]): World {
  const view = findItem(catalogOf(lib), 'world', '');
  const doc = view === undefined ? undefined : lib.docs('view').find((d) => d.id === view.id);
  return readWorld(worldInputOf(lib, cards, doc === undefined ? {} : { placeKinds: placeKindsOf(readView(doc.data)) }));
}

/** Was über einem Eintrag steht, der Reihe nach (Teil von, Aufbau) — ohne Voraussetzungen, ohne Kreise. */
function above(world: World, id: string): string[] {
  const out: string[] = [];
  let at: string | undefined = id;
  while (at !== undefined && out.length < 16) {
    const refs: readonly { readonly to: string; readonly part?: string; readonly structure?: string; readonly prerequisite?: string }[] = world.entries.get(at)?.refs ?? [];
    const up: string | undefined = refs.find((r) => (r.part === 'up' || r.structure === 'up') && r.prerequisite === undefined && world.entries.has(r.to) && r.to !== at)?.to;
    if (up === undefined || up === id || out.includes(up)) break;
    out.push(up);
    at = up;
  }
  return out;
}

/** Jeder Turm mit Fragen, in der Reihenfolge des Lernens. */
export function towersOf(lib: CogitaLibrary, cards: readonly Card[]): PlayTower[] {
  const world = worldOf(lib, cards);
  const byKey = new Map(cards.map((c) => [c.key, c] as const));
  const out: PlayTower[] = [];
  for (const id of world.order) {
    const p = world.places.get(id)!;
    const mine = p.cards.map((k) => byKey.get(k)).filter((c): c is Card => c !== undefined && contestable(c));
    if (mine.length === 0) continue;
    const region = above(world, id).find((x) => !world.places.has(x));
    out.push({ id, ref: refIn(lib, id), name: p.label, region: region === undefined ? '' : world.entries.get(region)?.label ?? '', cards: mine });
  }
  return out;
}

/** Die Fragen der genannten Türme (Kennung oder `@name`; eine Region steht für ihre Türme) — und zu welchem Turm jede zählt. */
function cardsOfTowers(lib: CogitaLibrary, cards: readonly Card[], refs: readonly string[]): { readonly cards: readonly Card[]; readonly part: ReadonlyMap<string, string> } {
  const world = worldOf(lib, cards);
  const byKey = new Map(cards.map((c) => [c.key, c] as const));
  const out: Card[] = [];
  const part = new Map<string, string>();
  const take = (tower: string, keys: readonly string[]) => {
    for (const k of keys) { const c = byKey.get(k); if (c !== undefined && contestable(c) && !part.has(k)) { part.set(k, tower); out.push(c); } }
  };
  for (const r of refs) {
    const id = r.startsWith('@') ? lib.byImportRef(r.slice(1), 'entity')?.id : r;
    if (id === undefined) continue;
    const place = world.places.get(id);
    if (place !== undefined) { take(id, place.cards); continue; }
    const under = world.order.filter((x) => above(world, x).includes(id));
    if (under.length > 0) for (const x of under) take(x, world.places.get(x)!.cards);
    else take(id, world.aboutCards.get(id) ?? []);
  }
  return { cards: out, part };
}

/** Die gewählten Türme und dazu einzeln gewählte Fragen — jede Frage einmal, zuerst die der Türme. */
export function pickedPool(lib: CogitaLibrary, cards: readonly Card[], pick: { readonly towers: readonly string[]; readonly questions: readonly string[] }): PlayPool {
  const own = pick.towers.length === 0 ? { cards: [], part: new Map<string, string>() } : cardsOfTowers(lib, cards, pick.towers);
  const single = chosenCards(cards, pick.questions, (ref) => lib.byImportRef(ref, 'entity')?.id).filter((c) => !own.part.has(c.key));
  return { cards: [...own.cards, ...single], part: own.part };
}
