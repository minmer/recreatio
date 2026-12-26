/**
 * 2026-12-26 — WHAT OF A LEARNER'S RECORDS MAY BE STORED WITH THE HOME (documentation/COGITA-WORLDS.md, 4a). Who learns in the joined view
 * leaves records in two bases. Those of the home may be read by people who cannot open the addition (a teacher of the home's area), so here
 * stands an ALLOW-LIST: a record goes to the home only when everything in it is known to the home without the addition. Whatever is not
 * understood — a new sort of place, a new field, an id nobody knows — goes to the addition.
 * <code>
 *   answer      by its card. A question of the home goes home, field by field: `via`, `branch`, `about`, `tags`, `params`, `seed`, `given`
 *               only when the home knows all of it. With the `lead` of an answer the home does not have: to the addition
 *   suspended   by its card key (`template:entry`)
 *   place       a story, a path, a laboratory, its bench and its strip of the home; never a place of the map, the goal, the ways, a picture
 *   value       what names a thing of the home (`~placed.`, `~gave.`, `~labstage.`) and the person's own settings, which name nothing
 *               (`~spacing.`, `~stack`, `~world.`, `~implied.off`, `~rules.`). Ranks, chapters, days, badges, points: the addition
 *   run         of a tower of the home
 * </code>
 * Pure: `HomeKnows` is asked, no store. Checked in `scripts/app-worlds-trace-check.mjs`; used by `joinedLearner.ts` only.
 */

import type { AnswerRecord, FlowPosition } from '../learn';
import type { RunRecord } from '../worldmap/wmRuns';
import { UUIDS } from './cut/refs';

/** What the home knows by itself. The answers come from `joined.ts` (`homeKnows`). */
export interface HomeKnows {
  /** An entry of the home, or of what the home itself draws from. */
  id(id: string): boolean;
  /** A lasting name of the home which is not also one of the addition. */
  name(name: string): boolean;
  /** An entry or a lasting name of the addition. */
  theirs(idOrName: string): boolean;
  /** A step, a goal, a task … that is called so in the addition and not in the home. */
  word(word: string): boolean;
  /** Does this text stand in the data of this entry of the home? */
  says(entry: string, text: string): boolean;
}

