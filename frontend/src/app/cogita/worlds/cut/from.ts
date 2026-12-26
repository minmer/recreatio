/**
 * 2026-12-26 — WHAT A LEARNER BRINGS ALONG WHEN A WORLD WAS CUT OR JOINED (documentation/COGITA-WORLDS.md, 4d). Nothing of a learner is ever
 * moved or written anew: a world says where its things came from, and whoever learns here reads the own answers of those worlds, too.
 *
 * <code>
 *   settings.from     [{ id, at, was: { <new>: <old> } }]   `id`: the other world — or THIS one: a copy made here of a thing that went away. An
 *                     id may stand in several rows, one of them with `whole: true` when all of that world was joined into this one. `was`: a copy → what it was copied from; "h:0" → "h:3": a region of the hints of the map,
 *                     whose key is its number (`worldmap/regions/rgBuild.ts`). `apart` (joining): since when the things of `was` were two
 *   settings.before   what the rules can no longer see here since the cut (`before.ts`), a group being a question group of the model:
 *       votes         [session]              class sessions that live elsewhere now: an answer in them was a vote
 *       own           { path: [group] }      a path that lives elsewhere (or no longer leads there) → for which groups it was a tower's OWN path:
 *                                            answers given on it do not count for them
 *       covers        { group: [group] }     who proved whom, step by step, where a chain that ends here leads through a group elsewhere
 *       cards         { group: [card] }      the cards of those groups
 *       towers        { tower: { groups, builds } }, builds { tower here: [tower] }   what the old rules won along with others
 *
 *   withFrom          own progress + that of the other worlds: answers, snapshots and runs united by their ids; places by `mergePosition`
 *                     (never the picture); values: the earliest award, chapter, mark of the arena and day of the change, the highest stage
 *                     of a laboratory, else the own one — of a thing that lived in a world joined into this one: the one it had there;
 *                     suspended cards: of all of them
 *   ~gone.<key>       a value of the learner: "here only what is stored here counts for this key", for what he deleted or changed since
 *                     (the older worlds still hold it). A card asked again: <key> = ~off.<card>. Written by `learn.ts` change
 *                     A question of both sides is one card again after joining: left out on one side and asked again on the other, it stays left
 *                     out. Asked, it could take a won tower away; whoever wants it asks it again
 *   apart, side       … while it was two cards, each world had its own state of it. The better one goes on as it was: the answers of that side
 *                     (`side`: where the copies of this row lived) count as they are, those of the other one do not — put into one row they give a
 *                     state neither world had, with two mistakes in a row, or a shorter interval. All of them stay stored. Better: known longer, by
 *                     the rules of the model (own path, votes, a placement, what other questions prove); if equal, by its own answers alone
 *   ~echo.<card>      … and what a right answer proved ACROSS the border while the two were two goes on being proven, half as long as an answer of
 *                     one's own, as before (`before.ts` ECHO, `join.ts`): the answer is seen a second time under this name
 *   heldBack          which answers of a neighbour prove nothing here: what is read here already (`was`, `before.cards`), votes, a tower's
 *                     own path
 * </code>
 * What was answered under the old id of a copy counts for the copy only when it was answered before `at`: later answers there prove it by
 * "covers" as between any two worlds. Everything may be done again and again: the result is the same, and nothing of it has to be stored.
 * Pure; checked in `scripts/app-worlds-cut-check.mjs`.
 */

import { mergePosition, type AnswerRecord, type FlowPosition, type Progress } from '../../learn';
import { FORGOTTEN, gradeOf, type Snapshot } from '../../knowness';
import { goalOf, GOAL_POSITION } from '../../learnNext/goal';
import type { CogitaLibrary } from '../../store';
import { groupId, readGroup } from '../../variants';
import { MEASURE_SINCE_KEY, PLACED_PREFIX, type ModelWorld } from '../../worldmap/model';
import { DAY, groupStateOf, reachAt, type Classified, type Seed } from '../../worldmap/model/evidence';
import type { RunRecord } from '../../worldmap/wmRuns';
import type { CameFrom } from '../near';
import { PICTURE_FLOW } from '../types';
import { ECHO, type BeforeCut } from './before';
import { idsAnywhere, isId, swapIds } from './refs';

export { beforeData, farIds, readBefore, readFrom, type BeforeCut } from './before';

/* -- Progress ------------------------------------------------------------------------------------------------------------------ */

