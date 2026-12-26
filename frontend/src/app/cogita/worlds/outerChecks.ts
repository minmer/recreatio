/**
 * 2026-12-26 — DIE PRÜFUNGEN ÜBER DIE GRENZE EINER WELT (documentation/COGITA-WORLDS.md, 4c): Befunde wie die der Kontrolle einer Welt
 * (`worldChecks.ts` WorldFinding), aus den bindenden Bezügen dieser Welt und den Höhenkarten der Nachbarn (`near.ts`).
 * <code>
 *   outerMissing   should die andere Welt hat keinen Turm dieses Namens (ihre Höhenkarte kann von gestern sein), oder diese Welt kennt keine
 *                         Welt unter diesem Namen
 *   outerLoop      must   A braucht B, und B braucht über einige Schritte wieder A: keine davon hält jemanden auf
 *   outerHidden    should jeder liest diese Welt, die andere nicht jeder
 *   outerNeed      info   was seit diesem Tag bindet (früher war es ein Angebot), je Welt eine Zeile
 * </code>
 * <b>Nur in der App, nie in der Abschrift für AI</b>: sie geht an Leser dieser Baza, die die andere vielleicht nicht kennen dürfen. Was der
 * Halter nicht lesen kann, wird nicht beurteilt. Rein; geprüft in `scripts/app-worlds-refs-check.mjs`.
 */

import { t } from '../../core/i18n';
import type { CogitaLibrary } from '../store';
import type { WorldFinding } from '../worldChecks';
import type { World } from '../worldmap/wmTypes';
import { nameKey, shortId, towerIn } from './heightRead';
import type { Near } from './near';
import { crossOf, crossText, hintNeeds, outerCoversIn, outerNeedsIn, outerNeedsOfDoc, targetWorld } from './outerRefs';
import type { OuterRef } from './types';

/** Ein bindender Bezug und wer ihn hat. */
export interface OuterUse {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  readonly sort: 'tower' | 'question' | 'story' | 'lab';
  readonly how: 'needs' | 'covers';
  readonly ref: OuterRef;
}

/** Alle bindenden Bezüge der eigenen Dinge dieser Welt. */
export function outerUses(lib: CogitaLibrary, world: World): OuterUse[] {
  const out: OuterUse[] = [];
  const nameOf = (id: string): string => { const r = lib.entry(id)?.data._ref; return typeof r === 'string' && r !== '' ? `@${r.replace(/^@/, '')}` : id; };
  const add = (id: string, label: string, sort: OuterUse['sort'], how: OuterUse['how'], refs: readonly OuterRef[]) => {
    for (const ref of refs) out.push({ id, name: nameOf(id), label, sort, how, ref });
  };
  for (const id of world.order) { const p = world.places.get(id); if (p?.outer !== undefined && lib.isOwn(id)) add(id, p.label, 'tower', 'needs', p.outer); }
  for (const e of world.entries.values()) {
    if (!e.kinds.includes('question') || world.places.has(e.id) || !lib.isOwn(e.id)) continue;
    add(e.id, e.label, 'question', 'needs', outerNeedsIn(e.refs));
    add(e.id, e.label, 'question', 'covers', outerCoversIn(e.refs));
  }
  const hints = hintNeeds(lib.settingsEntry()?.data.mapHints);
  for (const kind of ['episode', 'worksheet'] as const) {
    for (const d of lib.docs(kind)) {
      if (!lib.isOwn(d.id)) continue;
      const named = kind === 'episode' ? hints.stories : hints.labs;
      const label = typeof d.data.name === 'string' && d.data.name.trim() !== '' ? d.data.name.trim() : nameOf(d.id);
      add(d.id, label, kind === 'episode' ? 'story' : 'lab', 'needs', outerNeedsOfDoc(kind, d.data, named.get(d.id) ?? named.get(nameOf(d.id))));
    }
  }
  return out;
}

