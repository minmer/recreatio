/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F6) — NOTES ONLY FOR THE TEACHER: the key `"teacher"` inside the `config` of a step of a
 * flow, and with the same shape at the top of the flow (beside `name`) for the whole lesson. Pure: no React, no base, no network.
 *
 * <code>
 *   "teacher": "text"                        short for { "say": "text" }
 *   "teacher": {
 *     "say":            Markdown             what to say or do at this step
 *     "expect":         Markdown | [ … ]     which answers to expect
 *     "misconceptions": [ { "when", "meet" } ]   a typical mistake, and how to meet it
 *     "background":     Markdown             what only the teacher needs to know
 *     "sources":        [ "@entry" | text ]
 *   }
 * </code>
 * Everything is optional.
 *
 * WHERE THEY ARE SHOWN: on the teacher's desk (`desk/DeskNotes.tsx`), in the preparation, and to who writes in the base (`ModeEditor.tsx`).
 * Nowhere else. What the player hands to a lesson (`lessonStep.ts`) names its fields one by one, and `teacher` is not among them. Whoever
 * writes a graph out for others takes them off with `withoutNotes`. The marker-word check: `scripts/app-teacher-notes-check.mjs`.
 *
 * They are hidden, not sealed apart: they lie in the base its readers can open. So nothing personal and no secret belongs into them.
 */

import { t } from '../../core/i18n';
import { isObject, trimmed } from '../../core/jsonKit';

export const TEACHER_KEY = 'teacher';

export interface Misconception {
  readonly when: string;
  readonly meet: string;
}

export interface TeacherNotes {
  readonly say: string;
  readonly expect: readonly string[];
  readonly misconceptions: readonly Misconception[];
  readonly background: string;
  /** Entries (their id, or a name not resolved) and plain texts, in the author's order. */
  readonly sources: readonly string[];
}

const KEYS = ['say', 'expect', 'misconceptions', 'background', 'sources'] as const;

const textList = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).map(trimmed).filter((x) => x !== '');

/** The notes as they are written; `null` when there are none. What has the wrong shape is left out (`teacherNotesProblems` names it). */
export function readTeacherNotes(v: unknown): TeacherNotes | null {
  if (typeof v === 'string') return v.trim() === '' ? null : { say: v.trim(), expect: [], misconceptions: [], background: '', sources: [] };
  if (!isObject(v)) return null;
  const notes: TeacherNotes = {
    say: trimmed(v.say),
    expect: textList(v.expect),
    misconceptions: (Array.isArray(v.misconceptions) ? v.misconceptions : [v.misconceptions]).flatMap((m): Misconception[] => {
      if (!isObject(m)) return [];
      const one = { when: trimmed(m.when), meet: trimmed(m.meet) };
      return one.when === '' && one.meet === '' ? [] : [one];
    }),
    background: trimmed(v.background),
    sources: textList(v.sources)
  };
  return notes.say === '' && notes.background === '' && notes.expect.length + notes.misconceptions.length + notes.sources.length === 0 ? null : notes;
}

/** The shortest way to write the same notes (the editor saves this); `undefined`: nothing to keep. */
export function writeTeacherNotes(notes: TeacherNotes | null): unknown {
  const kept = notes === null ? null : readTeacherNotes(notes);
  if (kept === null) return undefined;
  if (kept.background === '' && kept.expect.length + kept.misconceptions.length + kept.sources.length === 0) return kept.say;
  return {
    ...(kept.say === '' ? {} : { say: kept.say }),
    ...(kept.expect.length === 0 ? {} : { expect: kept.expect }),
    ...(kept.misconceptions.length === 0 ? {} : { misconceptions: kept.misconceptions }),
    ...(kept.background === '' ? {} : { background: kept.background }),
    ...(kept.sources.length === 0 ? {} : { sources: kept.sources })
  };
}

/** What is wrong with the shape of notes, in words (a key that does not exist, a text where a list belongs …). */
export function teacherNotesProblems(v: unknown): string[] {
  if (v === undefined || v === null || typeof v === 'string') return [];
  if (!isObject(v)) return [t('cogitaDesk.notes.problem.shape')];
  const out: string[] = [];
  const say = (key: string, params: Record<string, string> = {}) => { out.push(t(`cogitaDesk.notes.problem.${key}`, params)); };
  for (const key of Object.keys(v)) if (!(KEYS as readonly string[]).includes(key)) say('unknownKey', { key, list: KEYS.join(', ') });
  const absent = (x: unknown) => x === undefined || x === null;
  for (const key of ['say', 'background'] as const) if (!absent(v[key]) && typeof v[key] !== 'string') say('notText', { key });
  for (const key of ['expect', 'sources'] as const) {
    const x = v[key];
    if (!absent(x) && typeof x !== 'string' && !(Array.isArray(x) && x.every((one) => typeof one === 'string'))) say('notTexts', { key });
  }
  const m = v.misconceptions;
  if (!absent(m) && !(Array.isArray(m) && m.every((one) => isObject(one) && trimmed(one.when) !== '' && trimmed(one.meet) !== ''))) say('notPairs');
  return out;
}