export interface FromIn {
  /** The world he learns in. */
  readonly libraryId: string;
  readonly from: readonly CameFrom[];
  /** His own progress in the worlds of `from` (`learn.ts` readOwn), as stored there; what cannot be read is missing. */
  readonly others: ReadonlyMap<string, Progress>;
  /** Is this id a thing of this world (or of its sources), or one the old rules read (`farIds(before)`)? Absent: everything is kept. */
  readonly has?: (id: string) => boolean;
  /** What the rules of before still read (`before.ts`): the names with `ECHO`. */
  readonly before?: BeforeCut | null;
  /** The group of variants an answer belongs to; absent: the card itself. A vote in a lesson? */
  readonly unit?: (a: AnswerRecord) => string;
  readonly isVote?: (via: string) => boolean;
  /** The towers a question belongs to; does a path (`via`) lead to one of them (its answers do not count there)? */
  readonly towersOf?: (question: string) => readonly string[];
  readonly leadsTo?: (via: string, towers: readonly string[]) => boolean;
  /** The questions this one covers. */
  readonly coversOf?: (question: string) => readonly string[];
}

/** … only what is stored here counts for this key. */
export const GONE = '~gone.';
/** The key of a suspended card, for `GONE`. */
export const offKey = (card: string): string => `~off.${card}`;

const REGION = /^(~rank\.|~chapter\.)(.+?)(\.since)?$/;
const EARLIEST = ['~award.', '~chapter.', '~gave.', '~rules.'] as const;
const HIGHEST = '~labstage.';
/** Does this value only ever go one way (a date the earliest, a stage the highest)? */
export const growsOnly = (key: string): boolean => key.startsWith(HIGHEST) || EARLIEST.some((p) => key.startsWith(p));
/** Two values of one key: `withChanges` of `learn.ts`; otherwise the first one stays. */
export const mergedValue = (key: string, first: number, other: number): number => (!growsOnly(key) ? first : key.startsWith(HIGHEST) ? Math.max(first, other) : Math.min(first, other));

const ms = (at: string): number => { const n = Date.parse(at); return Number.isFinite(n) && n !== 0 ? n : Infinity; };

/** What tells the record of a copy from the one it was made of: the same every time. */
const tagOf = (text: string): string => [...idsAnywhere(text)].join('').slice(-8);

/** One row turned round: old id → its copies here, old region → region here. */
interface Turned { readonly ids: ReadonlyMap<string, readonly string[]>; readonly regions: ReadonlyMap<string, string> }
const TURNED = new WeakMap<object, Turned>();
function turned(was: Readonly<Record<string, string>>): Turned {
  let t = TURNED.get(was);
  if (t === undefined) {
    const ids = new Map<string, string[]>();
    const regions = new Map<string, string>();
    for (const [now, old] of Object.entries(was)) {
      if (!isId(now)) { regions.set(old, now); continue; }
      const l = ids.get(old); if (l === undefined) ids.set(old, [now]); else l.push(now);
    }
    t = { ids, regions };
    TURNED.set(was, t);
  }
  return t;
}