/** Was von einer Welt hier zählt (`Near`). */
export type OuterWorld = Pick<Near, 'libraryId' | 'name' | 'open' | 'handle' | 'worlds' | 'map'>;

const nodeOf = (libraryId: string, tower: string): string => `${libraryId}|${tower}`;

/**
 * DIE KREISE ZWISCHEN WELTEN: über „needs" und „outer" aller Höhenkarten die starken Komponenten; je Turm („Welt|kurze Kennung") die Nummer
 * seiner Komponente, nur für die, in denen mehr als ein Turm steht. Zwei Türme derselben Nummer brauchen einander — ein Bezug zwischen
 * ihnen hält niemanden auf. (Kreise innerhalb EINER Welt hat `readWorld` schon aufgelöst.)
 */
export function outerLoops(worlds: Iterable<OuterWorld>): ReadonlyMap<string, number> {
  const all = new Map<string, OuterWorld>();
  for (const w of worlds) if (w.map !== null) all.set(w.libraryId, w);
  /* Eine Nummer je Turm über alle Welten; die Kanten: was er braucht. */
  const names: string[] = [], base = new Map<string, number>();
  for (const w of all.values()) { base.set(w.libraryId, names.length); for (const id of w.map!.ids) names.push(nodeOf(w.libraryId, id)); }
  const edges: number[][] = names.map(() => []);
  let crossing = false;
  for (const w of all.values()) {
    const from = base.get(w.libraryId)!;
    w.map!.needs.forEach((list, i) => { for (const n of list) edges[from + i]!.push(from + n); });
    for (const [i, text] of w.map!.outer) {
      const ref = crossOf(text);
      const to = ref === null ? null : targetWorld(w, ref.handle);
      const there = to === null ? undefined : all.get(to);
      const at = there === undefined ? -1 : towerIn(there.map!, ref!.ref);
      if (at >= 0) { edges[from + i]!.push(base.get(to!)! + at); crossing = true; }
    }
  }
  const out = new Map<string, number>();
  if (!crossing) return out;
  /* Tarjan, ohne Rekursion. */
  const n = names.length;
  const index = new Int32Array(n).fill(-1), low = new Int32Array(n), on = new Uint8Array(n), next = new Int32Array(n);
  const stack: number[] = [];
  let counter = 0, loops = 0;
  for (let root = 0; root < n; root += 1) {
    if (index[root] !== -1) continue;
    const work = [root];
    index[root] = low[root] = counter; counter += 1; stack.push(root); on[root] = 1;
    while (work.length > 0) {
      const v = work[work.length - 1]!;
      if (next[v]! < edges[v]!.length) {
        const w = edges[v]![next[v]!]!;
        next[v]! += 1;
        if (index[w] === -1) { index[w] = low[w] = counter; counter += 1; stack.push(w); on[w] = 1; work.push(w); }
        else if (on[w] === 1) low[v] = Math.min(low[v]!, index[w]!);
        continue;
      }
      work.pop();
      if (work.length > 0) { const up = work[work.length - 1]!; low[up] = Math.min(low[up]!, low[v]!); }
      if (low[v] !== index[v]) continue;
      const comp: number[] = [];
      for (;;) { const w = stack.pop()!; on[w] = 0; comp.push(w); if (w === v) break; }
      if (comp.length > 1) { for (const w of comp) out.set(names[w]!, loops); loops += 1; }
    }
  }
  return out;
}

/** Hält dieser Bezug zwei Türme in einem Kreis? (`tower`: Kennung in dieser Welt, `ref`: was er verlangt.) */
export function inLoop(loops: ReadonlyMap<string, number>, here: OuterWorld, tower: string, ref: OuterRef, there: OuterWorld): boolean {
  const mine = loops.get(nodeOf(here.libraryId, shortId(tower)));
  if (mine === undefined || there.map === null) return false;
  const at = towerIn(there.map, ref.ref);
  return at >= 0 && loops.get(nodeOf(there.libraryId, there.map.ids[at]!)) === mine;
}

