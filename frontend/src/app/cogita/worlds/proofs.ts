/**
 * 2026-12-26 — EINE ANTWORT IN EINER WELT BEWEIST ETWAS IN EINER ANDEREN (documentation/COGITA-WORLDS.md, 4c). Eine Frage nennt in "covers",
 * was eine richtige Antwort dort beweist („@@mathe:@fractions/add"); ihre Höhenkarte führt es auf (`HeightMap.proves`). Hier wird gesammelt,
 * was der Lernende in den Nachbarn beantwortet hat — <b>der Nachbar selbst wird nie geladen</b>, nur seine Höhenkarte und die eigenen Antworten.
 *
 * <code>
 *   gespeichert    ist die Antwort nur einmal, dort, wo sie gegeben wurde. Hier steht bloss, dass und wann sie etwas beweist (`TowerPicture.in`)
 *   zählt          jede richtige Antwort (auch auf Wegen, in Laboren, Geschichten, in der Arena), mit ihrer Zeit; hier wie eine mitbewiesene
 *                  Antwort (`COVER_SHARE`). Eine falsche nimmt nichts weg: sie kommt hier nie an
 *   zählt nicht    eine Abstimmung (`via` = eine Klassensitzung jener Welt), die Vorschau (`via: 'podglad'`)
 *   weiter         beweist die bewiesene Frage selbst etwas in einer dritten Welt, gilt es dort auch — höchstens STEPS Grenzen weit
 *   nur das Neue   je Nachbar eine Marke (`TowerPicture.from`) und das Zeichen dessen, was er hier beweist: ändert es sich (ein Autor hat ein
 *                  "covers" gesetzt oder gelöscht), wird er von Anfang an gelesen
 *   unlesbar       ein Nachbar, den dieser Halter nicht (mehr) liest, behält hier, was er bewies
 * </code>
 * Rein bis auf `read`; geprüft in `scripts/app-worlds-pictures-check.mjs`.
 */

import { gradeOf } from '../knowness';
import { fnv1a } from '../worldmap/wmLayout';
import type { Proven } from '../worldmap/model';
import { longId, nameKey, shortId } from './heightRead';
import type { Near } from './near';
import { crossOf, targetWorld } from './outerRefs';
import { IN_MAX, IN_PER_QUESTION, type HeightMap, type TowerPicture } from './types';

/** So viele Grenzen weit wird ein Beweis verfolgt. */
export const STEPS = 3;

/** Was von einem Nachbarn hier zählt. */
export type ProvingWorld = Pick<Near, 'libraryId' | 'handle' | 'worlds' | 'map' | 'sessions'> & Partial<Pick<Near, 'movedTo' | 'home' | 'from'>>;

/** Ein Nachbar, der hier etwas beweist: Frage (kurze Kennung) → was sie hier beweist (`nameKey`). */
export interface Proving { readonly near: ProvingWorld; readonly what: ReadonlyMap<string, readonly string[]>; readonly sign: string }

const ROWS = new WeakMap<HeightMap, ReadonlyMap<string, readonly string[]>>();
/** Was eine Frage beweist, unter ihrer Kennung und unter ihrem Namen. */
function rowsOf(map: HeightMap): ReadonlyMap<string, readonly string[]> {
  let r = ROWS.get(map);
  if (r === undefined) {
    const made = new Map<string, readonly string[]>();
    map.proves.forEach(([q, refs], i) => { made.set(q, refs); const name = map.provesRefs?.[i] ?? ''; if (name !== '' && !made.has(nameKey(`@${name}`))) made.set(nameKey(`@${name}`), refs); });
    r = made;
    ROWS.set(map, r);
  }
  return r;
}