/** The own progress of this world with what the worlds it came from hold. The same object when they hold nothing. */
export function withFrom(own: Progress, i: FromIn): Progress {
  if (i.from.length === 0) return own;
  const answers = new Map(own.answers);
  const snapshots = new Map(own.snapshots);
  const positions = new Map(own.positions);
  const runs = new Map(own.runs);
  const values: Record<string, number> = { ...own.values };
  const suspended = new Set(own.suspended);
  const mine = i.libraryId.toLowerCase();
  const has = i.has ?? (() => true);
  /** Here only what is stored here counts … a newer one of the worlds has said so … a newer one of the worlds gave it. */
  const alone = (k: string): boolean => own.values[GONE + k] !== undefined;
  const closed = new Set<string>(), given = new Set<string>();
  const snapKey = (s: Snapshot) => (s.direction === '' ? s.question : `${s.question}|${s.direction}`);
  /** A question of both sides whose copy here is still left out, while its original was asked again over there. */
  const copyOff = (card: string): boolean => i.from.some((f) => {
    const copy = f.id.toLowerCase() === mine ? swapIds(card, (id) => (isId(id) ? f.was[id] : undefined)) : card;
    return copy !== card && !alone(offKey(copy)) && (own.suspended.has(copy) || own.suspended.has(card));
  });
  /** Answers to a copy that fell together with its original, and the side it lived on. */
  const came = new Map<string, 'a' | 'b'>();
  const putAnswer = (a: AnswerRecord) => { if (!answers.has(a.id)) answers.set(a.id, a); };
  const putSnap = (s: Snapshot) => { const k = snapKey(s); const had = snapshots.get(k); if (had === undefined || had.at < s.at) snapshots.set(k, s); };
  const putPlace = (p: FlowPosition) => { positions.set(p.flow, mergePosition(positions.get(p.flow), p)); };

  for (const f of i.from) {
    const self = f.id.toLowerCase() === mine;
    const p = self ? own : i.others.get(f.id);
    if (p === undefined) continue;
    const { ids, regions } = turned(f.was);
    const until = ms(f.at);
    /** The copies a text names under their old id: each text with one of them in its place. */
    const copiesOf = (text: string): string[] => {
      if (ids.size === 0 || text.length < 36) return [];
      const found = [...idsAnywhere(text)].filter((x) => ids.has(x));
      return found.length === 0 ? [] : ids.get(found[0]!)!.map((_, n) => swapIds(text, (x) => { const l = ids.get(x); return l === undefined ? undefined : l[n] ?? l[0]; }));
    };
    const known = (text: string): boolean => !self && (text.length < 36 || [...idsAnywhere(text)].every(has));

    let oldest: AnswerRecord | null = null;
    for (const a of p.answers.values()) {
      if (oldest === null || a.at < oldest.at) oldest = a;
      if (known(a.key)) putAnswer(a);
      if (a.at < until) copiesOf(a.key).forEach((key, n) => {
        const id = `${a.id}~${tagOf(key)}`;
        if (f.side !== undefined) came.set(id, f.side);
        putAnswer({ ...a, id, key, question: copiesOf(a.question)[n] ?? a.question });
      });
    }
    /* His first answer stays, whatever it was about: before it there was nothing to honour (`worldmap/model/fromWorld.ts` sinceWithProofs). */
    if (!self && oldest !== null) putAnswer(oldest);
    for (const s of p.snapshots.values()) {
      if (known(s.question)) putSnap(s);
      if (s.at < until) for (const question of copiesOf(s.question)) putSnap({ ...s, question });
    }
    for (const r of p.runs.values()) {
      if (known(r.place) && !runs.has(r.id)) runs.set(r.id, r);
      copiesOf(r.place).forEach((place) => { const id = `${r.id}~${tagOf(place)}`; if (!runs.has(id)) runs.set(id, { ...r, id, place } satisfies RunRecord); });
    }
    for (const pos of p.positions.values()) {
      if (pos.flow === PICTURE_FLOW) continue;
      if (pos.flow.startsWith('goal:')) {
        if (self || pos.flow !== GOAL_POSITION(f.id)) continue;
        const goal = goalOf(f.id, p.positions);
        const id = goal === null ? undefined : goal.kind === 'region' && goal.id.startsWith('h:') ? regions.get(goal.id) : has(goal.id) ? goal.id : undefined;
        if (goal !== null && id !== undefined) putPlace({ ...pos, flow: GOAL_POSITION(i.libraryId), step: `${goal.kind}:${id}` });
        continue;
      }
      if (known(pos.flow)) putPlace(pos);
      if (pos.at < until) {
        for (const flow of copiesOf(pos.flow)) putPlace({ ...pos, flow, ...(pos.inside === undefined ? {} : { inside: pos.inside.map((x) => ({ ...x, flow: copiesOf(x.flow)[0] ?? x.flow })) }) });
      }
    }
    /** What a key there is here. The number of a region says nothing in another world: only what the cut noted. */
    const hereOf = (k: string): string | undefined => {
      const region = REGION.exec(k);
      if (region === null || !region[2]!.startsWith('h:')) return known(k) ? k : undefined;
      const now = self ? undefined : regions.get(region[2]!);
      return now === undefined ? undefined : `${region[1]}${now}${region[3] ?? ''}`;
    };
    /** Of a thing: in a world that was joined into this one it lived there, and what it had there is the newer word. */
    const lived = (k: string): boolean => f.whole === true && !self && !given.has(k) && (k.length >= 36 || REGION.test(k));
    const gone = self ? [] : Object.keys(p.values).filter((k) => k.startsWith(GONE)).map((k) => k.slice(GONE.length));
    for (const there of gone) {
      const k = hereOf(there);
      if (k === undefined || alone(k) || closed.has(k) || !lived(k)) continue;
      if (!k.startsWith('~off.')) delete values[k]; else if (!copyOff(k.slice(5))) suspended.delete(k.slice(5));
    }
    for (const [there, v] of Object.entries(p.values)) {
      if (there.startsWith(GONE)) continue;
      const k = hereOf(there);
      if (k !== undefined && !self && !alone(k) && !closed.has(k)) {
        const had = values[k];
        values[k] = had === undefined || !Number.isFinite(had) || (lived(k) && !growsOnly(k)) ? v : mergedValue(k, had, v);
        given.add(k);
      }
      if (!REGION.test(there)) for (const c of copiesOf(there)) if (values[c] === undefined && !alone(c) && !closed.has(c)) values[c] = v;
    }
    /* Suspended cards: of every world, but for those asked again since. */
    for (const there of p.suspended) for (const card of [...(known(there) ? [there] : []), ...copiesOf(there)]) if (!alone(offKey(card)) && !closed.has(offKey(card))) suspended.add(card);
    /* What was deleted there counts for the worlds that are older still. */
    for (const there of gone) for (const k of [hereOf(there), ...copiesOf(there)]) if (k !== undefined && (f.whole !== true || k.length >= 36 || REGION.test(k))) closed.add(k);
  }
  const two = i.from.filter((f) => f.apart !== undefined);
  if (two.length > 0) { const echoes = echoesIn(answers, two, i); betterSide(answers, came, two, values, i); for (const a of echoes) answers.set(a.id, a); }
  return { answers, snapshots, positions, runs, values, suspended };
}