/**
 * DIE BEFUNDE. `nears`: was über die anderen Welten bekannt ist (`null` oder nicht darin: nicht lesbar — dann sagt die Prüfung nichts über
 * sie). `exists`: gibt es dort etwas dieses Namens, das kein Turm ist (eine Frage)? Nur wer die andere Welt offen hat, weiss es; `undefined`:
 * nicht bekannt. Eine Höhenkarte allein kennt nur Türme.
 */
export function outerFindings(
  here: OuterWorld, uses: readonly OuterUse[], nears: ReadonlyMap<string, OuterWorld | null>,
  exists: (libraryId: string, ref: string) => boolean | undefined = () => undefined
): WorldFinding[] {
  const out: WorldFinding[] = [];
  const all = new Map<string, OuterWorld>([[here.libraryId, here]]);
  for (const w of nears.values()) if (w !== null && w.libraryId !== here.libraryId) all.set(w.libraryId, w);
  const loops = outerLoops(all.values());
  const perWorld = new Map<string, OuterUse[]>();
  const said = new Set<string>();
  const add = (code: string, weight: WorldFinding['weight'], message: string, fix: string, u?: OuterUse) => {
    out.push({
      code, weight, message, fix,
      ...(u === undefined ? {} : { entity: { id: u.id, name: u.name, label: u.label }, ...(u.sort === 'tower' ? { tower: { id: u.id, name: u.name, label: u.label } } : {}) })
    });
  };
  const quoted = (u: OuterUse): string => t('worldChecks.quoted', { name: u.label });

  for (const u of uses) {
    const key = `${u.id}|${u.how}|${u.ref.handle}:${nameKey(u.ref.ref)}`;
    if (said.has(key)) continue;
    said.add(key);
    const text = crossText(u.ref);
    const to = targetWorld(here, u.ref.handle);
    if (to === null) { add('outerMissing', 'should', t('cogitaWorlds.check.missing.world', { name: quoted(u), ref: text, handle: u.ref.handle }), t('cogitaWorlds.check.missing.fix'), u); continue; }
    const there = all.get(to);
    if (to !== here.libraryId) perWorld.set(to, [...(perWorld.get(to) ?? []), u]);
    if (there === undefined || there.map === null) continue;
    if (towerIn(there.map, u.ref.ref) < 0) {
      /* Kein Turm. Ein Turm kann nur Türme brauchen; alles andere nennt vielleicht eine Frage — dann entscheidet `exists`. */
      const known = u.sort === 'tower' ? false : exists(to, u.ref.ref);
      if (known === false) add('outerMissing', 'should', t(`cogitaWorlds.check.missing.${u.how === 'covers' ? 'covers' : 'tower'}`, { name: quoted(u), ref: text, world: there.name }), t('cogitaWorlds.check.missing.fix'), u);
      continue;
    }
    if (u.sort === 'tower' && inLoop(loops, here, u.id, u.ref, there)) add('outerLoop', 'must', t('cogitaWorlds.check.loop.message', { name: quoted(u), ref: text, world: there.name }), t('cogitaWorlds.check.loop.fix'), u);
  }
  for (const [to, list] of perWorld) {
    const there = all.get(to);
    /* Ist sie für diesen Halter nicht lesbar, liest sie erst recht nicht jeder. */
    const name = there?.name ?? here.worlds.find((w) => w.id === to)?.name ?? list[0]!.ref.handle;
    if (here.open && there?.open !== true && nears.has(to)) add('outerHidden', 'should', t('cogitaWorlds.check.hidden.message', { world: name, count: list.length }), t('cogitaWorlds.check.hidden.fix'));
    const needs = list.filter((u) => u.how === 'needs');
    if (needs.length > 0) add('outerNeed', 'info', t('cogitaWorlds.check.need.message', { count: new Set(needs.map((u) => u.id)).size, world: name, name: quoted(needs[0]!), ref: crossText(needs[0]!.ref) }), t('cogitaWorlds.check.need.fix'));
  }
  return out;
}