/** WER HIER ETWAS BEWEIST — auch über eine dritte Welt. Ein Name gilt immer in der Welt, die ihn schrieb. */
export function provingInto(target: string, nears: Iterable<ProvingWorld>): Proving[] {
  /* 4a — an addition proves nothing in its own home, nor does anything through it: here, so that the map and the quiet run keep the same rule. */
  const all = new Map([...nears].filter((n) => n.home === undefined || n.home !== target.toLowerCase()).map((n) => [n.libraryId, n] as const));
  const out: Proving[] = [];
  /* 2026-12-26 (4d) — a world that was cut: what a name meant there may live where its parts went. */
  const homes = (id: string): string[] => { const list = [id]; for (let i = 0; i < list.length && list.length < 40; i += 1) for (const x of all.get(list[i]!)?.movedTo ?? []) if (!list.includes(x)) list.push(x); return list; };
  for (const near of all.values()) {
    if (near.libraryId === target || near.map === null) continue;
    const what = new Map<string, readonly string[]>();
    for (const [q, refs] of near.map.proves) {
      const names = new Set<string>(), seen = new Set<string>([`${near.libraryId}|${q}`]);
      let at: { readonly world: ProvingWorld; readonly refs: readonly string[] }[] = [{ world: near, refs }];
      for (let step = 0; step < STEPS && at.length > 0; step += 1) {
        const next: typeof at = [];
        for (const { world, refs: list } of at) {
          for (const text of list) {
            const ref = crossOf(text);
            const to = ref === null ? null : targetWorld(world, ref.handle);
            if (ref === null || to === null) continue;
            const name = nameKey(ref.ref);
            for (const home of homes(to)) {
              if (home === target) { names.add(name); continue; }
              if (seen.has(`${home}|${name}`)) continue;
              seen.add(`${home}|${name}`);
              const there = all.get(home);
              const more = there?.map == null ? undefined : rowsOf(there.map).get(name);
              if (more !== undefined) next.push({ world: there!, refs: more });
            }
          }
        }
        at = next;
      }
      if (names.size > 0) what.set(q, [...names].sort());
    }
    /* 4d — a world that was joined with another one since: its answers count with it, so it is read from the beginning. */
    const old = (near.from ?? []).map((f) => f.id).filter((id) => id !== near.libraryId).sort();
    if (what.size > 0) out.push({ near, what, sign: fnv1a(JSON.stringify([...what].sort((a, b) => (a[0] < b[0] ? -1 : 1)))).toString(36) + (old.length === 0 ? '' : `.${fnv1a(old.join()).toString(36)}`) });
  }
  return out.sort((a, b) => (a.near.libraryId < b.near.libraryId ? -1 : 1));
}

/** Eine Antwort, soweit sie hier zählt (`AnswerRecord`). */
export interface GivenAnswer { readonly question: string; readonly at: number; readonly correctness: number; readonly via?: string }

/** Beweist diese Antwort überhaupt etwas? */
const counts = (a: GivenAnswer, near: ProvingWorld): boolean =>
  gradeOf(a.correctness) === 'correct' && Number.isFinite(a.at) && a.at > 0 && a.via !== 'podglad' && !(a.via !== undefined && near.sessions.has(a.via.trim()));

/** Was seit einer Marke in einer Welt beantwortet wurde (`learn.ts` readOwn) — `null`: nicht zu erreichen, dann bleibt, was war. */
export type ReadAnswers = (libraryId: string, since: string | null) => Promise<{ readonly answers: readonly GivenAnswer[]; readonly now: string } | null>;

/**
 * … und in den Welten, aus denen sie kam (4d, `settings.from`): was dort beantwortet wurde, als ihre Fragen noch dort lagen, zählt mit ihr.
 * `null`, sobald eine davon nicht zu erreichen ist — die Marke gälte sonst auch für sie.
 */
export async function readWithOld(near: Pick<Near, 'libraryId' | 'from'> | undefined, libraryId: string, since: string | null, read: ReadAnswers): ReturnType<ReadAnswers> {
  const all = await Promise.all([...new Set([libraryId, ...(near?.from ?? []).map((f) => f.id)])].map((id) => read(id, since)));
  if (all.length === 1) return all[0]!;
  const got = all.filter((r) => r !== null);
  return got.length < all.length ? null : { answers: got.flatMap((r) => r.answers), now: got.map((r) => r.now).reduce((a, b) => (a < b ? a : b)) };
}