interface NotedStep { readonly id: string; readonly config: Readonly<Record<string, unknown>> }

/** The notes of a flow, by step (a read flow or its graph: `{ graph: { nodes } }`). */
export function notesOfFlow(flow: { readonly graph: { readonly nodes: readonly NotedStep[] } }): Map<string, TeacherNotes> {
  const out = new Map<string, TeacherNotes>();
  for (const n of flow.graph.nodes) {
    const notes = readTeacherNotes(n.config[TEACHER_KEY]);
    if (notes !== null) out.set(n.id, notes);
  }
  return out;
}

/** The notes for the whole lesson: the key at the top of the STORED flow (`entry.data`; `readFlow` does not carry it). */
export const notesOfLesson = (data: unknown): TeacherNotes | null => (isObject(data) ? readTeacherNotes(data[TEACHER_KEY]) : null);

/** A step's settings (or a flow's data) without the notes — for everything that is written out for others. */
export function withoutNotes<C extends Readonly<Record<string, unknown>>>(config: C): C {
  if (!(TEACHER_KEY in config)) return config;
  const { [TEACHER_KEY]: _notes, ...rest } = config;
  return rest as C;
}

/* -- The import ------------------------------------------------------------------------------------------------------------------- */

const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v : [v]).filter(isObject);
const nameOf = (raw: Record<string, unknown>): string => trimmed(raw.name) || trimmed(raw.title) || trimmed(raw.ref) || trimmed(raw.id) || '—';
const bare = (v: unknown): string => trimmed(v).replace(/^@/, '').toLowerCase();

/** Longer than a name: a field `teacher` of the base's own kind ("teacher": "Plato") is no note. */
const NOTE_LENGTH = 40;
const looksLikeNotes = (v: unknown): boolean => (typeof v === 'string' ? v.trim().length >= NOTE_LENGTH : isObject(v) && KEYS.some((k) => k in v));

/**
 * WHAT IS WRONG WITH THE TEACHER'S NOTES OF A FILE (warnings for the import, in words; `doc`: the raw file, before anything is read).
 * Two mistakes would pass without a word: `"teacher"` BESIDE the `config` of a step (the reader of a graph drops it), and `"teacher"` on a
 * slide or question ENTRY (everybody would see it there). And the shape of the notes at their right place, of every flow — also of the
 * stories, whose flows `modeProblems` never sees. One call for the whole file; nothing else has to look at the key.
 */
export function misplacedNotes(doc: unknown): string[] {
  if (!isObject(doc)) return [];
  const out: string[] = [];
  const shown = new Set<string>();
  for (const flow of [...list(doc.flows), ...list(doc.flow)]) {
    const name = nameOf(flow);
    for (const text of teacherNotesProblems(flow[TEACHER_KEY])) out.push(t('cogitaDesk.notes.problem.inFlow', { flow: name, text }));
    const nodes = isObject(flow.graph) ? list(flow.graph.nodes) : [];
    for (const n of nodes) {
      const step = trimmed(n.id) || '—';
      const config = isObject(n.config) ? n.config : {};
      for (const key of ['of', 'card']) if (bare(config[key]) !== '') shown.add(bare(config[key]));
      if (TEACHER_KEY in n) out.push(t('cogitaDesk.notes.problem.beside', { step, flow: name }));
      for (const text of teacherNotesProblems(config[TEACHER_KEY])) out.push(t('cogitaDesk.notes.problem.inStep', { step, flow: name, text }));
    }
  }
  for (const entry of list(doc.entities)) {
    const data = isObject(entry.data) ? entry.data : {};
    const value = data[TEACHER_KEY] ?? entry[TEACHER_KEY];
    if (value === undefined || value === null || value === '' || entry.remove === true) continue;
    const question = (Array.isArray(entry.kinds) ? entry.kinds : [entry.kinds]).some((k) => bare(k) === 'question');
    const known = [entry.ref, entry.id].some((x) => bare(x) !== '' && shown.has(bare(x)));
    if (question || isObject(value) && looksLikeNotes(value) || known && looksLikeNotes(value)) out.push(t('cogitaDesk.notes.problem.onEntry', { entry: nameOf(entry) }));
  }
  for (const episode of list(doc.episodes)) if (TEACHER_KEY in episode) out.push(t('cogitaDesk.notes.problem.onStory', { story: nameOf(episode) }));
  return out;
}