const uuidsIn = (text: string): string[] => text.match(UUIDS) ?? [];
/** "@name" and "@@world:@name" as they stand in a text. */
const NAMES = /@{1,2}[\p{L}\p{N}][^\s|"'<>,;\\\])}]*/gu;
const WORDS = /[^\p{L}\p{N}_-]+/u;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Every id and name in this value — keys, too — is one of the home, and (`words`) no word is one only the addition has. */
function fits(v: unknown, k: HomeKnows, words = true, deep = 0): boolean {
  if (deep > 40) return false;
  if (typeof v === 'string') {
    if (uuidsIn(v).some((id) => !k.id(id))) return false;
    if ((v.match(NAMES) ?? []).some((n) => n.startsWith('@@') || !k.name(n))) return false;
    return !words || !v.replace(UUIDS, ' ').split(WORDS).some((w) => w !== '' && k.word(w));
  }
  if (Array.isArray(v)) return v.every((x) => fits(x, k, words, deep + 1));
  if (isObject(v)) return Object.entries(v).every(([key, x]) => fits(key, k, words, deep + 1) && fits(x, k, words, deep + 1));
  return v === null || v === undefined || typeof v === 'number' || typeof v === 'boolean';
}

/** The learner's own words: only what names something of the addition is kept out. */
const quiet = (v: unknown, k: HomeKnows): boolean => {
  const text = typeof v === 'string' ? v : JSON.stringify(v) ?? '';
  return !uuidsIn(text).some((id) => !k.id(id)) && !(text.match(NAMES) ?? []).some((n) => k.theirs(n));
};

/** A random name of a round: it says nothing — unless it is an id of the addition. */
const isRun = (v: string | undefined, k: HomeKnows): boolean => v !== undefined && /^[A-Za-z0-9_-]{1,64}$/.test(v) && !k.theirs(v) && !k.word(v);

/** A card of the home: every id in its key is one of the home (`question`, `question:part|direction`, `template:entry`). */
export function isHomeKey(key: string, k: HomeKnows): boolean {
  const ids = uuidsIn(key);
  return ids.length > 0 && ids.every((id) => k.id(id));
}

/* -- Answers --------------------------------------------------------------------------------------------------------------------- */

/** Where it was answered, when the home may hold that; else nothing (then it is an answer like one of the reviews). */
export function homeVia(via: string | undefined, k: HomeKnows): string | undefined {
  if (via === undefined || via === 'placement') return via;
  const [sort, ...rest] = via.split(':');
  if (rest.length === 0) return uuidsIn(via)[0] === via && k.id(via) ? via : undefined;
  const last = rest[rest.length - 1];
  let ok = false;
  if (sort === 'challenge' || sort === 'repeat') ok = rest.length === 1 && isRun(last, k);
  else if (sort === 'battle' || sort === 'run' || sort === 'fortress' || sort === 'talk') ok = rest.length === 2 && k.id(rest[0]!) && isRun(last, k);
  else if (sort === 'episode' || sort === 'worksheet' || sort === 'revision' || sort === 'reading') ok = k.id(rest[0]!) && fits(via, k);
  return ok ? via : undefined;
}

export type AnswerExtras = Partial<Pick<AnswerRecord, 'given' | 'ms' | 'via' | 'hints' | 'params' | 'lead' | 'seed' | 'about' | 'branch' | 'tags'>>;

/** What of an answer to a question of the home goes home; `null`: none of it (it came with an answer the home does not have). */
export function homeExtras(question: string, x: AnswerExtras, k: HomeKnows, hasAnswer: (id: string) => boolean): AnswerExtras | null {
  if (x.lead !== undefined && x.lead !== '' && !hasAnswer(x.lead)) return null;
  const via = homeVia(x.via, k);
  const about = (x.about ?? []).filter((id) => k.id(id));
  const entry = uuidsIn(question)[0] ?? question;
  const tags = (x.tags ?? []).filter((tag) => k.says(entry, tag));
  const drawn = quiet([x.params ?? null, x.seed ?? null], k);
  const branch = x.branch !== undefined && uuidsIn(x.branch).length > 0 && fits(x.branch, k) ? x.branch : undefined;
  return {
    ...(typeof x.ms === 'number' ? { ms: x.ms } : {}),
    ...(typeof x.hints === 'number' ? { hints: x.hints } : {}),
    ...(x.lead === undefined ? {} : { lead: x.lead }),
    ...(via === undefined ? {} : { via }),
    ...(x.given !== undefined && quiet(x.given, k) ? { given: x.given } : {}),
    ...(drawn && x.params !== undefined ? { params: x.params } : {}),
    ...(drawn && x.seed !== undefined ? { seed: x.seed } : {}),
    ...(about.length === 0 ? {} : { about }),
    ...(tags.length === 0 ? {} : { tags }),
    ...(branch === undefined ? {} : { branch })
  };
}

/** The same for an answer as it is stored (the learner's own file, `Learner.adopt`): field by field, nothing else comes along. */
export function homeAnswer(a: AnswerRecord, k: HomeKnows, hasAnswer: (id: string) => boolean): AnswerRecord | null {
  if (!isHomeKey(a.key, k) || !isHomeKey(a.question, k) || k.theirs(a.id)) return null;
  const x = homeExtras(a.question, a, k, hasAnswer);
  return x === null ? null : {
    id: a.id, key: a.key, question: a.question, direction: a.direction, fingerprint: a.fingerprint, at: a.at, correctness: a.correctness,
    ...x, ...(typeof a.weight === 'number' ? { weight: a.weight } : {})
  };
}

/* -- Places ---------------------------------------------------------------------------------------------------------------------- */

const PLACE_KEYS: ReadonlySet<string> = new Set(['flow', 'step', 'visited', 'chapters', 'at', 'done', 'goals', 'reset', 'ref', 'inside', 'sig', 'took', 'tookFrom', 'bench', 'calc']);
const PLACE = /^(?:episode|worksheet|wsopen|teach|bench|calc):(.+)$/;

/** A place in a path, a story or a laboratory of the home, with nothing in it that the home does not know. */
export function isHomePlace(p: FlowPosition, k: HomeKnows): boolean {
  if (Object.entries(p).some(([key, v]) => v !== undefined && !PLACE_KEYS.has(key))) return false;
  const named = PLACE.exec(p.flow)?.[1];
  if (named === undefined ? uuidsIn(p.flow)[0] !== p.flow : uuidsIn(named).length === 0 && (named.match(NAMES) ?? []).length === 0) return false;
  /* What lies on a bench or a strip is the learner's own work with the things of a home's laboratory: its ids and names count, not its words. */
  const { bench, calc, ...rest } = p;
  return fits(rest, k) && fits([bench, calc], k, false);
}

/* -- Values ---------------------------------------------------------------------------------------------------------------------- */

/** The learner's own settings of this world: they are the home's, like its settings (`joined.ts`), and name nothing. */
const PERSONAL = /^~(?:spacing\.(?:first|growth|used)|stack|implied\.off|world\.[a-z0-9.]+|rules\.(?:since|measure))$/;
export const isPersonalValue = (key: string): boolean => PERSONAL.test(key);
const NAMING = /^~(?:placed|labstage|gave)\./;
/** A mark the map itself sets on a tower (`worldmap/model/marks.ts`): won, kept, fallen. */
const MARK = /^([wkf])\d*(?:-[a-z0-9]+)?$/;

/** Does this value name a thing of the home (and nothing else)? */
export function isHomeThing(key: string, k: HomeKnows): boolean {
  if (!NAMING.test(key)) return false;
  const rest = key.slice(key.indexOf('.') + 1);
  if (!key.startsWith('~gave.')) return uuidsIn(rest)[0] === rest && k.id(rest);
  const dot = rest.indexOf('.');
  const tower = rest.slice(dot + 1);
  return dot > 0 && uuidsIn(tower)[0] === tower && k.id(tower) && isRun(rest.slice(0, dot), k);
}

/**
 * Where a value is written. `never`: a tower of the home seen fallen, or a mark of it taken away, by the map of BOTH worlds — the home's own
 * map says that when it is opened; until then nothing is lost.
 */
export function valueGoes(key: string, value: number | null, k: HomeKnows): 'home' | 'addition' | 'never' {
  if (isPersonalValue(key)) return 'home';
  if (!isHomeThing(key, k)) return 'addition';
  if (value === null) return 'never';
  return key.startsWith('~gave.') && MARK.exec(key.slice(6, key.indexOf('.', 6)))?.[1] === 'f' ? 'never' : 'home';
}

/* -- Runs ------------------------------------------------------------------------------------------------------------------------ */

const RUN_KEYS: ReadonlySet<string> = new Set(['id', 'place', 'participants', 'startedAt', 'finishedAt', 'cards', 'firstTry', 'afterCorrection', 'laterRight', 'attempts']);

/** A finished run at a tower of the home. `me`: the learner (their own id is no trace). */
export const isHomeRun = (r: RunRecord, k: HomeKnows, me: string | null): boolean =>
  Object.keys(r).every((key) => RUN_KEYS.has(key)) && uuidsIn(r.place)[0] === r.place && k.id(r.place) && isRun(r.id, k) && r.participants.every((p) => p === me);