export interface Collected { readonly proofs: Pick<TowerPicture, 'from' | 'in'>; /** Alle Nachbarn, die hier etwas beweisen, waren zu lesen. */ readonly whole: boolean }

/**
 * WAS DIE NACHBARN HIER BEWEISEN. `had`: was schon im Bild steht. `silent`: lesbar, mit Höhenkarte, und sie beweist hier nichts (mehr) — nur dann
 * geht fort, was sie bewies. `heldBack`: was hier trotzdem nichts beweist (eine geschnittene Welt: `cut/from.ts`).
 */
export async function collectProofs(proving: readonly Proving[], silent: (short: string) => boolean, had: Pick<TowerPicture, 'from' | 'in'> | null, read: ReadAnswers, heldBack?: (a: GivenAnswer, name: string) => boolean): Promise<Collected> {
  const from: [string, string, string][] = [];
  const list = new Map<number, [string, number][]>();
  const hadIn = (index: number): [string, number][] => (had?.in ?? []).filter(([, , i]) => i === index).map(([q, at]) => [q, at]);
  const now = new Set(proving.map((p) => shortId(p.near.libraryId)));
  had?.from.forEach((row, i) => { if (!now.has(row[0]) && !silent(row[0])) { list.set(from.length, hadIn(i)); from.push([row[0], row[1], row[2]]); } });
  let whole = true;
  for (const p of proving) {
    const id = shortId(p.near.libraryId);
    const old = had?.from.findIndex(([x]) => x === id) ?? -1;
    const row = old < 0 ? undefined : had!.from[old]!;
    const goesOn = row !== undefined && row[2] === p.sign;
    const got = await read(p.near.libraryId, goesOn && row[1] !== '' ? row[1] : null);
    if (got === null) {
      whole = false;
      if (row !== undefined) { list.set(from.length, hadIn(old)); from.push([row[0], row[1], row[2]]); }
      continue;
    }
    const mine = goesOn ? hadIn(old) : [];
    for (const a of got.answers) if (counts(a, p.near)) for (const name of p.what.get(shortId(a.question)) ?? []) if (heldBack?.(a, name) !== true) mine.push([name, Math.floor(a.at / 1000)]);
    list.set(from.length, mine);
    from.push([id, got.now, p.sign]);
  }
  /* Jeder Beweis einmal; je Frage und Welt die jüngsten IN_PER_QUESTION, im Ganzen die jüngsten IN_MAX. */
  const all: [string, number, number][] = [];
  for (const [index, mine] of list) {
    const by = new Map<string, Set<number>>();
    for (const [q, at] of mine) { const s = by.get(q); if (s === undefined) by.set(q, new Set([at])); else s.add(at); }
    for (const [q, ats] of by) for (const at of [...ats].sort((a, b) => b - a).slice(0, IN_PER_QUESTION)) all.push([q, at, index]);
  }
  all.sort((a, b) => b[1] - a[1] || a[2] - b[2] || (a[0] < b[0] ? -1 : 1));
  return { proofs: { from, in: all.slice(0, IN_MAX) }, whole };
}

/** … als Beweise für das Modell der Türme (`ModelOptions.proven`). `resolve`: ein Name dieser Welt → die Kennung der Frage. */
export function provenOf(proofs: Pick<TowerPicture, 'from' | 'in'>, resolve: (name: string) => string | undefined): Proven {
  const out = new Map<string, { at: number; source: string }[]>();
  for (const [name, at, index] of proofs.in) {
    const id = resolve(name);
    const row = proofs.from[index];
    if (id === undefined || row === undefined) continue;
    const l = out.get(id) ?? [];
    l.push({ at: at * 1000, source: longId(row[0]) });
    out.set(id, l);
  }
  for (const l of out.values()) l.sort((a, b) => a.at - b.at || (a.source < b.source ? -1 : 1));
  return out;
}
