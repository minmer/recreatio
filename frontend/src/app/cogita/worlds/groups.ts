/**
 * 2026-12-26 — GRUPPEN VON WELTEN (documentation/COGITA-WORLDS.md, 4b): jede Welt sagt selbst, wozu sie gehört (`settings.groups`,
 * höchstens GROUPS_MAX). Es gibt keine Liste der Gruppe irgendwo: sie ist, was ihre lesbaren Welten sagen.
 * <code>
 *   Name          der mit dem jüngsten `at` unter den lesbaren Welten; umbenannt wird in allen, in denen man schreibt. Eine Zeit, die es
 *                 noch nicht gibt, zählt nicht: sonst nennte eine Welt die Gruppe für alle und für immer
 *   Mitglieder    die Welten, die sie nennen — nie eine Ergänzung (sie hat ein Zuhause und steht dort)
 *   needsBetween  wie viele Türme, Geschichten und Labore der einen etwas in der anderen brauchen (die Lage der Karte)
 * </code>
 * Rein; geprüft in `scripts/app-worlds-group-check.mjs`. Was eine Welt über sich sagt, liest `near.ts`.
 */

import { crossOf, targetWorld } from './outerRefs';
import { GROUPS_MAX, type HeightMap, type WorldGroup } from './types';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Ein Name einer Gruppe hat höchstens so viele Zeichen. */
const NAME_MAX = 120;

/** `settings.groups` lesen: jede Gruppe einmal, ohne Kennung oder Namen keine. */
export function readGroups(raw: unknown): WorldGroup[] {
  const out: WorldGroup[] = [];
  for (const one of Array.isArray(raw) ? raw : []) {
    if (!isObject(one) || out.length >= GROUPS_MAX) continue;
    const id = typeof one.id === 'string' ? one.id.trim().toLowerCase() : '';
    const name = typeof one.name === 'string' ? one.name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '';
    if (id === '' || name === '' || out.some((g) => g.id === id)) continue;
    out.push({ id, name, at: typeof one.at === 'string' ? one.at : '' });
  }
  return out;
}

/** Was eine Welt dafür sagt (`Near`). */
export interface Grouped { readonly libraryId: string; readonly groups: readonly WorldGroup[]; readonly home?: string }

export interface FoundGroup {
  readonly id: string;
  readonly name: string;
  /** Die Welten, die sie nennen (Kennungen, sortiert). */
  readonly members: readonly string[];
}

const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Die Welten einer Gruppe, in der gegebenen Reihenfolge — ohne Ergänzungen. */
export const membersOf = <W extends Grouped>(groupId: string, nears: readonly W[]): W[] =>
  nears.filter((w) => w.home === undefined && w.groups.some((g) => g.id === groupId.toLowerCase()));

/** Um so viel darf die Uhr eines anderen Geräts vorgehen. */
const AHEAD_MS = 86_400_000;

/** Alle Gruppen dieser Welten, nach Namen. */
export function groupsIn(nears: readonly Grouped[], now = Date.now()): FoundGroup[] {
  const newest = new Map<string, WorldGroup>();
  const real = (g: WorldGroup): WorldGroup => { const at = Date.parse(g.at); return Number.isFinite(at) && at <= now + AHEAD_MS ? g : { ...g, at: '' }; };
  for (const w of nears) {
    if (w.home !== undefined) continue;
    for (const g of w.groups.map(real)) {
      const had = newest.get(g.id);
      if (had === undefined || g.at > had.at || (g.at === had.at && byCode(g.name, had.name) < 0)) newest.set(g.id, g);
    }
  }
  return [...newest.values()]
    .map((g) => ({ id: g.id, name: g.name, members: membersOf(g.id, nears).map((w) => w.libraryId).sort(byCode) }))
    .sort((a, b) => a.name.localeCompare(b.name) || byCode(a.id, b.id));
}

/** Eine Welt tritt bei, oder die Gruppe heisst in ihr anders — `null`: sie sagt es schon so, oder sie hat schon GROUPS_MAX. */
export function withGroup(groups: readonly WorldGroup[], group: WorldGroup): WorldGroup[] | null {
  const had = groups.find((g) => g.id === group.id);
  if (had !== undefined) return had.name === group.name ? null : groups.map((g) => (g.id === group.id ? group : g));
  return groups.length >= GROUPS_MAX ? null : [...groups, group];
}
/** … und tritt aus. */
export const withoutGroup = (groups: readonly WorldGroup[], id: string): WorldGroup[] => groups.filter((g) => g.id !== id.toLowerCase());

/** Was `needsBetween` von einer Welt braucht (`Near`). */
export interface NeedsOf {
  readonly libraryId: string;
  readonly handle?: string;
  readonly worlds: readonly { readonly id: string; readonly handle: string }[];
  readonly map: HeightMap | null;
}

/** WER WEN BRAUCHT: Kennung → (Kennung der Welt, die sie braucht → wie viele Dinge). Nur Welten aus der Liste. */
export function needsBetween(nears: readonly NeedsOf[]): Map<string, Map<string, number>> {
  const known = new Set(nears.map((w) => w.libraryId));
  const out = new Map<string, Map<string, number>>();
  for (const w of nears) {
    if (w.map === null) continue;
    const mine = new Map<string, number>();
    for (const text of [...w.map.outer.map(([, r]) => r), ...w.map.asks]) {
      const ref = crossOf(text);
      const to = ref === null ? null : targetWorld(w, ref.handle);
      if (to !== null && to !== w.libraryId && known.has(to)) mine.set(to, (mine.get(to) ?? 0) + 1);
    }
    if (mine.size > 0) out.set(w.libraryId, mine);
  }
  return out;
}