/* -- Proofs of neighbours -------------------------------------------------------------------------------------------------------- */

export interface HeldBackIn {
  readonly from: readonly CameFrom[];
  readonly before: BeforeCut | null;
  /** The answers read here (`withFrom`): what one of them proved before the cut is known already (`before.covers`). */
  readonly answers: Pick<ReadonlyMap<string, unknown>, 'has'>;
  /** His model of this world (`worldmap/learnerTowers.ts` learnerModel, still without the proofs). */
  readonly model: Pick<ModelWorld, 'questionGroups' | 'covers' | 'pathTargets' | 'groups'>;
  /** The names a thing of this world goes by in a proof (`heightRead.ts` nameKey: of its id and of its lasting name). */
  readonly namesOf: (id: string) => readonly string[];
  /** … and the other way round: the question here of such a name (`worlds/beside.ts` questionNamed). */
  readonly question: (name: string) => string | undefined;
  /** Is this `via` a class session of this world? */
  readonly isVote?: (via: string) => boolean;
}

/** WHICH ANSWERS OF A NEIGHBOUR PROVE NOTHING HERE (`proofs.ts` collectProofs, its last parameter). */
export function heldBack(i: HeldBackIn): (a: { readonly question: string; readonly at: number; readonly via?: string; readonly id?: string; readonly key?: string }, name: string) => boolean {
  const here = new Map<string, { readonly until: number; readonly now: string; readonly names: ReadonlySet<string> }[]>();
  for (const f of i.from) {
    for (const [now, old] of Object.entries(f.was)) {
      if (!isId(now)) continue;
      const l = here.get(old) ?? [];
      l.push({ until: ms(f.at), now, names: new Set(i.namesOf(now)) });
      here.set(old, l);
    }
  }
  const groupsOf = (name: string): readonly string[] => { const q = i.question(name); return q === undefined ? [] : i.model.questionGroups.get(q) ?? []; };
  /* What a question that lives elsewhere now proved here before the cut, also through a card he suspended since: read already, or left out with it. */
  const closed = new Map<string, ReadonlySet<string>>();
  const provedBy = (far: string): ReadonlySet<string> => {
    let s = closed.get(far);
    if (s === undefined) {
      const seen = new Set<string>(), todo = [far];
      while (todo.length > 0) { const g = todo.pop()!; if (seen.has(g)) continue; seen.add(g); todo.push(...i.before?.covers.get(g) ?? [], ...i.model.covers.get(g) ?? []); }
      s = seen;
      closed.set(far, s);
    }
    return s;
  };
  return (a, name) => {
    /* A copy has these answers itself, and what they proved with them. */
    for (const x of here.get(a.question) ?? []) {
      if (a.at >= x.until) continue;
      if (x.names.has(name)) return true;
      const far = a.key === undefined ? undefined : i.before?.cards.get(swapIds(a.key, (id) => (id === a.question ? x.now : undefined)));
      const from = i.model.questionGroups.get(x.now) ?? (far === undefined ? [] : [far]);
      if (from.length > 0 && groupsOf(name).some((g) => from.some((y) => provedBy(y).has(g)))) return true;
    }
    const far = a.key === undefined ? undefined : i.before?.cards.get(a.key);
    if (far !== undefined && a.id !== undefined && i.answers.has(a.id)) { const proved = provedBy(far); if (groupsOf(name).some((g) => proved.has(g))) return true; }
    const via = (a.via ?? '').trim();
    if (via === '') return false;
    if (i.isVote?.(via) === true || i.before?.votes.has(via) === true) return true;
    /* A tower's own path: nothing answered on it counts for that tower. */
    const own = i.before?.own.get(via), leads = i.model.pathTargets.get(via);
    return (own !== undefined || leads !== undefined) && groupsOf(name).some((g) => own?.has(g) === true || (leads !== undefined && i.model.groups.get(g)?.towers.some((t) => leads.has(t)) === true));
  };
}

/* -- Two that are one again ------------------------------------------------------------------------------------------------------ */

/** What `withFrom` asks of the world itself: which variants are one, which `via` is a lesson, which path leads where. */
export const unitsIn = (lib: Pick<CogitaLibrary, 'entry'>): Pick<FromIn, 'unit' | 'isVote' | 'towersOf' | 'leadsTo' | 'coversOf'> => {
  const read = new Map<string, readonly string[]>();
  const named = (id: string, field: string): readonly string[] => {
    const k = `${field}:${id}`;
    let l = read.get(k);
    if (l === undefined) { const v = lib.entry(id)?.data[field]; l = v === undefined ? [] : [...idsAnywhere(JSON.stringify(v))]; read.set(k, l); }
    return l;
  };
  const about = (id: string): readonly string[] => named(id, 'about');
  /* Where a path leads: to the towers it names, and to those its questions are about. */
  const ends = new Map<string, ReadonlySet<string>>();
  const endsOf = (flow: string, data: unknown): ReadonlySet<string> => {
    let s = ends.get(flow);
    if (s === undefined) { s = new Set([...idsAnywhere(JSON.stringify(data))].flatMap((id) => [id, ...about(id)])); ends.set(flow, s); }
    return s;
  };
  return {
    unit: (a) => { const g = readGroup(lib.entry(a.question.split(':')[0]!)?.data.group); return g === undefined ? a.key : groupId(g); },
    isVote: (via) => isId(via) && lib.entry(via)?.kind === 'classsession',
    towersOf: about,
    coversOf: (q) => named(q, 'covers'),
    leadsTo: (via, towers) => { const flow = isId(via) ? lib.entry(via) : undefined; return flow?.kind === 'flow' && towers.some((t) => endsOf(via, flow.data).has(t)); }
  };
};

const spanOf = (f: CameFrom): readonly [number, number] => [Date.parse(f.apart ?? '') || 0, ms(f.at)];

/** What was answered right while the two were two, once more under the name that says what it proved on the other side. */
function echoesIn(answers: ReadonlyMap<string, AnswerRecord>, rows: readonly CameFrom[], i: FromIn): AnswerRecord[] {
  const cards = i.before?.cards;
  if (cards === undefined || ![...cards.keys()].some((k) => k.startsWith(ECHO))) return [];
  const spans = rows.map(spanOf), out: AnswerRecord[] = [];
  for (const a of answers.values()) {
    if (gradeOf(a.correctness) !== 'correct' || !cards.has(ECHO + a.key) || !spans.some(([since, until]) => a.at >= since && a.at < until)) continue;
    const { via, ...rest } = a;
    if (via !== undefined && (via === 'podglad' || i.before!.votes.has(via.trim()) || i.isVote?.(via.trim()) === true)) continue;
    out.push({ ...rest, id: `${a.id}~0`, key: ECHO + a.key });
  }
  return out;
}

/** How long a question is known by these answers, by what the other side answered right and by a placement (`worldmap/model/evidence.ts`). */
function knownFor(list: readonly AnswerRecord[], beside: readonly AnswerRecord[], values: Readonly<Record<string, number>>, i: FromIn): readonly [number, number] {
  const towers = [...new Set([...list, ...beside].flatMap((a) => i.towersOf?.(a.question.split(':')[0]!) ?? []))];
  const read = (a: AnswerRecord, covered: boolean): Classified[] => {
    const via = (a.via ?? '').trim();
    if (via === 'podglad' || (via !== '' && (i.isVote?.(via) === true || i.before?.votes.has(via) === true || i.leadsTo?.(via, towers) === true))) return [];
    return [{ at: a.at, correctness: a.correctness, source: 'review', via, ...(covered ? { covered } : {}) }];
  };
  const seeds: Seed[] = towers.flatMap((t) => { const at = values[`${PLACED_PREFIX}${t}`] ?? 0; return at > 0 ? [{ at: Math.max(at, values[MEASURE_SINCE_KEY] ?? 0), interval: DAY }] : []; });
  const { held } = groupStateOf('', [...list.flatMap((a) => read(a, false)), ...beside.flatMap((a) => (gradeOf(a.correctness) === 'correct' ? read(a, true) : []))], {}, seeds);
  return [held?.knownUntil ?? 0, reachAt(held?.real ?? null, FORGOTTEN)];
}

/** Which right answers proved a question besides its own: by its id, or by the name of its group (`before.covers`). */
function proving(answers: ReadonlyMap<string, AnswerRecord>, i: FromIn): ReadonlyMap<string, readonly AnswerRecord[]> {
  const closed = new Map<string, ReadonlySet<string>>(), out = new Map<string, AnswerRecord[]>();
  const provedBy = (a: AnswerRecord): ReadonlySet<string> => {
    let s = closed.get(a.key);
    if (s === undefined) {
      const seen = new Set<string>(), todo = [...i.coversOf?.(a.question.split(':')[0]!) ?? []];
      while (todo.length > 0) { const q = todo.pop()!; if (seen.has(q)) continue; seen.add(q); todo.push(...i.coversOf?.(q) ?? []); }
      for (const card of [a.key, ECHO + a.key]) { const far = i.before?.cards.get(card); if (far !== undefined) for (const g of i.before!.covers.get(far) ?? []) seen.add(g); }
      s = seen;
      closed.set(a.key, s);
    }
    return s;
  };
  for (const a of answers.values()) if (gradeOf(a.correctness) === 'correct') for (const q of provedBy(a)) { const l = out.get(q); if (l === undefined) out.set(q, [a]); else l.push(a); }
  return out;
}

/** Of a question that was in both worlds, the answers of the side where it was known longer; those of the other side leave the view. */
function betterSide(answers: Map<string, AnswerRecord>, came: ReadonlyMap<string, 'a' | 'b'>, rows: readonly CameFrom[], values: Readonly<Record<string, number>>, i: FromIn): void {
  const unit = i.unit ?? ((a: AnswerRecord) => a.key);
  const proved = proving(answers, i);
  for (const apart of [...new Set(rows.filter((f) => f.side !== undefined).map((f) => f.apart!))].sort()) {
    const its = rows.filter((f) => f.side !== undefined && f.apart === apart);
    const since = Date.parse(apart) || 0, until = Math.max(...its.map((f) => ms(f.at)));
    const copies = new Map(its.flatMap((f) => Object.keys(f.was).filter(isId).map((id) => [id, f.side!] as const)));
    if (copies.size === 0) continue;
    const units = new Map<string, { readonly first: AnswerRecord[]; readonly a: AnswerRecord[]; readonly b: AnswerRecord[] }>();
    for (const a of answers.values()) {
      const twin = [...idsAnywhere(a.key)].find((id) => copies.has(id));
      if (twin === undefined || a.at >= until) continue;
      const u = unit(a), s = units.get(u) ?? { first: [], a: [], b: [] };
      units.set(u, s);
      const side = came.get(a.id) ?? (copies.get(twin) === 'a' ? 'b' : 'a');
      (a.at < since ? s.first : s[side]).push(a);
    }
    for (const [u, { first, a, b }] of units) {
      if (a.length + b.length === 0) continue;
      const others = [...new Set([u, ...[...a, ...b].map((x) => x.question.split(':')[0]!)].flatMap((q) => proved.get(q) ?? []))].filter((x) => x.at < until);
      const ofA = knownFor([...first, ...a], [...b, ...others], values, i), ofB = knownFor([...first, ...b], [...a, ...others], values, i);
      const less = (ofB[0] - ofA[0] || ofB[1] - ofA[1]) > 0 ? a : b;
      for (const x of less) answers.delete(x.id);
    }
  }
}
